import { NextResponse } from "next/server";
import { loadVisits, withAnalytics } from "@/lib/analytics/report";

const MAX_PAGE_SIZE = 100;

export function GET(req: Request) {
  return withAnalytics(req, async ({ db, userId, filters, params }) => {
    const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, Number(params.get("pageSize")) || 25));
    const page = Math.max(1, Math.floor(Number(params.get("page")) || 1));
    const { visits, truncated } = await loadVisits(db, userId, filters, { cap: 2_000, spread: false });
    const totalPages = Math.max(1, Math.ceil(visits.length / pageSize));
    return NextResponse.json({
      visits: visits.slice((page - 1) * pageSize, page * pageSize),
      total: visits.length,
      page,
      pageSize,
      totalPages,
      truncated,
    });
  });
}
