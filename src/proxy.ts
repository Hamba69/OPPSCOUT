import { type NextRequest, NextResponse } from "next/server";

import { CONFIRM_AGE_PATH, isConfirmedAdult } from "@/lib/adult";
import { CONFIRM_EMAIL_PATH, hasConfirmedEmail } from "@/lib/confirmed-email";
import { refreshSession } from "@/lib/supabase/proxy";

/** Areas that need an account. Every other page passes through, only so that a sign-in due for renewal is renewed. */
export const PROTECTED = ["/feed", "/profile", "/saved", "/settings", "/opportunity", "/opportunities", "/dashboard"];

const isProtected = (pathname: string): boolean => PROTECTED.some((path) => pathname === path || pathname.startsWith(`${path}/`));

/** A redirect that still hands the browser any renewed session cookies. */
function redirectWith(session: NextResponse | undefined, url: URL): NextResponse {
  const redirect = NextResponse.redirect(url);
  for (const cookie of session?.cookies.getAll() ?? []) redirect.cookies.set(cookie);
  return redirect;
}

/**
 * Sign-ins are renewed about once an hour, and each renewal replaces the one before it. A page cannot save the new
 * one itself, so a page that reads the session without passing through here uses it up and logs the person out on
 * their next tap. That is why this runs on every page, not only on the protected ones.
 */
export default async function proxy(request: NextRequest): Promise<NextResponse> {
  const session = await refreshSession(request);
  if (!isProtected(request.nextUrl.pathname)) return session.response;
  if (!session.configured) return NextResponse.redirect(new URL("/login?error=configuration", request.url));
  if (!session.user) {
    const login = new URL("/login", request.url);
    login.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return redirectWith(session.response, login);
  }
  // Adults only: until the account holds a date of birth showing 18 or older, every app page leads to the
  // one-time age confirmation. This covers accounts made before sign-up asked for a date of birth.
  if (!isConfirmedAdult(session.user)) {
    const confirm = new URL(CONFIRM_AGE_PATH, request.url);
    confirm.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return redirectWith(session.response, confirm);
  }
  if (!hasConfirmedEmail(session.user)) {
    const confirm = new URL(CONFIRM_EMAIL_PATH, request.url);
    confirm.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return redirectWith(session.response, confirm);
  }
  return session.response;
}

export const config = {
  // Every page. Left out: API and sign-in routes (they save the session themselves), the admin portal (its own
  // sign-in), Next.js files, and anything with a file extension.
  matcher: ["/((?!api/|auth/|admin(?:/|$)|_next/|_vercel/|.*\\..*).*)"],
};
