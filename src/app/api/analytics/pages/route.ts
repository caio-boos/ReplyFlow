import { NextResponse } from "next/server";
import { pagesReport, summarize } from "@/lib/analytics/aggregate";
import { SUMMARY_FIELDS, loadVisits, withAnalytics } from "@/lib/analytics/report";

export function GET(req: Request) {
  return withAnalytics(req, async ({ db, userId, filters }) => {
    const { visits, truncated } = await loadVisits(db, userId, filters, {
      fields: SUMMARY_FIELDS,
      cap: 20_000,
    });
    return NextResponse.json({
      summary: summarize(visits),
      pages: pagesReport(visits),
      truncated,
    });
  });
}
