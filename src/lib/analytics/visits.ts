/**
 * Núcleo puro (sem Firestore) do rastreamento de funil: tipos da coleção
 * `page_visits`, sanitização do payload público e merge idempotente.
 * Seguro para cliente e servidor.
 */

export const PAGE_VISITS_COLLECTION = "page_visits";

/** `checkout` = visita ao checkout da Shopify, enviada pelo pixel de eventos de clientes. */
export const PAGE_TYPES = ["adv", "product", "cart", "checkout"] as const;
export type PageType = (typeof PAGE_TYPES)[number];

export const DEVICES = ["mobile", "desktop"] as const;
export type Device = (typeof DEVICES)[number];

export const IN_APP_BROWSERS = ["facebook", "instagram", "tiktok", "line", "browser"] as const;
export type InAppBrowser = (typeof IN_APP_BROWSERS)[number];

/** Em ordem de prioridade — o índice é o rank usado no merge. */
export const OUTCOMES = [
  "reading",
  "abandoned",
  "adv_to_product",
  "add_to_cart",
  "checkout",
  "purchase",
] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const SCROLL_MILESTONES = [10, 25, 50, 75, 90, 100] as const;
export type Milestone = (typeof SCROLL_MILESTONES)[number];
export type ReachedKey = `reached${Milestone}`;

export const TRACK_EVENTS = [
  "page_enter",
  "scroll_milestone",
  "adv_to_product",
  "add_to_cart",
  "checkout",
  "step_change",
  "page_exit",
  "checkout_started",
  "purchase",
] as const;
export type TrackEvent = (typeof TRACK_EVENTS)[number];

export const MAX_PAYLOAD_BYTES = 32 * 1024;

/** User-Agents de robôs/scanners: eventos deles são descartados na ingestão. */
const BOT_UA = /bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|prerender|phantomjs|puppeteer|playwright|selenium|scanner|python-requests|curl\//i;

export function isBotUserAgent(ua: string | null | undefined): boolean {
  return !!ua && BOT_UA.test(ua);
}
export const MAX_BLOCKS = 80;
export const MAX_ACTIONS = 40;
/** Teto de segurança para tempos (24h). */
const MAX_SECONDS = 86_400;
const MAX_REVENUE = 10_000_000;

export interface VisitAction {
  /** Segundos desde a entrada na página. */
  t: number;
  type: string;
  label: string;
  block: string;
}

export type Reached = Record<ReachedKey, boolean>;

/** Campos enviados pelo tracker, já validados e truncados. */
export interface VisitPayload extends Reached {
  event: TrackEvent;
  visitId: string;
  sessionId: string;
  shop: string;
  pageType: PageType;
  path: string;
  pageTitle: string;
  referrer: string;
  device: Device;
  inAppBrowser: InAppBrowser;
  screen: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  utmTerm: string | null;
  clickId: string | null;
  entryAdv: string | null;
  outcome: Outcome;
  maxScroll: number;
  lastBlock: string;
  blocksSeen: string[];
  blockTimes: Record<string, number>;
  actions: VisitAction[];
  activeSec: number;
  totalSec: number;
  /** Pedido gerado (apenas visitas de checkout concluídas). */
  orderId: string | null;
  /** Valor total do pedido na moeda `currency`. */
  revenue: number;
  currency: string | null;
}

/** Estado da visita sem os metadados de servidor. */
export type StoredVisit = Omit<VisitPayload, "event"> & { lastEvent: TrackEvent };

