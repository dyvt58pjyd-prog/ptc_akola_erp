import { prisma } from "@/lib/prisma";
import { can, getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

/** Capability needed to read a document of each record type. */
const READERS: Record<string, string> = {
  trainee: "trainee.read",
  staff: "staff.read",
  disciplinary: "discipline.read",
  medical: "medical.read",
};

/**
 * Documents are private: unlike a photograph, a medical certificate or enquiry
 * paper is served only to a signed-in account that holds the capability for the
 * register it belongs to. `no-store` keeps it out of shared caches.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Sign in to open this document.", { status: 401 });

  const { id } = await params;
  const record = await prisma.attachment.findUnique({ where: { id } });
  if (!record) return new Response("Not found", { status: 404 });

  const permission = READERS[record.entityType];
  if (!permission || !can(user, permission)) {
    return new Response("You do not have permission to open this document.", { status: 403 });
  }

  return new Response(new Uint8Array(record.content), {
    headers: {
      "Content-Type": record.mimeType,
      "Content-Disposition": `inline; filename="${encodeURIComponent(record.fileName)}"`,
      "Cache-Control": "private, no-store",
      "Content-Length": String(record.content.length),
    },
  });
}
