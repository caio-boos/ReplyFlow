import { NextResponse } from "next/server";
import { journeyReport } from "@/lib/analytics/aggregate";
import { SUMMARY_FIELDS, loadVisits, withAnalytics } from "@/lib/analytics/report";

export function GET(req: Request) {
  return withAnalytics(req, async ({ db, userId, filters }) => {
    const { visits, truncated } = await loadVisits(db, userId, filters, {
      fields: SUMMARY_FIELDS,
      cap: 20_000,
      allPages: true,
    });
    let journeys = journeyReport(visits);
    if (filters.path) journeys = journeys.filter((j) => j.advPath === filters.path);
    return NextResponse.json({ journeys, truncated });
  });
}
