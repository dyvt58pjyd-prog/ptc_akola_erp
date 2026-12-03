import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/**
 * A hosted deployment (Vercel) runs on a read-only filesystem, so a photograph
 * cannot be written to `public/uploads` there. In that case the image is kept
 * with the record as a data URL, which every screen already renders through a
 * plain <img>. An on-premise install still writes files and stores the path.
 */
const READ_ONLY_FILESYSTEM = Boolean(process.env.VERCEL);

/**
 * Stores a passport-style photograph and returns the value kept in `photoUrl`.
 * Used by the public enrolment form and staff registration.
 */
export async function storePhoto(
  photo: FormDataEntryValue | null,
  folder: "enrollments" | "staff"
): Promise<string | null> {
  if (!(photo instanceof File) || photo.size === 0) return null;
  if (photo.size > MAX_PHOTO_BYTES) throw new Error("Photo must be 2 MB or smaller.");
  const extension = PHOTO_TYPES[photo.type];
  if (!extension) throw new Error("Photo must be a JPEG, PNG or WebP image.");

  const bytes = Buffer.from(await photo.arrayBuffer());
  if (READ_ONLY_FILESYSTEM) {
    return `data:${photo.type};base64,${bytes.toString("base64")}`;
  }

  const directory = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(directory, { recursive: true });
  const name = `${randomUUID()}.${extension}`;
  await writeFile(path.join(directory, name), bytes);
  return `/uploads/${folder}/${name}`;
}
