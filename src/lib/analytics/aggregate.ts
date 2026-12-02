/**
 * Agregações puras do painel "Funil & Retenção" (sem Firestore).
 */
import {
  OUTCOMES,
  SCROLL_MILESTONES,
  outcomeRank,
  type Outcome,
  type PageType,
  type StoredVisit,
} from "./visits";

export interface VisitRow extends StoredVisit {
  accountId: string | null;
  /** ISO 8601. */
  createdAt: string;
}

export interface Summary {
  visits: number;
  sessions: number;
  avgScroll: number;
  avgActiveSec: number;
  /** % de visitas que avançaram (ADV→produto, produto→carrinho, carrinho→checkout, checkout→compra). */
  passRate: number;
  /** % de visitas que chegaram ao checkout (ou compraram). */
  checkoutRate: number;
  abandonRate: number;
  purchases: number;
  revenue: number;
  /** Moeda predominante; `revenue` soma só pedidos nela. */
  currency: string | null;
  outcomes: Record<Outcome, number>;
}

const PASS_RANK: Record<PageType, number> = {
  adv: outcomeRank("adv_to_product"),
  product: outcomeRank("add_to_cart"),
  cart: outcomeRank("checkout"),
  checkout: outcomeRank("purchase"),
};

export function passed(v: Pick<StoredVisit, "pageType" | "outcome">): boolean {
  return outcomeRank(v.outcome) >= PASS_RANK[v.pageType];
}

export function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

export function avg(sum: number, count: number): number {
  return count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
}

export interface Order {
  orderId: string;
  revenue: number;
  currency: string | null;
}

/** Pedidos únicos (por orderId/visita) presentes nas visitas. */
export function ordersOf(visits: Pick<StoredVisit, "outcome" | "orderId" | "visitId" | "revenue" | "currency">[]): Order[] {
  const map = new Map<string, Order>();
  for (const v of visits) {
    if (v.outcome !== "purchase") continue;
    const id = v.orderId ?? v.visitId;
    if (!map.has(id)) map.set(id, { orderId: id, revenue: v.revenue, currency: v.currency });
  }
  return [...map.values()];
}

export function primaryCurrency(orders: Order[]): string | null {
  const counts = new Map<string, number>();
  for (const o of orders) if (o.currency) counts.set(o.currency, (counts.get(o.currency) ?? 0) + 1);
  let best: string | null = null;
  for (const [c, n] of counts) if (!best || n > (counts.get(best) ?? 0)) best = c;
  return best;
}

export function revenueOf(orders: Order[], currency: string | null): number {
  const total = orders
    .filter((o) => !currency || !o.currency || o.currency === currency)
    .reduce((s, o) => s + o.revenue, 0);
  return Math.round(total * 100) / 100;
}

export function summarize(visits: VisitRow[]): Summary {
  const sessions = new Set<string>();
  const outcomes = Object.fromEntries(OUTCOMES.map((o) => [o, 0])) as Record<Outcome, number>;
  let scroll = 0;
  let active = 0;
  let pass = 0;
  // Visitas de checkout não têm scroll/tempo: ficam fora das médias de leitura.
  let reading = 0;
  for (const v of visits) {
    sessions.add(v.sessionId);
    outcomes[v.outcome] = (outcomes[v.outcome] ?? 0) + 1;
    if (v.pageType !== "checkout") {
      reading++;
      scroll += v.maxScroll;
      active += v.activeSec;
    }
    if (passed(v)) pass++;
  }
  const orders = ordersOf(visits);
  const currency = primaryCurrency(orders);
  return {
    visits: visits.length,
    sessions: sessions.size,
    avgScroll: avg(scroll, reading),
    avgActiveSec: avg(active, reading),
    passRate: pct(pass, visits.length),
    checkoutRate: pct(outcomes.checkout + outcomes.purchase, visits.length),
    abandonRate: pct(outcomes.abandoned, visits.length),
    purchases: orders.length,
    revenue: revenueOf(orders, currency),
    currency,
    outcomes,
  };
}

