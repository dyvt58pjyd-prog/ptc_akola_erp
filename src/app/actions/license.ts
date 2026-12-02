"use server";

import { revalidatePath } from "next/cache";
import { guardAction } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { activateLicenseKey } from "@/lib/license";
import { field } from "@/lib/form";

export async function activateLicense(formData: FormData) {
  const { user, error } = await guardAction("access.user.update");
  if (error || !user) return { error: error ?? "Not permitted." };

  const raw = field(formData, "licenseKey");
  if (!raw) return { error: "Paste the licence key you received from the vendor." };

  const result = await activateLicenseKey(raw, { fullName: user.fullName });
  if (!result.ok) {
    await audit({
      actorId: user.id,
      actorName: user.fullName,
      capability: "access.user.update",
      action: "LICENSE_REJECTED",
      entityType: "License",
      summary: `Licence key rejected: ${result.error}`,
      reason: result.error,
    });
    return { error: result.error };
  }

  await audit({
    actorId: user.id,
    actorName: user.fullName,
    capability: "access.user.update",
    action: "LICENSE_ACTIVATED",
    entityType: "License",
    summary: `Licence ${result.payload.to} activated until ${result.expiresAt.toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata" })} (${result.payload.plan ?? "Annual"})`,
    after: { to: result.payload.to, expiresAt: result.expiresAt.toISOString(), plan: result.payload.plan },
  });

  revalidatePath("/license");
  revalidatePath("/dashboard");

  const until = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    dateStyle: "long",
  }).format(result.expiresAt);

  return {
    success: true,
    message: `Licence for ${result.payload.to} is active until ${until}.`,
  };
}
