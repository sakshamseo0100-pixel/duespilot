import { NextRequest, NextResponse } from "next/server";

// Lightweight edge check: only looks for the session cookie's presence (the
// edge runtime can't hit Postgres). Real validation — expiry, user active
// status, org scoping — happens server-side in the dashboard layout and in
// every API route via getCurrentUser(). This middleware just avoids showing
// the dashboard shell to a browser with no cookie at all.
export function middleware(req: NextRequest) {
  const hasSession = req.cookies.has("duespilot_session");
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/dashboard") && !hasSession) {
    const loginUrl = new URL("/login", req.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
