import { NextResponse } from "next/server";
import { getCurrentUser, AuthError, type SessionUser } from "@/lib/auth";
import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { LimitExceededError, AiAccessError, FeatureNotAvailableError } from "@/lib/subscription";
import { nextPlanAbove, planDisplayName } from "@/lib/plans";

export async function withAuth<T>(
  handler: (user: SessionUser) => Promise<T>
): Promise<NextResponse> {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    const result = await handler(user);
    return NextResponse.json(result);
  } catch (err) {
    return errorResponse(err);
  }
}

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof AuthError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }
  if (err instanceof ValidationError) {
    return NextResponse.json(
      { error: err.message, fields: err.fields },
      { status: 400 }
    );
  }
  if (err instanceof LimitExceededError) {
    const suggestedPlan = nextPlanAbove(err.currentPlan);
    return NextResponse.json(
      {
        error: err.message,
        code: "LIMIT_EXCEEDED",
        resource: err.resource,
        limit: err.limit,
        current: err.current,
        currentPlan: err.currentPlan,
        suggestedPlan,
        suggestedPlanName: suggestedPlan ? planDisplayName(suggestedPlan) : null,
      },
      { status: 402 }
    );
  }
  if (err instanceof AiAccessError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: 403 });
  }
  if (err instanceof FeatureNotAvailableError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
        feature: err.feature,
        requiredPlan: err.requiredPlan,
        requiredPlanName: planDisplayName(err.requiredPlan),
      },
      { status: 403 }
    );
  }
  console.error(err);
  const message = err instanceof Error ? err.message : "Unexpected error";
  return NextResponse.json({ error: message }, { status: 500 });
}

export class ValidationError extends Error {
  fields?: Record<string, string>;
  constructor(message: string, fields?: Record<string, string>) {
    super(message);
    this.fields = fields;
  }
}

export async function audit(params: {
  organizationId: string;
  userId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  detail?: string;
}): Promise<void> {
  await db.insert(auditLogs).values({
    organizationId: params.organizationId,
    userId: params.userId,
    action: params.action,
    entityType: params.entityType,
    entityId: params.entityId,
    detail: params.detail,
  });
}