export function groupBy<K>(visits: VisitRow[], key: (v: VisitRow) => K): Map<K, VisitRow[]> {
  const map = new Map<K, VisitRow[]>();
  for (const v of visits) {
    const k = key(v);
    const list = map.get(k);
    if (list) list.push(v);
    else map.set(k, [v]);
  }
  return map;
}

// ─── Lista de páginas ────────────────────────────────────────────────────────

export interface PageRow extends Summary {
  shop: string;
  accountId: string | null;
  pageType: PageType;
  path: string;
  title: string;
  lastVisitAt: string;
}

export function pagesReport(visits: VisitRow[]): PageRow[] {
  const groups = groupBy(visits, (v) => `${v.shop}\u0000${v.pageType}\u0000${v.path}`);
  const rows: PageRow[] = [];
  for (const list of groups.values()) {
    // Lista ordenada da mais recente para a mais antiga.
    const latest = list.reduce((a, b) => (a.createdAt >= b.createdAt ? a : b));
    rows.push({
      ...summarize(list),
      shop: latest.shop,
      accountId: latest.accountId,
      pageType: latest.pageType,
      path: latest.path,
      title: list.find((v) => v.pageTitle)?.pageTitle ?? "",
      lastVisitAt: latest.createdAt,
    });
  }
  return rows.sort((a, b) => b.visits - a.visits);
}

// ─── Detalhe da página ───────────────────────────────────────────────────────

export interface DepthStep {
  milestone: number;
  count: number;
  pct: number;
}

export interface AbandonRow {
  block: string;
  count: number;
  pct: number;
  avgScroll: number;
  avgBlockSec: number;
}

export interface RetentionRow {
  block: string;
  count: number;
  pct: number;
  /** Queda (%) em relação ao bloco anterior. */
  dropPct: number;
}

export interface SegmentRow extends Summary {
  key: string;
}

export interface UtmRow extends Summary {
  utmCampaign: string | null;
  utmContent: string | null;
}

export interface PageDetail {
  summary: Summary;
  depth: DepthStep[];
  abandonment: AbandonRow[];
  retention: RetentionRow[];
  devices: SegmentRow[];
  browsers: SegmentRow[];
  utm: UtmRow[];
}

const BLOCK_NUMBER = /^(\d+)\s*\|/;

/**
 * Ordem dos blocos na página: pelo número do bloco quando existe ("03 | …"),
 * senão pela posição média em que aparece na sequência de leitura.
 */
function blockOrder(visits: VisitRow[]): (a: string, b: string) => number {
  const positions = new Map<string, { sum: number; n: number }>();
  for (const v of visits) {
    v.blocksSeen.forEach((b, i) => {
      const p = positions.get(b) ?? { sum: 0, n: 0 };
      p.sum += i;
      p.n++;
      positions.set(b, p);
    });
  }
  const avgPos = (b: string) => {
    const p = positions.get(b);
    return p ? p.sum / p.n : Number.MAX_SAFE_INTEGER;
  };
  return (a, b) => {
    const na = BLOCK_NUMBER.exec(a);
    const nb = BLOCK_NUMBER.exec(b);
    if (na && nb && na[1] !== nb[1]) return Number(na[1]) - Number(nb[1]);
    return avgPos(a) - avgPos(b) || a.localeCompare(b);
  };
}

function segment(visits: VisitRow[], key: (v: VisitRow) => string): SegmentRow[] {
  return [...groupBy(visits, key)]
    .map(([k, list]) => ({ key: k, ...summarize(list) }))
    .sort((a, b) => b.visits - a.visits);
}

