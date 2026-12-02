/**
 * Relatório consolidado do painel: visão geral, série diária, rankings de
 * advertoriais/produtos/criativos/origens e destaques automáticos.
 */
import {
  avg,
  funnelOf,
  groupBy,
  pct,
  sessionsOf,
  type Funnel,
  type SessionAgg,
  type VisitRow,
} from "./aggregate";
import { outcomeRank } from "./visits";

/** Mínimo de sessões para um item concorrer a "melhor"/"pior". */
export const MIN_SESSIONS_ADV = 20;
export const MIN_SESSIONS_SEGMENT = 10;

export type RankMetric = "purchaseRate" | "checkoutRate" | "addToCartRate" | "clickRate";

export interface DailyPoint {
  date: string;
  sessions: number;
  clicked: number;
  addToCart: number;
  checkout: number;
  purchases: number;
  revenue: number;
}

export interface AdvRow extends Funnel {
  shop: string;
  path: string;
  title: string;
  visits: number;
  avgScroll: number;
  avgActiveSec: number;
  abandonRate: number;
  topExitBlock: string | null;
  score: number;
  lowSample: boolean;
  rank: number;
}

export interface ProductRow extends Funnel {
  shop: string;
  path: string;
  title: string;
  visits: number;
  avgScroll: number;
  avgActiveSec: number;
}

export interface SegmentRow extends Funnel {
  key: string;
  campaign?: string | null;
}

export type Insight =
  | { type: "bestAdv"; path: string; title: string; metric: RankMetric; value: number; avg: number; sessions: number; lowSample: boolean }
  | { type: "worstAdv"; path: string; title: string; metric: RankMetric; value: number; avg: number; sessions: number }
  | { type: "topRevenueAdv"; path: string; title: string; revenue: number; currency: string | null; purchases: number }
  | { type: "bestCreative"; label: string; metric: RankMetric; value: number; avg: number; sessions: number }
  | { type: "bestSource"; key: string; metric: RankMetric; value: number; avg: number; sessions: number }
  | { type: "device"; metric: RankMetric; mobile: number; desktop: number; mobileSessions: number; desktopSessions: number }
  | { type: "weakestStep"; from: FunnelStep; to: FunnelStep; rate: number }
  | { type: "topExit"; path: string; title: string; block: string; pct: number }
  | { type: "noPurchases" };

export type FunnelStep = "sessions" | "clicked" | "reachedProduct" | "addToCart" | "checkout" | "purchases";

export interface Report {
  overview: Funnel & { visits: number; avgScroll: number; avgActiveSec: number };
  daily: DailyPoint[];
  metric: RankMetric;
  advs: AdvRow[];
  products: ProductRow[];
  creatives: SegmentRow[];
  sources: SegmentRow[];
  devices: SegmentRow[];
  insights: Insight[];
}

function dayKey(iso: string, tz: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(
      new Date(iso),
    );
  } catch {
    return iso.slice(0, 10);
  }
}

function dailySeries(sessions: SessionAgg[], start: Date, end: Date, tz: string, currency: string | null): DailyPoint[] {
  const byDay = new Map<string, SessionAgg[]>();
  for (const s of sessions) {
    const k = dayKey(s.firstAt, tz);
    const list = byDay.get(k);
    if (list) list.push(s);
    else byDay.set(k, [s]);
  }
  const points: DailyPoint[] = [];
  const seen = new Set<string>();
  // Inclui dias sem visitas para o gráfico não "pular" datas.
  for (let t = start.getTime(); t <= end.getTime() + 86_400_000; t += 86_400_000) {
    const k = dayKey(new Date(Math.min(t, end.getTime())).toISOString(), tz);
    if (seen.has(k)) continue;
    seen.add(k);
    const f = funnelOf(byDay.get(k) ?? [], currency);
    points.push({
      date: k,
      sessions: f.sessions,
      clicked: f.clicked,
      addToCart: f.addToCart,
      checkout: f.checkout,
      purchases: f.purchases,
      revenue: f.revenue,
    });
  }
  return points.sort((a, b) => a.date.localeCompare(b.date));
}

function readingStats(visits: VisitRow[]) {
  const reading = visits.filter((v) => v.pageType !== "checkout");
  return {
    visits: visits.length,
    avgScroll: avg(reading.reduce((s, v) => s + v.maxScroll, 0), reading.length),
    avgActiveSec: avg(reading.reduce((s, v) => s + v.activeSec, 0), reading.length),
  };
}

function chooseMetric(f: Funnel): RankMetric {
  if (f.purchases > 0) return "purchaseRate";
  if (f.checkout > 0) return "checkoutRate";
  if (f.addToCart > 0) return "addToCartRate";
  return "clickRate";
}

