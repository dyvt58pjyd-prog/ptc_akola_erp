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
 * Stores a passport-style photograph under `public/uploads/<folder>` and returns
 * the public path. Used by the public enrolment form and staff registration.
 */
export async function storePhoto(
  photo: FormDataEntryValue | null,
  folder: "enrollments" | "staff"
): Promise<string | null> {
  if (!(photo instanceof File) || photo.size === 0) return null;
  if (photo.size > MAX_PHOTO_BYTES) throw new Error("Photo must be 2 MB or smaller.");
  const extension = PHOTO_TYPES[photo.type];
  if (!extension) throw new Error("Photo must be a JPEG, PNG or WebP image.");

  const directory = path.join(process.cwd(), "public", "uploads", folder);
  await mkdir(directory, { recursive: true });
  const name = `${randomUUID()}.${extension}`;
  await writeFile(path.join(directory, name), Buffer.from(await photo.arrayBuffer()));
  return `/uploads/${folder}/${name}`;
}
