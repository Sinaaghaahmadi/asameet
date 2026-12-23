import { NextRequest, NextResponse } from "next/server";
import { errorResponse, requireToken } from "@/lib/server/api";
import { requireNeonUser } from "@/lib/server/pilot-auth";
import {
  getAdminEngagement,
  getAdminFunnel,
  getAdminOps,
  getAdminPulse,
  getAdminQuality,
  requirePilotAdmin,
  toCsv,
} from "@/lib/server/pilot-admin";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const token = await requireToken();
    const user = await requireNeonUser(token);
    await requirePilotAdmin(user);
    const tab = req.nextUrl.searchParams.get("tab") ?? "pulse";
    const period = req.nextUrl.searchParams.get("period") ?? "7d";
    const format = req.nextUrl.searchParams.get("format");
    const payload =
      tab === "funnel"
        ? await getAdminFunnel(period)
        : tab === "quality"
          ? await getAdminQuality(period)
          : tab === "engagement"
            ? await getAdminEngagement(period)
            : tab === "ops"
              ? await getAdminOps()
              : await getAdminPulse(period);
    if (format === "csv") {
      const rows =
        tab === "ops"
          ? ((payload as Awaited<ReturnType<typeof getAdminOps>>)
              .users as Record<string, unknown>[])
          : tab === "funnel"
            ? ((payload as Awaited<ReturnType<typeof getAdminFunnel>>)
                .attribution as Record<string, unknown>[])
            : [payload as Record<string, unknown>];
      return new NextResponse(toCsv(rows), {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="asa-admin-${tab}.csv"`,
        },
      });
    }
    return NextResponse.json(payload);
  } catch (e) {
    return errorResponse(e);
  }
}
