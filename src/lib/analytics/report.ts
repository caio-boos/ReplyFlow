import { NextResponse } from "next/server";
import type { Firestore, Query } from "firebase-admin/firestore";
import { getSession } from "@/lib/auth/session";
import { getOwnedAccountIds } from "@/lib/auth/owned-accounts";
import { getAdminDb } from "@/lib/firebase/admin";
import { getT } from "@/lib/i18n/server";
import type { VisitRow } from "./aggregate";
import {
  DEVICES,
  IN_APP_BROWSERS,
  PAGE_TYPES,
  PAGE_VISITS_COLLECTION,
  normalizePath,
  normalizeShop,
  storedFromData,
  type Device,
  type InAppBrowser,
  type PageType,
} from "./visits";

export interface AnalyticsFilters {
  accountId: string | null;
  shop: string | null;
  start: Date;
  end: Date;
  pageType: PageType | null;
  path: string | null;
  device: Device | null;
  inAppBrowser: InAppBrowser | null;
  utmCampaign: string | null;
  utmContent: string | null;
}

const DAY_MS = 86_400_000;
const MAX_RANGE_MS = 366 * DAY_MS;
/** Máximo de fatias por consulta (≈ 1 por dia até 31 dias). */
const MAX_SLICES = 31;

function parseDate(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function pick<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return value && allowed.includes(value as T) ? (value as T) : null;
}

export function parseFilters(params: URLSearchParams): AnalyticsFilters {
  const end = parseDate(params.get("endDate")) ?? new Date();
  let start = parseDate(params.get("startDate")) ?? new Date(end.getTime() - 7 * DAY_MS);
  if (start > end) start = new Date(end.getTime() - DAY_MS);
  if (end.getTime() - start.getTime() > MAX_RANGE_MS) start = new Date(end.getTime() - MAX_RANGE_MS);

  const account = params.get("accountId") ?? params.get("storeId");
  const text = (key: string) => params.get(key)?.trim().toLowerCase().slice(0, 255) || null;

  return {
    accountId: account && account !== "all" ? account : null,
    shop: params.get("shop") ? normalizeShop(params.get("shop")) || null : null,
    start,
    end,
    pageType: pick(params.get("pageType"), PAGE_TYPES),
    path: params.get("path") ? normalizePath(params.get("path")) || null : null,
    device: pick(params.get("device"), DEVICES),
    inAppBrowser: pick(params.get("inAppBrowser"), IN_APP_BROWSERS),
    utmCampaign: text("utmCampaign"),
    utmContent: text("utmContent"),
  };
}

/** Campos leves (sem trilhas) para relatórios agregados. */
export const SUMMARY_FIELDS = [
  "visitId", "sessionId", "shop", "accountId", "pageType", "path", "pageTitle",
  "device", "inAppBrowser", "utmSource", "utmCampaign", "utmContent", "entryAdv", "outcome",
  "maxScroll", "activeSec", "createdAt", "orderId", "revenue", "currency",
];

/** Relatório consolidado: resumo + último bloco (para "onde mais saem"). */
export const REPORT_FIELDS = [...SUMMARY_FIELDS, "lastBlock"];

/** Tudo menos a trilha de ações — usado no detalhe da página. */
export const DETAIL_FIELDS = [
  ...SUMMARY_FIELDS,
  "lastBlock", "blocksSeen", "blockTimes", "totalSec",
  "reached10", "reached25", "reached50", "reached75", "reached90", "reached100",
];

interface LoadOptions {
  fields?: string[];
  /** Máximo de visitas lidas (por loja e no total). */
  cap: number;
  /** Ignora os filtros de tipo/caminho (jornada usa todas as páginas). */
  allPages?: boolean;
  /** false = só as mais recentes (lista de sessões), sem dividir por dia. */
  spread?: boolean;
}

export interface LoadResult {
  visits: VisitRow[];
  truncated: boolean;
}

function toIso(value: unknown): string {
  if (value && typeof value === "object" && "toDate" in value) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (value instanceof Date) return value.toISOString();
  return new Date(0).toISOString();
}

