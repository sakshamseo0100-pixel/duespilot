import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { organizations } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getCurrentUser, requireRole, CAN_MANAGE_TEAM } from "@/lib/auth";
import { errorResponse, ValidationError } from "@/lib/api-helpers";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });

    const [org] = await db
      .select({
        remindersEmailEnabled: organizations.remindersEmailEnabled,
        reminderUpcomingDays: organizations.reminderUpcomingDays,
        reminderOverdueDays: organizations.reminderOverdueDays,
        reminderSkipPartPaid: organizations.reminderSkipPartPaid,
        reminderSkipIfPaidWithinDays: organizations.reminderSkipIfPaidWithinDays,
        reminderBadDebtAfterDays: organizations.reminderBadDebtAfterDays,
        digestDailyEnabled: organizations.digestDailyEnabled,
        digestWeeklyEnabled: organizations.digestWeeklyEnabled,
        ledgerAutoshareEnabled: organizations.ledgerAutoshareEnabled,
        ledgerAutoshareDay: organizations.ledgerAutoshareDay,
      })
      .from(organizations)
      .where(eq(organizations.id, user.organizationId))
      .limit(1);

    return NextResponse.json(org);
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await getCurrentUser();
    if (!user) return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    requireRole(user, CAN_MANAGE_TEAM);

    const body = await req.json();
    const update: Partial<typeof organizations.$inferInsert> = {};

    if (typeof body.remindersEmailEnabled === "boolean") {
      update.remindersEmailEnabled = body.remindersEmailEnabled;
    }
    if (body.reminderUpcomingDays !== undefined) {
      const n = Number(body.reminderUpcomingDays);
      if (!Number.isFinite(n) || n < 1 || n > 30) {
        throw new ValidationError("Upcoming-reminder days must be between 1 and 30.", {
          reminderUpcomingDays: "Must be between 1 and 30.",
        });
      }
      update.reminderUpcomingDays = Math.round(n);
    }
    if (body.reminderOverdueDays !== undefined) {
      const parts = String(body.reminderOverdueDays)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const nums = parts.map((s) => parseInt(s, 10));
      if (parts.length === 0 || nums.some((n) => !Number.isFinite(n) || n < 1 || n > 365)) {
        throw new ValidationError("Overdue milestones must be a comma-separated list of day counts (1-365).", {
          reminderOverdueDays: "e.g. 3,7,15,30",
        });
      }
      update.reminderOverdueDays = nums.join(",");
    }

    // Reminder rules
    if (typeof body.reminderSkipPartPaid === "boolean") {
      update.reminderSkipPartPaid = body.reminderSkipPartPaid;
    }
    for (const key of ["reminderSkipIfPaidWithinDays", "reminderBadDebtAfterDays"] as const) {
      if (body[key] !== undefined) {
        const n = Number(body[key]);
        if (!Number.isFinite(n) || n < 0 || n > 365) {
          throw new ValidationError("Day counts must be between 0 (off) and 365.", { [key]: "0-365" });
        }
        update[key] = Math.round(n);
      }
    }
    // Owner digests
    if (typeof body.digestDailyEnabled === "boolean") {
      update.digestDailyEnabled = body.digestDailyEnabled;
    }
    if (typeof body.digestWeeklyEnabled === "boolean") {
      update.digestWeeklyEnabled = body.digestWeeklyEnabled;
    }

    // Monthly ledger auto-share
    if (typeof body.ledgerAutoshareEnabled === "boolean") {
      update.ledgerAutoshareEnabled = body.ledgerAutoshareEnabled;
    }
    if (body.ledgerAutoshareDay !== undefined) {
      const n = Number(body.ledgerAutoshareDay);
      if (!Number.isInteger(n) || n < 1 || n > 28) {
        throw new ValidationError("Statement day must be between 1 and 28.", { ledgerAutoshareDay: "1-28" });
      }
      update.ledgerAutoshareDay = n;
    }

    if (Object.keys(update).length === 0) {
      throw new ValidationError("No valid fields to update.");
    }
    update.updatedAt = new Date();

    const [org] = await db
      .update(organizations)
      .set(update)
      .where(eq(organizations.id, user.organizationId))
      .returning({
        remindersEmailEnabled: organizations.remindersEmailEnabled,
        reminderUpcomingDays: organizations.reminderUpcomingDays,
        reminderOverdueDays: organizations.reminderOverdueDays,
        reminderSkipPartPaid: organizations.reminderSkipPartPaid,
        reminderSkipIfPaidWithinDays: organizations.reminderSkipIfPaidWithinDays,
        reminderBadDebtAfterDays: organizations.reminderBadDebtAfterDays,
        digestDailyEnabled: organizations.digestDailyEnabled,
        digestWeeklyEnabled: organizations.digestWeeklyEnabled,
        ledgerAutoshareEnabled: organizations.ledgerAutoshareEnabled,
        ledgerAutoshareDay: organizations.ledgerAutoshareDay,
      });

    return NextResponse.json(org);
  } catch (err) {
    return errorResponse(err);
  }
}