/** Documento `page_visits/{visitId}` (1 por visita de página). */
export interface PageVisitDoc extends StoredVisit {
  /** Loja (`accounts/{id}`) com o mesmo domínio Shopify, se houver. */
  accountId: string | null;
  /** Dono do workspace da loja — escopo de acesso do painel. */
  ownerId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export function outcomeRank(outcome: string | null | undefined): number {
  const i = OUTCOMES.indexOf(outcome as Outcome);
  return i < 0 ? 0 : i;
}

// ─── Sanitização ─────────────────────────────────────────────────────────────

function str(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  return clean.slice(0, max);
}

function optStr(value: unknown, max: number): string | null {
  return str(value, max) || null;
}

function int(value: unknown, min: number, max: number): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

const ID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const SHOP_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

/** Normaliza domínios ("https://Loja.myshopify.com/" → "loja.myshopify.com"). */
export function normalizeShop(value: unknown): string {
  if (typeof value !== "string") return "";
  let s = value.trim().toLowerCase();
  s = s.replace(/^[a-z]+:\/\//, "").split(/[/?#]/)[0].split(":")[0];
  s = s.replace(/^www\./, "");
  if (s && !s.includes(".")) s = `${s}.myshopify.com`;
  return s.slice(0, 150);
}

/** Caminho sem query/hash, sem barra final e com tamanho máximo. */
export function normalizePath(value: unknown): string {
  if (typeof value !== "string") return "";
  let p = value.trim().split(/[?#]/)[0];
  if (!p.startsWith("/")) return "";
  p = p.replace(/\/{2,}/g, "/");
  if (p.length > 1) p = p.replace(/\/+$/, "");
  try {
    p = decodeURI(p);
  } catch {
    // mantém codificado
  }
  return p.slice(0, 255);
}

function sanitizeBlocks(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    const b = str(item, 150);
    if (!b || seen.has(b)) continue;
    seen.add(b);
    out.push(b);
    if (out.length >= MAX_BLOCKS) break;
  }
  return out;
}

function sanitizeBlockTimes(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!value || typeof value !== "object" || Array.isArray(value)) return out;
  let count = 0;
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    const key = str(k, 150);
    if (!key) continue;
    out[key] = int(v, 0, MAX_SECONDS);
    if (++count >= MAX_BLOCKS) break;
  }
  return out;
}

function sanitizeActions(value: unknown): VisitAction[] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(-MAX_ACTIONS)
    .filter((a): a is Record<string, unknown> => !!a && typeof a === "object")
    .map((a) => ({
      t: int(a.t, 0, MAX_SECONDS),
      type: str(a.type, 30) || "action",
      label: str(a.label, 120),
      block: str(a.block, 150),
    }));
}

export type SanitizeResult =
  | { ok: true; payload: VisitPayload }
  | { ok: false; error: string };

