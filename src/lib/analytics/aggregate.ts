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
  /** % de visitas que avançaram (ADV→produto, produto→carrinho, carrinho→checkout). */
  passRate: number;
  /** % de visitas que chegaram ao checkout. */
  checkoutRate: number;
  abandonRate: number;
  outcomes: Record<Outcome, number>;
}

const PASS_RANK: Record<PageType, number> = {
  adv: outcomeRank("adv_to_product"),
  product: outcomeRank("add_to_cart"),
  cart: outcomeRank("checkout"),
};

export function passed(v: Pick<StoredVisit, "pageType" | "outcome">): boolean {
  return outcomeRank(v.outcome) >= PASS_RANK[v.pageType];
}

function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

function avg(sum: number, count: number): number {
  return count > 0 ? Math.round((sum / count) * 10) / 10 : 0;
}

export function summarize(visits: VisitRow[]): Summary {
  const sessions = new Set<string>();
  const outcomes = Object.fromEntries(OUTCOMES.map((o) => [o, 0])) as Record<Outcome, number>;
  let scroll = 0;
  let active = 0;
  let pass = 0;
  for (const v of visits) {
    sessions.add(v.sessionId);
    outcomes[v.outcome] = (outcomes[v.outcome] ?? 0) + 1;
    scroll += v.maxScroll;
    active += v.activeSec;
    if (passed(v)) pass++;
  }
  return {
    visits: visits.length,
    sessions: sessions.size,
    avgScroll: avg(scroll, visits.length),
    avgActiveSec: avg(active, visits.length),
    passRate: pct(pass, visits.length),
    checkoutRate: pct(outcomes.checkout, visits.length),
    abandonRate: pct(outcomes.abandoned, visits.length),
    outcomes,
  };
}

function groupBy<K>(visits: VisitRow[], key: (v: VisitRow) => K): Map<K, VisitRow[]> {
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

// ─── Jornada ADV → Produto → Carrinho ────────────────────────────────────────

export interface JourneyProduct {
  path: string;
  sessions: number;
  addToCart: number;
  checkout: number;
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
  products: JourneyProduct[];
}

export function journeyReport(visits: VisitRow[]): JourneyRow[] {
  const rows = new Map<string, JourneyRow>();
  const productStats = new Map<string, Map<string, JourneyProduct>>();

  const row = (shop: string, advPath: string | null): JourneyRow => {
    const key = `${shop}\u0000${advPath ?? ""}`;
    let r = rows.get(key);
    if (!r) {
      r = { shop, advPath, advTitle: "", entered: 0, clicked: 0, reachedProduct: 0, addToCart: 0, checkout: 0, products: [] };
      rows.set(key, r);
      productStats.set(key, new Map());
    }
    return r;
  };

  for (const sessionVisits of groupBy(visits, (v) => `${v.shop}\u0000${v.sessionId}`).values()) {
    const shop = sessionVisits[0].shop;
    const advPaths = new Set(sessionVisits.filter((v) => v.pageType === "adv").map((v) => v.path));
    const orphan = sessionVisits.some((v) => v.pageType !== "adv" && (!v.entryAdv || !advPaths.has(v.entryAdv)));
    const targets: (string | null)[] = [...advPaths];
    if (orphan && advPaths.size === 0) targets.push(null);

    for (const advPath of targets) {
      const related = sessionVisits.filter((v) =>
        advPath === null
          ? v.pageType !== "adv"
          : (v.pageType === "adv" && v.path === advPath) || (v.pageType !== "adv" && v.entryAdv === advPath),
      );
      const products = related.filter((v) => v.pageType === "product");
      const maxRank = Math.max(...related.map((v) => outcomeRank(v.outcome)));
      const advClicked = related.some((v) => v.pageType === "adv" && outcomeRank(v.outcome) >= outcomeRank("adv_to_product"));

      const r = row(shop, advPath);
      if (!r.advTitle && advPath) r.advTitle = related.find((v) => v.pageType === "adv" && v.pageTitle)?.pageTitle ?? "";
      r.entered++;
      if (advClicked || products.length > 0) r.clicked++;
      if (products.length > 0) r.reachedProduct++;
      if (maxRank >= outcomeRank("add_to_cart")) r.addToCart++;
      if (maxRank >= outcomeRank("checkout")) r.checkout++;

      const stats = productStats.get(`${shop}\u0000${advPath ?? ""}`)!;
      // Conversão posterior (carrinho/checkout) é creditada aos produtos vistos na sessão.
      for (const productPath of new Set(products.map((p) => p.path))) {
        const p = stats.get(productPath) ?? { path: productPath, sessions: 0, addToCart: 0, checkout: 0 };
        p.sessions++;
        if (maxRank >= outcomeRank("add_to_cart")) p.addToCart++;
        if (maxRank >= outcomeRank("checkout")) p.checkout++;
        stats.set(productPath, p);
      }
    }
  }

  for (const [key, r] of rows) {
    r.products = [...(productStats.get(key)?.values() ?? [])].sort((a, b) => b.sessions - a.sessions).slice(0, 20);
  }
  return [...rows.values()].sort((a, b) => b.entered - a.entered);
}
