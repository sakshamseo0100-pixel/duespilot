import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { customers } from "@/db/schema";
import { and, eq, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";
import { fetchRiskInputsForOrg, computeRiskScore } from "@/lib/risk-score";
import { getPaymentBehaviour } from "@/lib/payment-behaviour";
import { requireFeature, requireAiAccess, recordAiUsage, AiAccessError } from "@/lib/subscription";
import { askAi, AiNotConfiguredError } from "@/lib/ai-gateway";

// On-demand "what should I do about this customer today" — one call per
// click, not generated for every worklist row on every page load. Grounded
// entirely in this org's own real risk-score breakdown and payment-behaviour
// numbers (computed live, same as the rest of the app); the model is told
// to use only that data, never to invent anything about the customer.
export async function POST(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    await requireFeature(user.organizationId, "COLLECTIONS_WORKLIST");
    await requireAiAccess(user.organizationId);

    const body = await req.json().catch(() => ({}));
    const customerId = String(body.customerId ?? "").trim();
    if (!customerId) throw new ValidationError("customerId is required.");

    const [customer] = await db
      .select({
        id: customers.id,
        businessName: customers.businessName,
        creditLimit: customers.creditLimit,
        totalOutstanding: sql<number>`COALESCE((
          SELECT SUM(i.amount - COALESCE((SELECT SUM(pa.amount) FROM payment_allocations pa WHERE pa.invoice_id = i.id), 0))
          FROM invoices i WHERE i.customer_id = ${customers.id} AND i.status != 'CANCELLED'
        ), 0)`,
      })
      .from(customers)
      .where(and(eq(customers.id, customerId), eq(customers.organizationId, user.organizationId)))
      .limit(1);
    if (!customer) throw new ValidationError("Customer not found.");

    const riskInputs = await fetchRiskInputsForOrg(user.organizationId);
    const input = riskInputs.find((r) => r.customerId === customerId);
    const risk = computeRiskScore(
      input ?? {
        customerId,
        overdueInvoiceCount: 0,
        avgDaysOverdue: 0,
        paidLateCount: 0,
        paidOnTimeCount: 0,
        brokenPromiseCount: 0,
        totalOutstanding: customer.totalOutstanding,
        creditLimit: customer.creditLimit,
      }
    );
    const behaviour = await getPaymentBehaviour(customerId);

    const systemPrompt = [
      "You are the collections assistant inside DuesPilot, a dues-tracking tool.",
      "Use ONLY the JSON data below, read live from this one customer's real records.",
      "Never invent a figure, date, or fact not present in the data.",
      "Write exactly one short, concrete sentence telling the collections owner what to do about this customer today, in the style: \"Contact ABC Industries today. ₹2.8 lakh outstanding. Payment commitment missed twice.\"",
      "Amounts are in Indian Rupees (INR); write large ones in lakh/crore the way an Indian business owner would.",
      "No preamble, no bullet points — one sentence only.",
      "",
      "DATA:",
      JSON.stringify({
        customer: customer.businessName,
        totalOutstanding: Math.round(customer.totalOutstanding),
        creditLimit: customer.creditLimit,
        riskTier: risk.tier,
        riskScore: risk.score,
        breakdown: risk.breakdown,
        paymentBehaviour: behaviour,
      }),
    ].join("\n");

    const brief = await askAi(systemPrompt, "What should I do about this customer today?");
    await recordAiUsage(user.organizationId, user.id);
    return NextResponse.json({ brief });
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