/** Valida o JSON recebido do tracker (campos em snake_case). Nunca lança. */
export function sanitizePayload(raw: unknown): SanitizeResult {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "invalid_body" };
  }
  const r = raw as Record<string, unknown>;

  const visitId = typeof r.visit_id === "string" ? r.visit_id.trim() : "";
  const sessionId = typeof r.session_id === "string" ? r.session_id.trim() : "";
  if (!ID_RE.test(visitId)) return { ok: false, error: "invalid_visit_id" };
  if (!ID_RE.test(sessionId)) return { ok: false, error: "invalid_session_id" };

  const shop = normalizeShop(r.shop);
  if (!SHOP_RE.test(shop)) return { ok: false, error: "invalid_shop" };

  if (!PAGE_TYPES.includes(r.page_type as PageType)) {
    return { ok: false, error: "invalid_page_type" };
  }
  const path = normalizePath(r.path);
  if (!path) return { ok: false, error: "invalid_path" };

  const maxScroll = int(r.max_scroll, 0, 100);
  const reached = (m: Milestone) => r[`reached_${m}`] === true || maxScroll >= m;

  return {
    ok: true,
    payload: {
      event: oneOf(r.event, TRACK_EVENTS, "page_enter"),
      visitId,
      sessionId,
      shop,
      pageType: r.page_type as PageType,
      path,
      pageTitle: str(r.page_title, 160),
      referrer: str(r.referrer, 255),
      device: oneOf(r.device, DEVICES, "desktop"),
      inAppBrowser: oneOf(r.in_app_browser, IN_APP_BROWSERS, "browser"),
      screen: str(r.screen, 20),
      utmSource: optStr(r.utm_source, 150),
      utmMedium: optStr(r.utm_medium, 150),
      utmCampaign: optStr(r.utm_campaign, 255),
      utmContent: optStr(r.utm_content, 255),
      utmTerm: optStr(r.utm_term, 255),
      clickId: optStr(r.click_id, 255),
      entryAdv: r.entry_adv ? normalizePath(r.entry_adv) || null : null,
      outcome: oneOf(r.outcome, OUTCOMES, "reading"),
      maxScroll,
      reached10: reached(10),
      reached25: reached(25),
      reached50: reached(50),
      reached75: reached(75),
      reached90: reached(90),
      reached100: reached(100),
      lastBlock: str(r.last_block, 150),
      blocksSeen: sanitizeBlocks(r.blocks_seen),
      blockTimes: sanitizeBlockTimes(r.block_times),
      actions: sanitizeActions(r.actions),
      activeSec: int(r.active_sec, 0, MAX_SECONDS),
      totalSec: int(r.total_sec, 0, MAX_SECONDS),
      orderId: optStr(r.order_id, 64),
      revenue: money(r.revenue),
      currency: typeof r.currency === "string" && /^[A-Za-z]{3}$/.test(r.currency) ? r.currency.toUpperCase() : null,
    },
  };
}

function money(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(Math.min(n, MAX_REVENUE) * 100) / 100;
}

// ─── Merge (upsert por visitId) ──────────────────────────────────────────────

/** Converte o payload no estado inicial de uma visita nova. */
export function visitFromPayload(payload: VisitPayload): StoredVisit {
  const { event, ...rest } = payload;
  return { ...rest, lastEvent: event };
}

/**
 * Combina o estado salvo com um evento novo sem regredir nada, mesmo que os
 * eventos cheguem fora de ordem (beacons concorrentes na saída da página).
 */
export function mergeVisit(existing: StoredVisit, incoming: VisitPayload): StoredVisit {
  const blocksSeen = [...existing.blocksSeen];
  const seen = new Set(blocksSeen);
  for (const b of incoming.blocksSeen) {
    if (blocksSeen.length >= MAX_BLOCKS) break;
    if (!seen.has(b)) {
      seen.add(b);
      blocksSeen.push(b);
    }
  }

  const blockTimes: Record<string, number> = { ...existing.blockTimes };
  for (const [k, v] of Object.entries(incoming.blockTimes)) {
    if (!(k in blockTimes) && Object.keys(blockTimes).length >= MAX_BLOCKS) continue;
    blockTimes[k] = Math.max(blockTimes[k] ?? 0, v);
  }

  // Um evento atrasado não pode sobrescrever o "último bloco" de um mais recente.
  const incomingIsNewer = incoming.totalSec >= existing.totalSec;

  return {
    // Atributos fixos da visita: mantém o primeiro valor conhecido.
    visitId: existing.visitId,
    sessionId: existing.sessionId || incoming.sessionId,
    shop: existing.shop || incoming.shop,
    pageType: existing.pageType || incoming.pageType,
    path: existing.path || incoming.path,
    pageTitle: existing.pageTitle || incoming.pageTitle,
    referrer: existing.referrer || incoming.referrer,
    device: existing.device || incoming.device,
    inAppBrowser: existing.inAppBrowser || incoming.inAppBrowser,
    screen: existing.screen || incoming.screen,
    utmSource: existing.utmSource ?? incoming.utmSource,
    utmMedium: existing.utmMedium ?? incoming.utmMedium,
    utmCampaign: existing.utmCampaign ?? incoming.utmCampaign,
    utmContent: existing.utmContent ?? incoming.utmContent,
    utmTerm: existing.utmTerm ?? incoming.utmTerm,
    clickId: existing.clickId ?? incoming.clickId,
    entryAdv: existing.entryAdv ?? incoming.entryAdv,

    outcome:
      outcomeRank(incoming.outcome) > outcomeRank(existing.outcome)
        ? incoming.outcome
        : existing.outcome,
    maxScroll: Math.max(existing.maxScroll, incoming.maxScroll),
    reached10: existing.reached10 || incoming.reached10,
    reached25: existing.reached25 || incoming.reached25,
    reached50: existing.reached50 || incoming.reached50,
    reached75: existing.reached75 || incoming.reached75,
    reached90: existing.reached90 || incoming.reached90,
    reached100: existing.reached100 || incoming.reached100,
    activeSec: Math.max(existing.activeSec, incoming.activeSec),
    totalSec: Math.max(existing.totalSec, incoming.totalSec),
    lastBlock: incomingIsNewer ? incoming.lastBlock || existing.lastBlock : existing.lastBlock,
    lastEvent: incomingIsNewer ? incoming.event : existing.lastEvent,
    blocksSeen,
    blockTimes,
    actions:
      incoming.actions.length >= existing.actions.length ? incoming.actions : existing.actions,
    orderId: existing.orderId ?? incoming.orderId,
    revenue: Math.max(existing.revenue, incoming.revenue),
    currency: existing.currency ?? incoming.currency,
  };
}

