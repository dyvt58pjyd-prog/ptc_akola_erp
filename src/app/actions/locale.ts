"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { LOCALE_COOKIE } from "@/lib/i18n";

/**
 * Switch the interface language. The choice lives in a cookie so the whole
 * application — including server-rendered registers — changes at once.
 */
export async function setLocale(formData: FormData) {
  const locale = formData.get("locale") === "mr" ? "mr" : "en";
  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  // Return to the page the officer was reading, not to a fixed landing page.
  let target = "/dashboard";
  const referer = (await headers()).get("referer");
  if (referer) {
    try {
      const url = new URL(referer);
      if (url.pathname.startsWith("/") && !url.pathname.startsWith("//")) {
        target = `${url.pathname}${url.search}`;
      }
    } catch {
      // A malformed referer is not worth failing the switch over.
    }
  }

  revalidatePath("/", "layout");
  redirect(target);
}
