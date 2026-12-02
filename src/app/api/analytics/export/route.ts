import { loadVisits, withAnalytics } from "@/lib/analytics/report";
import { toCsv } from "@/lib/analytics/csv";

const COLUMNS = [
  "created_at", "shop", "page_type", "path", "page_title", "outcome", "max_scroll",
  "active_sec", "total_sec", "last_block", "blocks_seen", "actions", "device",
  "in_app_browser", "screen", "utm_source", "utm_medium", "utm_campaign", "utm_content",
  "utm_term", "click_id", "entry_adv", "referrer", "order_id", "revenue", "currency",
  "session_id", "visit_id",
];

/** Visitas brutas em CSV (limitado às mais recentes do período). */
export function GET(req: Request) {
  return withAnalytics(req, async ({ db, userId, filters, params }) => {
    const { visits } = await loadVisits(db, userId, filters, { cap: 20_000 });
    const sep = params.get("sep") === ";" ? ";" : ",";
    const decimal = params.get("decimal") === "," ? "," : ".";
    const rows = visits.map((v) => [
      v.createdAt, v.shop, v.pageType, v.path, v.pageTitle, v.outcome, v.maxScroll,
      v.activeSec, v.totalSec, v.lastBlock, v.blocksSeen.join(" > "),
      v.actions.map((a) => `${a.t}s ${a.type}${a.label ? `: ${a.label}` : ""}`).join(" | "),
      v.device, v.inAppBrowser, v.screen, v.utmSource, v.utmMedium, v.utmCampaign,
      v.utmContent, v.utmTerm, v.clickId, v.entryAdv, v.referrer, v.orderId,
      v.revenue || null, v.currency, v.sessionId, v.visitId,
    ]);
    const date = new Date().toISOString().slice(0, 10);
    return new Response(toCsv(COLUMNS, rows, { sep, decimal }), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="visitas-${date}.csv"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
