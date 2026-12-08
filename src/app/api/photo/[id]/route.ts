import { prisma } from "@/lib/prisma";

/**
 * Serves a stored photograph. Identifiers are 25-character cuids, so the URL is
 * unguessable; the response is immutable and cached for a year, which keeps a
 * register page from re-fetching the same portrait on every render.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const asset = await prisma.photoAsset.findUnique({
    where: { id },
    select: { bytes: true, mimeType: true },
  });
  if (!asset) return new Response("Not found", { status: 404 });

  return new Response(new Uint8Array(asset.bytes), {
    headers: {
      "Content-Type": asset.mimeType,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Length": String(asset.bytes.length),
    },
  });
}
