import { prisma } from "./prisma";

const PHOTO_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

/**
 * Photographs used to be written into `public/uploads` (on-premise) or inlined
 * into `photoUrl` as a base64 data URL (on a hosted deployment, whose filesystem
 * is read-only). Both were wrong on the public site: the first exposed private
 * photographs to anyone with the URL, and the second put image bytes inside
 * every register row, so a list of cadets shipped megabytes of HTML.
 *
 * Now the bytes live once in `PhotoAsset` and `photoUrl` holds a short
 * `/api/photo/<id>` path. Registers never select the image, and the route that
 * serves it is cacheable and needs no filesystem.
 */
export async function storePhoto(
  photo: FormDataEntryValue | null,
  _folder: "enrollments" | "staff"
): Promise<string | null> {
  if (!(photo instanceof File) || photo.size === 0) return null;
  if (photo.size > MAX_PHOTO_BYTES) throw new Error("Photo must be 2 MB or smaller.");
  const extension = PHOTO_TYPES[photo.type];
  if (!extension) throw new Error("Photo must be a JPEG, PNG or WebP image.");

  const bytes = Buffer.from(await photo.arrayBuffer());
  const asset = await prisma.photoAsset.create({
    data: { mimeType: photo.type, size: bytes.length, bytes },
    select: { id: true },
  });
  return `/api/photo/${asset.id}`;
}