function segments(
  sessions: SessionAgg[],
  key: (s: SessionAgg) => string,
  currency: string | null,
  extra?: (list: SessionAgg[]) => Partial<SegmentRow>,
): SegmentRow[] {
  const map = new Map<string, SessionAgg[]>();
  for (const s of sessions) {
    const k = key(s);
    const list = map.get(k);
    if (list) list.push(s);
    else map.set(k, [s]);
  }
  return [...map]
    .map(([k, list]) => ({ key: k, ...funnelOf(list, currency), ...(extra?.(list) ?? {}) }))
    .sort((a, b) => b.sessions - a.sessions);
}

function bestOf<T extends Funnel>(rows: T[], metric: RankMetric, min: number): T | null {
  const eligible = rows.filter((r) => r.sessions >= min);
  if (eligible.length === 0) return null;
  return eligible.reduce((a, b) => (b[metric] > a[metric] || (b[metric] === a[metric] && b.revenue > a.revenue) ? b : a));
}

export function buildReport(visits: VisitRow[], opts: { start: Date; end: Date; tz: string }): Report {
  const sessions = sessionsOf(visits);
  const overviewFunnel = funnelOf(sessions);
  const currency = overviewFunnel.currency;

  // ── Advertoriais ──
  const advVisits = groupBy(
    visits.filter((v) => v.pageType === "adv"),
    (v) => `${v.shop}\u0000${v.path}`,
  );
  const advSessions = new Map<string, SessionAgg[]>();
  for (const s of sessions) {
    for (const path of s.advs) {
      const k = `${s.shop}\u0000${path}`;
      // Sessão restrita ao que veio deste ADV (evita creditar conversões de outro ADV).
      const related = s.visits.filter((v) => (v.pageType === "adv" ? v.path === path : v.entryAdv === path));
      const scoped: SessionAgg = {
        ...s,
        visits: related,
        maxRank: s.advs.size === 1 ? s.maxRank : Math.max(0, ...related.map((v) => outcomeRank(v.outcome))),
        products: new Set(related.filter((v) => v.pageType === "product").map((v) => v.path)),
        orders: s.advs.size === 1 ? s.orders : s.orders.filter((o) => related.some((v) => (v.orderId ?? v.visitId) === o.orderId)),
      };
      const list = advSessions.get(k);
      if (list) list.push(scoped);
      else advSessions.set(k, [scoped]);
    }
  }

  const advFunnels = [...advSessions].map(([k, list]) => ({ k, f: funnelOf(list, currency) }));
  const allAdv = funnelOf([...advSessions.values()].flat(), currency);
  const metric = chooseMetric(allAdv);

  const advs: AdvRow[] = advFunnels.map(({ k, f }) => {
    const [shop, path] = k.split("\u0000");
    const pv = advVisits.get(k) ?? [];
    const abandoned = pv.filter((v) => v.outcome === "abandoned");
    const exits = groupBy(abandoned, (v) => v.lastBlock || "");
    let topExitBlock: string | null = null;
    let topCount = 0;
    for (const [block, list] of exits) {
      if (block && list.length > topCount) {
        topExitBlock = block;
        topCount = list.length;
      }
    }
    return {
      ...f,
      shop,
      path,
      title: pv.find((v) => v.pageTitle)?.pageTitle ?? "",
      ...readingStats(pv),
      abandonRate: pct(abandoned.length, pv.length),
      topExitBlock,
      score: f[metric],
      lowSample: f.sessions < MIN_SESSIONS_ADV,
      rank: 0,
    };
  });
  // Ranking: itens com amostra suficiente primeiro, depois pela métrica principal.
  advs.sort(
    (a, b) =>
      Number(a.lowSample) - Number(b.lowSample) ||
      b.score - a.score ||
      b.revenue - a.revenue ||
      b.sessions - a.sessions,
  );
  advs.forEach((a, i) => (a.rank = i + 1));

  // ── Produtos ──
  const productVisits = groupBy(
    visits.filter((v) => v.pageType === "product"),
    (v) => `${v.shop}\u0000${v.path}`,
  );
  const products: ProductRow[] = [...productVisits]
    .map(([k, pv]) => {
      const [shop, path] = k.split("\u0000");
      const ps = sessions.filter((s) => s.shop === shop && s.products.has(path));
      return {
        ...funnelOf(ps, currency),
        shop,
        path,
        title: pv.find((v) => v.pageTitle)?.pageTitle ?? "",
        ...readingStats(pv),
      };
    })
    .sort((a, b) => b.sessions - a.sessions);

  // ── Criativos / origens ──
  const creatives = segments(
    sessions.filter((s) => s.utmContent || s.utmCampaign),
    (s) => `${s.utmContent ?? ""}\u0000${s.utmCampaign ?? ""}`,
    currency,
  ).map((r) => {
    const [content, campaign] = r.key.split("\u0000");
    return { ...r, key: content, campaign: campaign || null };
  });
  const sources = segments(sessions, (s) => s.inAppBrowser, currency);
  const devices = segments(sessions, (s) => s.device, currency);

  // ── Destaques ──
  const insights: Insight[] = [];
  const advAvg = allAdv[metric];
  const best = bestOf(advs, metric, MIN_SESSIONS_ADV) ?? (advs[0] && advs[0].sessions > 0 ? advs[0] : null);
  if (best) {
    insights.push({
      type: "bestAdv",
      path: best.path,
      title: best.title,
      metric,
      value: best[metric],
      avg: advAvg,
      sessions: best.sessions,
      lowSample: best.sessions < MIN_SESSIONS_ADV,
    });
  }
  const eligibleAdvs = advs.filter((a) => a.sessions >= MIN_SESSIONS_ADV);
  if (eligibleAdvs.length > 1) {
    const worst = eligibleAdvs.reduce((a, b) => (b[metric] < a[metric] ? b : a));
    if (worst !== best && worst[metric] < advAvg) {
      insights.push({ type: "worstAdv", path: worst.path, title: worst.title, metric, value: worst[metric], avg: advAvg, sessions: worst.sessions });
    }
  }
  const topRevenue = advs.reduce<AdvRow | null>((a, b) => (b.revenue > (a?.revenue ?? 0) ? b : a), null);
  if (topRevenue && topRevenue.revenue > 0) {
    insights.push({
      type: "topRevenueAdv",
      path: topRevenue.path,
      title: topRevenue.title,
      revenue: topRevenue.revenue,
      currency: topRevenue.currency,
      purchases: topRevenue.purchases,
    });
  }
  const overallMetric = overviewFunnel[metric];
  const bestCreative = bestOf(creatives, metric, MIN_SESSIONS_SEGMENT);
  if (bestCreative && bestCreative[metric] > 0) {
    insights.push({
      type: "bestCreative",
      label: bestCreative.key || bestCreative.campaign || "—",
      metric,
      value: bestCreative[metric],
      avg: overallMetric,
      sessions: bestCreative.sessions,
    });
  }
  const bestSource = sources.length > 1 ? bestOf(sources, metric, MIN_SESSIONS_SEGMENT) : null;
  if (bestSource && bestSource[metric] > 0) {
    insights.push({ type: "bestSource", key: bestSource.key, metric, value: bestSource[metric], avg: overallMetric, sessions: bestSource.sessions });
  }
  const mobile = devices.find((d) => d.key === "mobile");
  const desktop = devices.find((d) => d.key === "desktop");
  if (mobile && desktop && mobile.sessions >= MIN_SESSIONS_SEGMENT && desktop.sessions >= MIN_SESSIONS_SEGMENT) {
    insights.push({
      type: "device",
      metric,
      mobile: mobile[metric],
      desktop: desktop[metric],
      mobileSessions: mobile.sessions,
      desktopSessions: desktop.sessions,
    });
  }
  const steps: FunnelStep[] = ["sessions", "clicked", "reachedProduct", "addToCart", "checkout", "purchases"];
  const source = allAdv.sessions > 0 ? allAdv : overviewFunnel;
  let weakest: Insight | null = null;
  let weakestRate = Infinity;
  for (let i = 1; i < steps.length; i++) {
    const from = source[steps[i - 1] as keyof Funnel] as number;
    const to = source[steps[i] as keyof Funnel] as number;
    if (from < MIN_SESSIONS_SEGMENT) continue;
    // Sem pixel de compra instalado, a etapa final não é medida: ignora.
    if (steps[i] === "purchases" && overviewFunnel.purchases === 0) continue;
    const rate = pct(to, from);
    if (rate < weakestRate) {
      weakestRate = rate;
      weakest = { type: "weakestStep", from: steps[i - 1], to: steps[i], rate };
    }
  }
  if (weakest) insights.push(weakest);
  const busiest = [...advs].sort((a, b) => b.visits - a.visits)[0];
  if (busiest?.topExitBlock) {
    const pv = advVisits.get(`${busiest.shop}\u0000${busiest.path}`) ?? [];
    const abandoned = pv.filter((v) => v.outcome === "abandoned");
    const count = abandoned.filter((v) => v.lastBlock === busiest.topExitBlock).length;
    insights.push({
      type: "topExit",
      path: busiest.path,
      title: busiest.title,
      block: busiest.topExitBlock,
      pct: pct(count, abandoned.length),
    });
  }
  if (overviewFunnel.purchases === 0 && sessions.length > 0) insights.push({ type: "noPurchases" });

  return {
    overview: { ...overviewFunnel, ...readingStats(visits) },
    daily: dailySeries(sessions, opts.start, opts.end, opts.tz, currency),
    metric,
    advs,
    products,
    creatives: creatives.slice(0, 100),
    sources,
    devices,
    insights,
  };
}
