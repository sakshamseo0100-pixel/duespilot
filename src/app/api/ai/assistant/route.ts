import { NextResponse } from "next/server";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse } from "@/lib/api-helpers";
import { fetchRiskInputsForOrg, computeRiskScore } from "@/lib/risk-score";
import { askAi, AiNotConfiguredError } from "@/lib/ai-gateway";
import { requireAiAccess, recordAiUsage, AiAccessError } from "@/lib/subscription";

const TIER_ORDER: Record<string, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

// Grounded Q&A for the dashboard's "Ask AI" panel: every answer is built
// from real rows read from this org's own invoices/follow-ups right before
// the model is called — never from memory, never fabricated. If the AI
// Gateway isn't configured, this fails loudly rather than faking a reply.
export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const question = typeof body.question === "string" ? body.question.trim() : "";
    if (!question) return NextResponse.json({ error: "A question is required" }, { status: 400 });
    if (question.length > 500) {
      return NextResponse.json({ error: "Keep the question under 500 characters" }, { status: 400 });
    }

    const orgId = user.organizationId;
    await requireAiAccess(orgId);

    // --- Dues digest: every customer with outstanding money, risk-ranked ---
    const custRows = await db
      .select({
        id: customers.id,
        businessName: customers.businessName,
        totalOutstanding: sql<number>`COALESCE((
          SELECT SUM(i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0))
          FROM invoices i WHERE i.customer_id = "customers"."id" AND i.status != 'CANCELLED'
        ), 0)`,
        creditLimit: customers.creditLimit,
      })
      .from(customers)
      .where(eq(customers.organizationId, orgId));

    const riskInputs = await fetchRiskInputsForOrg(orgId);
    const riskByCustomer = new Map(riskInputs.map((r) => [r.customerId, r]));

    const duesDigest = custRows
      .map((c) => {
        const input = riskByCustomer.get(c.id);
        const risk = computeRiskScore(
          input ?? {
            customerId: c.id,
            overdueInvoiceCount: 0,
            avgDaysOverdue: 0,
            paidLateCount: 0,
            paidOnTimeCount: 0,
            brokenPromiseCount: 0,
            totalOutstanding: c.totalOutstanding,
            creditLimit: c.creditLimit,
          }
        );
        return {
          customer: c.businessName,
          outstanding: Math.round(c.totalOutstanding),
          overdueInvoices: input?.overdueInvoiceCount ?? 0,
          avgDaysOverdue: Math.round(input?.avgDaysOverdue ?? 0),
          riskTier: risk.tier,
        };
      })
      .filter((d) => d.outstanding > 0.01)
      .sort((a, b) => {
        const t = TIER_ORDER[a.riskTier] - TIER_ORDER[b.riskTier];
        return t !== 0 ? t : b.outstanding - a.outstanding;
      })
      .slice(0, 20);

    // --- Pending follow-ups digest ---
    const followUpRows = await db.execute<{
      customer: string;
      invoice_number: string | null;
      status: string;
      channel: string;
      next_action: string | null;
      promise_to_pay_date: string | null;
      notes: string | null;
    }>(sql`
      SELECT c.business_name AS customer, i.invoice_number, f.status, f.channel,
             f.next_action, f.promise_to_pay_date, f.notes
      FROM follow_ups f
      JOIN customers c ON c.id = f.customer_id
      LEFT JOIN invoices i ON i.id = f.invoice_id
      WHERE f.organization_id = ${orgId} AND f.status NOT IN ('RESOLVED')
      ORDER BY f.promise_to_pay_date ASC NULLS LAST, f.created_at DESC
      LIMIT 20
    `);

    const followUpsDigest = followUpRows.map((f) => ({
      customer: f.customer,
      invoice: f.invoice_number ?? null,
      status: f.status,
      channel: f.channel,
      nextAction: f.next_action,
      promiseToPayDate: f.promise_to_pay_date,
      notes: f.notes ? f.notes.slice(0, 150) : null,
    }));

    const systemPrompt = [
      `You are the collections assistant inside DuesPilot, an invoicing and dues-tracking tool for ${user.organizationName}.`,
      "Answer the user's question using ONLY the JSON data given below, which was just read live from their organization's own records.",
      "Never invent a customer, amount, date, or follow-up that is not present in this data.",
      "If the data doesn't contain what's needed to answer, say so plainly instead of guessing.",
      "Be concise and concrete — prefer a short list of the most relevant customers/follow-ups over a long essay. Under 150 words.",
      "Amounts are in Indian Rupees (INR); write them like ₹12,345.",
      "Reply in the same language the question was asked in — if it's Hindi or Hinglish (Hindi written in Latin letters), answer in natural Hinglish; otherwise English. Keep customer names and invoice numbers exactly as they appear in the data.",
      "",
      "DATA:",
      JSON.stringify({ customersWithDues: duesDigest, pendingFollowUps: followUpsDigest }),
    ].join("\n");

    const answer = await askAi(systemPrompt, question);
    await recordAiUsage(orgId, user.id);
    return NextResponse.json({ answer });
  } catch (err) {
    if (err instanceof AiNotConfiguredError) {
      return NextResponse.json(
        { error: "The AI assistant isn't set up yet — ask your admin to add the AI Gateway key." },
        { status: 503 }
      );
    }
    if (err instanceof AiAccessError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 403 });
    }
    return errorResponse(err);
  }
}
