import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const PROTECTED = [
  "/dashboard",
  "/trainees",
  "/batches",
  "/staff",
  "/attendance",
  "/leave",
  "/hostel",
  "/stores",
  "/access",
  "/audit",
  "/license",
  "/developer",
  "/reports",
  "/search",
  "/import",
  "/security",
  "/change-password",
];

// Public pages that live under a protected prefix. The staff registration form is
// opened from a one-time link by people who have no account yet.
const PUBLIC_PATHS = ["/staff/register"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (PUBLIC_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`))) {
    return NextResponse.next();
  }

  const needsSession = PROTECTED.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  if (!needsSession) return NextResponse.next();

  const token = request.cookies.get("ptc_erp_session")?.value;
  if (!token) return NextResponse.redirect(new URL("/login", request.url));

  try {
    const secret = process.env.SESSION_SECRET;
    if (!secret) return NextResponse.redirect(new URL("/login", request.url));
    await jwtVerify(token, new TextEncoder().encode(secret), { algorithms: ["HS256"] });
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL("/login", request.url));
  }
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/trainees/:path*",
    "/batches/:path*",
    "/staff/:path*",
    "/attendance/:path*",
    "/leave/:path*",
    "/hostel/:path*",
    "/stores/:path*",
    "/access/:path*",
    "/audit/:path*",
    "/license",
    "/developer/:path*",
    "/reports/:path*",
    "/search/:path*",
    "/import/:path*",
    "/security/:path*",
    "/change-password",
  ],
};
