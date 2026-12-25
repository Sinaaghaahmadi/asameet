import { NextResponse, type NextRequest } from "next/server";
import { hasSessionCookie, isPublicApiPath } from "@asa/auth/gates";

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (!pathname.startsWith("/api/")) return NextResponse.next();
  if (isPublicApiPath(pathname, req.method)) return NextResponse.next();
  if (!hasSessionCookie(req.headers.get("cookie"))) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*"],
};
