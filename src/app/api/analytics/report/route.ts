import { NextResponse } from "next/server";
import { buildReport } from "@/lib/analytics/insights";
import { REPORT_FIELDS, loadVisits, withAnalytics } from "@/lib/analytics/report";

export function GET(req: Request) {
  return withAnalytics(req, async ({ db, userId, filters, params }) => {
    const { visits, truncated } = await loadVisits(db, userId, filters, {
      fields: REPORT_FIELDS,
      cap: 30_000,
      // A jornada precisa de todas as páginas da sessão, mesmo filtrando por tipo.
      allPages: true,
    });
    const tz = params.get("tz") || "UTC";
    return NextResponse.json({
      ...buildReport(visits, { start: filters.start, end: filters.end, tz }),
      truncated,
    });
  });
}