function matches(v: VisitRow, f: AnalyticsFilters, allPages: boolean): boolean {
  if (f.shop && v.shop !== f.shop) return false;
  if (!allPages && f.pageType && v.pageType !== f.pageType) return false;
  if (!allPages && f.path && v.path !== f.path) return false;
  if (f.device && v.device !== f.device) return false;
  if (f.inAppBrowser && v.inAppBrowser !== f.inAppBrowser) return false;
  if (f.utmCampaign && !(v.utmCampaign ?? "").toLowerCase().includes(f.utmCampaign)) return false;
  if (f.utmContent && !(v.utmContent ?? "").toLowerCase().includes(f.utmContent)) return false;
  return true;
}

/**
 * Visitas das lojas visíveis ao usuário (dono: todas; membro: as liberadas),
 * mais recentes primeiro. Visitas de domínios sem loja cadastrada nunca são
 * expostas.
 */
export async function loadVisits(
  db: Firestore,
  userId: string,
  filters: AnalyticsFilters,
  { fields, cap, allPages = false, spread = true }: LoadOptions,
): Promise<LoadResult> {
  let accountIds = await getOwnedAccountIds(db, userId);
  if (filters.accountId) accountIds = accountIds.filter((id) => id === filters.accountId);
  if (accountIds.length === 0) return { visits: [], truncated: false };

  let truncated = false;
  const toRow = (d: FirebaseFirestore.QueryDocumentSnapshot): VisitRow => {
    const data = d.data();
    return {
      ...storedFromData(data),
      visitId: d.id,
      accountId: typeof data.accountId === "string" ? data.accountId : null,
      createdAt: toIso(data.createdAt),
    };
  };

  // O limite é dividido igualmente entre fatias do período (até 1 por dia).
  // Assim, se um dia tiver tráfego enorme, ele não "empurra" os demais dias
  // para fora do resultado — antes só os dias mais recentes apareciam.
  const startMs = filters.start.getTime();
  const endMs = filters.end.getTime();
  const slices = spread ? Math.max(1, Math.min(MAX_SLICES, Math.ceil((endMs - startMs) / DAY_MS))) : 1;
  const sliceMs = (endMs - startMs) / slices;
  const sliceCap = Math.ceil(cap / slices);

  const sliceResults = await Promise.all(
    Array.from({ length: slices }, async (_, i) => {
      const from = new Date(startMs + i * sliceMs);
      const to = new Date(i === slices - 1 ? endMs : startMs + (i + 1) * sliceMs);
      const last = i === slices - 1;
      const perAccount = await Promise.all(
        accountIds.map(async (accountId) => {
          let q: Query = db.collection(PAGE_VISITS_COLLECTION).where("accountId", "==", accountId);
          if (!allPages && filters.path) q = q.where("path", "==", filters.path);
          q = q
            .where("createdAt", ">=", from)
            .where("createdAt", last ? "<=" : "<", to)
            .orderBy("createdAt", "desc")
            .limit(sliceCap);
          if (fields) q = q.select(...fields);
          const snap = await q.get();
          if (snap.size >= sliceCap) truncated = true;
          return snap.docs.map(toRow);
        }),
      );
      const rows = perAccount.flat().sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      if (rows.length > sliceCap) {
        truncated = true;
        rows.length = sliceCap;
      }
      return rows;
    }),
  );

  const visits = sliceResults
    .flat()
    .filter((v) => matches(v, filters, allPages))
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return { visits, truncated };
}

/**
 * Boilerplate comum das rotas `/api/analytics/*`: sessão, filtros e erro de
 * índice ausente do Firestore (mensagem traz o link de criação).
 */
export async function withAnalytics(
  req: Request,
  handler: (ctx: { db: Firestore; userId: string; filters: AnalyticsFilters; params: URLSearchParams }) => Promise<Response>,
): Promise<Response> {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: (await getT("common"))("states.unauthorized") }, { status: 401 });
  }
  const params = new URL(req.url).searchParams;
  try {
    return await handler({ db: getAdminDb(), userId: session.uid, filters: parseFilters(params), params });
  } catch (err) {
    console.error("[analytics] query failed", err);
    return NextResponse.json({ error: (await getT("common"))("states.error") }, { status: 500 });
  }
}