export function pageDetail(visits: VisitRow[]): PageDetail {
  const total = visits.length;

  const depth = SCROLL_MILESTONES.map((m) => {
    const count = visits.filter((v) => v[`reached${m}`]).length;
    return { milestone: m, count, pct: pct(count, total) };
  });

  const abandoned = visits.filter((v) => v.outcome === "abandoned");
  const abandonment = [...groupBy(abandoned, (v) => v.lastBlock || "—")]
    .map(([block, list]) => ({
      block,
      count: list.length,
      pct: pct(list.length, abandoned.length),
      avgScroll: avg(list.reduce((s, v) => s + v.maxScroll, 0), list.length),
      avgBlockSec: avg(list.reduce((s, v) => s + (v.blockTimes[block] ?? 0), 0), list.length),
    }))
    .sort((a, b) => b.count - a.count);

  const seenCount = new Map<string, number>();
  for (const v of visits) {
    for (const b of new Set(v.blocksSeen)) seenCount.set(b, (seenCount.get(b) ?? 0) + 1);
  }
  let previous: number | null = null;
  const retention = [...seenCount.keys()].sort(blockOrder(visits)).map((block) => {
    const count = seenCount.get(block) ?? 0;
    const dropPct = previous ? Math.max(0, pct(previous - count, previous)) : 0;
    previous = count;
    return { block, count, pct: pct(count, total), dropPct };
  });

  const utm = [...groupBy(visits, (v) => `${v.utmCampaign ?? ""}\u0000${v.utmContent ?? ""}`)]
    .map(([, list]) => ({
      utmCampaign: list[0].utmCampaign,
      utmContent: list[0].utmContent,
      ...summarize(list),
    }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 100);

  return {
    summary: summarize(visits),
    depth,
    abandonment,
    retention,
    devices: segment(visits, (v) => v.device),
    browsers: segment(visits, (v) => v.inAppBrowser),
    utm,
  };
}

// ─── Sessões ─────────────────────────────────────────────────────────────────

/** Uma sessão (pd_sid) de um visitante numa loja, com tudo o que ela atingiu. */
export interface SessionAgg {
  shop: string;
  sessionId: string;
  /** Atribuição: primeira visita com UTM, senão a primeira visita. */
  utmSource: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  device: VisitRow["device"];
  inAppBrowser: VisitRow["inAppBrowser"];
  firstAt: string;
  maxRank: number;
  /** ADVs ligados à sessão (visitados ou herdados via entryAdv). */
  advs: Set<string>;
  products: Set<string>;
  visits: VisitRow[];
  orders: Order[];
}

export function sessionsOf(visits: VisitRow[]): SessionAgg[] {
  const out: SessionAgg[] = [];
  for (const list of groupBy(visits, (v) => `${v.shop}\u0000${v.sessionId}`).values()) {
    const sorted = [...list].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1));
    const attributed = sorted.find((v) => v.utmSource || v.utmCampaign || v.utmContent) ?? sorted[0];
    const advs = new Set<string>();
    const products = new Set<string>();
    for (const v of sorted) {
      if (v.pageType === "adv") advs.add(v.path);
      else if (v.entryAdv) advs.add(v.entryAdv);
      if (v.pageType === "product") products.add(v.path);
    }
    out.push({
      shop: sorted[0].shop,
      sessionId: sorted[0].sessionId,
      utmSource: attributed.utmSource,
      utmCampaign: attributed.utmCampaign,
      utmContent: attributed.utmContent,
      device: sorted[0].device,
      inAppBrowser: sorted[0].inAppBrowser,
      firstAt: sorted[0].createdAt,
      maxRank: Math.max(...sorted.map((v) => outcomeRank(v.outcome))),
      advs,
      products,
      visits: sorted,
      orders: ordersOf(sorted),
    });
  }
  return out;
}

/** Funil por sessão: quantas sessões atingiram cada etapa. */
export interface Funnel {
  sessions: number;
  clicked: number;
  reachedProduct: number;
  addToCart: number;
  checkout: number;
  purchases: number;
  revenue: number;
  currency: string | null;
  clickRate: number;
  addToCartRate: number;
  checkoutRate: number;
  /** Conversão da sessão em compra (%). */
  purchaseRate: number;
  revenuePerSession: number;
  avgOrderValue: number;
}

function reachedRank(s: SessionAgg, outcome: Outcome) {
  return s.maxRank >= outcomeRank(outcome);
}

