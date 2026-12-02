import { prisma } from "./prisma";

export type AuditInput = {
  actorId?: string | null;
  actorName?: string | null;
  capability?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  summary?: string | null;
  reason?: string | null;
  before?: unknown;
  after?: unknown;
};

function serialise(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

/** Append-only audit entry. A failure is logged, never allowed to break the action. */
export async function audit(input: AuditInput): Promise<void> {
  try {
    const { before, after, ...rest } = input;
    await prisma.auditLog.create({
      data: { ...rest, beforeJson: serialise(before), afterJson: serialise(after) },
    });
  } catch (error) {
    console.error("Audit write failed", input.entityType, input.action, error);
  }
}
