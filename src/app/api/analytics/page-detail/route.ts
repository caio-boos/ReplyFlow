import { NextResponse } from "next/server";
import { pageDetail } from "@/lib/analytics/aggregate";
import { DETAIL_FIELDS, loadVisits, withAnalytics } from "@/lib/analytics/report";

export function GET(req: Request) {
  return withAnalytics(req, async ({ db, userId, filters }) => {
    if (!filters.path) {
      return NextResponse.json({ error: "path is required" }, { status: 400 });
    }
    const { visits, truncated } = await loadVisits(db, userId, filters, {
      fields: DETAIL_FIELDS,
      cap: 10_000,
    });
    return NextResponse.json({
      shop: filters.shop,
      path: filters.path,
      title: visits.find((v) => v.pageTitle)?.pageTitle ?? "",
      pageType: visits[0]?.pageType ?? filters.pageType,
      ...pageDetail(visits),
      truncated,
    });
  });
}
