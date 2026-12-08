"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { can, getCurrentUser, type CurrentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";

/**
 * Record attachments: certificates, orders, enquiry papers, scanned dak.
 *
 * A document belongs to one record. Reading or adding one needs the capability
 * that protects that record's register, so a stores clerk cannot open a cadet's
 * medical certificate.
 */

const MAX_BYTES = 5 * 1024 * 1024;

const ALLOWED: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/** Which capability a reader of each entity type must hold. */
const READERS: Record<string, string> = {
  trainee: "trainee.read",
  staff: "staff.read",
  disciplinary: "discipline.read",
  medical: "medical.read",
};

function canReadAttachments(user: CurrentUser, entityType: string): boolean {
  const permission = READERS[entityType];
  return Boolean(permission && can(user, permission));
}

export async function uploadAttachment(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has expired. Sign in again." };

  const entityType = field(formData, "entityType");
  const entityId = field(formData, "entityId");
  const label = field(formData, "label").trim();
  const file = formData.get("file");

  if (!READERS[entityType]) return { error: "Unknown record type." };
  if (!entityId) return { error: "Record not found." };
  if (!canReadAttachments(user, entityType)) return { error: "You do not have permission to add documents here." };
  if (!(file instanceof File) || file.size === 0) return { error: "Choose a file to attach." };
  if (file.size > MAX_BYTES) return { error: "The file must be 5 MB or smaller." };

  const extension = ALLOWED[file.type];
  if (!extension) return { error: "Attach a PDF, JPEG, PNG or WebP file." };

  const bytes = Buffer.from(await file.arrayBuffer());
  const record = await prisma.attachment.create({
    data: {
      entityType,
      entityId,
      fileName: `${label || "Document"}.${extension}`,
      mimeType: file.type,
      size: bytes.length,
      content: bytes,
      uploadedById: user.id,
      uploadedByName: user.fullName,
    },
    select: { id: true },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: READERS[entityType],
    action: "ATTACH",
    entityType: "Attachment",
    entityId: record.id,
    summary: `${user.fullName} attached "${label || file.name}" to ${entityType} ${entityId}`,
    after: { fileName: file.name, mimeType: file.type, size: bytes.length },
  });

  revalidatePath(`/${entityType === "trainee" ? "trainees" : entityType}s/${entityId}`);
  return { success: true, message: "Document attached." };
}

export async function deleteAttachment(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) return { error: "Your session has expired. Sign in again." };

  const id = field(formData, "id");
  const record = await prisma.attachment.findUnique({ where: { id } });
  if (!record) return { error: "Document not found." };
  if (!canReadAttachments(user, record.entityType)) {
    return { error: "You do not have permission to remove this document." };
  }

  await prisma.attachment.delete({ where: { id } });
  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: READERS[record.entityType],
    action: "REMOVE_ATTACHMENT",
    entityType: "Attachment",
    entityId: id,
    summary: `${user.fullName} removed "${record.fileName}" from ${record.entityType} ${record.entityId}`,
    before: { fileName: record.fileName, size: record.size },
  });

  revalidatePath(`/${record.entityType === "trainee" ? "trainees" : record.entityType}s/${record.entityId}`);
  return { success: true };
}
