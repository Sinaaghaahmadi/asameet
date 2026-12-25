import { NextResponse, type NextRequest } from "next/server";
import { hasSessionCookie, isPublicApiPath, isProtectedPage } from "@asa/auth/gates";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const signedIn = hasSessionCookie(req.headers.get("cookie"));

  if (pathname.startsWith("/api/")) {
    if (isPublicApiPath(pathname, req.method)) return NextResponse.next();
    if (!signedIn) {
      return NextResponse.json({ error: "unauthorized" }, { status: 401 });
    }
    return NextResponse.next();
  }

  if (isProtectedPage(pathname) && !signedIn) {
    const url = req.nextUrl.clone();
    url.searchParams.set("login", "1");
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/meet/:path*", "/api/:path*"],
};
