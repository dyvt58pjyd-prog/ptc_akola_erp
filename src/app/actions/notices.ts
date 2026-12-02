"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { guardAction } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { field } from "@/lib/form";
import { parseDate } from "@/lib/format";

const AUDIENCES = ["ALL", "TRAINEE", "STAFF", "TRAINER", "BATCH"];

export async function createAnnouncement(formData: FormData) {
  const { user, error } = await guardAction("notice.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const title = field(formData, "title");
  const body = field(formData, "body");
  const audience = field(formData, "audience").toUpperCase() || "ALL";
  const batchId = field(formData, "batchId") || null;
  const isPublic = field(formData, "isPublic") === "on";
  const expiresAt = parseDate(field(formData, "expiresAt"));

  if (title.length < 4) return { error: "Title is required." };
  if (body.length < 10) return { error: "Body must be at least 10 characters." };
  if (!AUDIENCES.includes(audience)) return { error: "Invalid audience." };
  if (audience === "BATCH" && !batchId) return { error: "Select the batch for a batch announcement." };
  if (expiresAt && expiresAt < new Date()) return { error: "Expiry cannot be in the past." };

  const announcement = await prisma.announcement.create({
    data: {
      title,
      body,
      audience,
      batchId: audience === "BATCH" ? batchId : null,
      isPublic,
      publishedAt: new Date(),
      expiresAt,
      authorName: user.fullName,
    },
  });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "notice.manage",
    action: "PUBLISH",
    entityType: "Announcement",
    entityId: announcement.id,
    summary: `Published “${title}” to ${audience}${isPublic ? " (public board)" : ""}`,
    after: { title, audience, isPublic, expiresAt },
  });

  revalidatePath("/notices");
  revalidatePath("/dashboard");
  revalidatePath("/notice-board");
  return { success: true, message: "Announcement published." };
}

export async function setAnnouncementVisibility(formData: FormData) {
  const { user, error } = await guardAction("notice.manage");
  if (error || !user) return { error: error ?? "Not permitted." };

  const id = field(formData, "id");
  const isPublic = field(formData, "isPublic") === "true";

  const existing = await prisma.announcement.findUnique({ where: { id } });
  if (!existing) return { error: "Announcement not found." };

  await prisma.announcement.update({ where: { id }, data: { isPublic, publishedAt: new Date() } });

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "notice.manage",
    action: isPublic ? "MAKE_PUBLIC" : "MAKE_INTERNAL",
    entityType: "Announcement",
    entityId: id,
    summary: `“${existing.title}” moved to ${isPublic ? "the public board" : "internal only"}`,
  });

  revalidatePath("/notices");
  revalidatePath("/notice-board");
  return { success: true };
}