/** Lê um documento salvo tolerando campos ausentes (dados antigos/parciais). */
export function storedFromData(data: Record<string, unknown>): StoredVisit {
  const asStr = (v: unknown) => (typeof v === "string" ? v : "");
  const asOpt = (v: unknown) => (typeof v === "string" && v ? v : null);
  const asNum = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  return {
    visitId: asStr(data.visitId),
    sessionId: asStr(data.sessionId),
    shop: asStr(data.shop),
    pageType: oneOf(data.pageType, PAGE_TYPES, "adv"),
    path: asStr(data.path),
    pageTitle: asStr(data.pageTitle),
    referrer: asStr(data.referrer),
    device: oneOf(data.device, DEVICES, "desktop"),
    inAppBrowser: oneOf(data.inAppBrowser, IN_APP_BROWSERS, "browser"),
    screen: asStr(data.screen),
    utmSource: asOpt(data.utmSource),
    utmMedium: asOpt(data.utmMedium),
    utmCampaign: asOpt(data.utmCampaign),
    utmContent: asOpt(data.utmContent),
    utmTerm: asOpt(data.utmTerm),
    clickId: asOpt(data.clickId),
    entryAdv: asOpt(data.entryAdv),
    outcome: oneOf(data.outcome, OUTCOMES, "reading"),
    maxScroll: asNum(data.maxScroll),
    reached10: data.reached10 === true,
    reached25: data.reached25 === true,
    reached50: data.reached50 === true,
    reached75: data.reached75 === true,
    reached90: data.reached90 === true,
    reached100: data.reached100 === true,
    lastBlock: asStr(data.lastBlock),
    lastEvent: oneOf(data.lastEvent, TRACK_EVENTS, "page_enter"),
    blocksSeen: Array.isArray(data.blocksSeen)
      ? data.blocksSeen.filter((b): b is string => typeof b === "string")
      : [],
    blockTimes:
      data.blockTimes && typeof data.blockTimes === "object" && !Array.isArray(data.blockTimes)
        ? Object.fromEntries(
            Object.entries(data.blockTimes as Record<string, unknown>).map(([k, v]) => [k, asNum(v)]),
          )
        : {},
    actions: Array.isArray(data.actions) ? (data.actions as VisitAction[]) : [],
    activeSec: asNum(data.activeSec),
    totalSec: asNum(data.totalSec),
    orderId: asOpt(data.orderId),
    revenue: asNum(data.revenue),
    currency: asOpt(data.currency),
  };
}