export function funnelOf(sessions: SessionAgg[], currencyHint?: string | null): Funnel {
  let clicked = 0;
  let reachedProduct = 0;
  let addToCart = 0;
  let checkout = 0;
  const orders: Order[] = [];
  for (const s of sessions) {
    if (s.products.size > 0 || reachedRank(s, "adv_to_product")) clicked++;
    if (s.products.size > 0) reachedProduct++;
    if (reachedRank(s, "add_to_cart")) addToCart++;
    if (reachedRank(s, "checkout")) checkout++;
    orders.push(...s.orders);
  }
  const currency = currencyHint ?? primaryCurrency(orders);
  const revenue = revenueOf(orders, currency);
  const n = sessions.length;
  return {
    sessions: n,
    clicked,
    reachedProduct,
    addToCart,
    checkout,
    purchases: orders.length,
    revenue,
    currency,
    clickRate: pct(clicked, n),
    addToCartRate: pct(addToCart, n),
    checkoutRate: pct(checkout, n),
    purchaseRate: pct(orders.length, n),
    revenuePerSession: n > 0 ? Math.round((revenue / n) * 100) / 100 : 0,
    avgOrderValue: orders.length > 0 ? Math.round((revenue / orders.length) * 100) / 100 : 0,
  };
}

// ─── Jornada ADV → Produto → Carrinho → Compra ──────────────────────────────

export interface JourneyProduct {
  path: string;
  sessions: number;
  addToCart: number;
  checkout: number;
  purchases: number;
}

export interface JourneyRow {
  shop: string;
  /** `null` = sessões que chegaram ao produto sem passar por um ADV. */
  advPath: string | null;
  advTitle: string;
  entered: number;
  clicked: number;
  reachedProduct: number;
  addToCart: number;
  checkout: number;
  purchases: number;
  revenue: number;
  currency: string | null;
  products: JourneyProduct[];
}

export function journeyReport(visits: VisitRow[]): JourneyRow[] {
  const groups = new Map<string, { shop: string; advPath: string | null; sessions: SessionAgg[] }>();
  for (const s of sessionsOf(visits)) {
    const targets: (string | null)[] = s.advs.size > 0 ? [...s.advs] : [null];
    for (const advPath of targets) {
      const key = `${s.shop}\u0000${advPath ?? ""}`;
      const g = groups.get(key) ?? { shop: s.shop, advPath, sessions: [] };
      // Para um ADV específico, considera só as visitas ligadas a ele.
      const related =
        advPath === null
          ? s
          : {
              ...s,
              visits: s.visits.filter((v) => (v.pageType === "adv" ? v.path === advPath : v.entryAdv === advPath)),
            };
      if (advPath !== null) {
        related.maxRank = Math.max(0, ...related.visits.map((v) => outcomeRank(v.outcome)));
        related.products = new Set(related.visits.filter((v) => v.pageType === "product").map((v) => v.path));
        related.orders = ordersOf(related.visits);
      }
      g.sessions.push(related);
      groups.set(key, g);
    }
  }

  const rows: JourneyRow[] = [];
  for (const g of groups.values()) {
    const f = funnelOf(g.sessions);
    const productMap = new Map<string, JourneyProduct>();
    for (const s of g.sessions) {
      // Conversão posterior é creditada aos produtos vistos na sessão.
      for (const path of s.products) {
        const p = productMap.get(path) ?? { path, sessions: 0, addToCart: 0, checkout: 0, purchases: 0 };
        p.sessions++;
        if (reachedRank(s, "add_to_cart")) p.addToCart++;
        if (reachedRank(s, "checkout")) p.checkout++;
        if (s.orders.length > 0) p.purchases++;
        productMap.set(path, p);
      }
    }
    const advTitle =
      g.advPath === null
        ? ""
        : (g.sessions.flatMap((s) => s.visits).find((v) => v.pageType === "adv" && v.path === g.advPath && v.pageTitle)
            ?.pageTitle ?? "");
    rows.push({
      shop: g.shop,
      advPath: g.advPath,
      advTitle,
      entered: f.sessions,
      clicked: f.clicked,
      reachedProduct: f.reachedProduct,
      addToCart: f.addToCart,
      checkout: f.checkout,
      purchases: f.purchases,
      revenue: f.revenue,
      currency: f.currency,
      products: [...productMap.values()].sort((a, b) => b.sessions - a.sessions).slice(0, 20),
    });
  }
  return rows.sort((a, b) => b.entered - a.entered);
}
