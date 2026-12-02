"use client";

import { useEffect, useState } from "react";
import { useFormat, useLocale, useT } from "@/lib/i18n/client";
import { toCsv, type CsvCell, type CsvOptions } from "@/lib/analytics/csv";
import type { InAppBrowser, Outcome, PageType } from "@/lib/analytics/visits";

export type Period = "today" | "7d" | "30d" | "custom";

export interface Filters {
  accountId: string;
  period: Period;
  from: string;
  to: string;
  pageType: PageType | "";
  device: "" | "mobile" | "desktop";
  inAppBrowser: InAppBrowser | "";
  utmCampaign: string;
  utmContent: string;
  /** Página específica (aba de sessões). */
  path: string;
  shop: string;
}

function localDate(value: string, endOfDay: boolean): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  return endOfDay ? new Date(y, m - 1, d, 23, 59, 59, 999) : new Date(y, m - 1, d);
}

/** Converte os filtros da UI na query string das rotas `/api/analytics/*`. */
export function toQuery(f: Filters, extra: Record<string, string | number | null | undefined> = {}): string {
  const now = new Date();
  let start: Date;
  let end = now;
  if (f.period === "today") {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  } else if (f.period === "30d") {
    start = new Date(now.getTime() - 30 * 86_400_000);
  } else if (f.period === "custom") {
    start = localDate(f.from, false) ?? new Date(now.getTime() - 7 * 86_400_000);
    end = localDate(f.to, true) ?? now;
  } else {
    start = new Date(now.getTime() - 7 * 86_400_000);
  }

  const q = new URLSearchParams({ startDate: start.toISOString() });
  // Períodos relativos não enviam endDate: o servidor usa "agora" em cada busca,
  // senão visitas chegadas depois de abrir a tela ficariam fora do intervalo.
  if (f.period === "custom") q.set("endDate", end.toISOString());
  const set = (k: string, v: string | number | null | undefined) => {
    if (v !== null && v !== undefined && v !== "") q.set(k, String(v));
  };
  set("accountId", f.accountId === "all" ? "" : f.accountId);
  set("shop", f.shop);
  set("pageType", f.pageType);
  set("device", f.device);
  set("inAppBrowser", f.inAppBrowser);
  set("utmCampaign", f.utmCampaign.trim());
  set("utmContent", f.utmContent.trim());
  set("path", f.path);
  for (const [k, v] of Object.entries(extra)) set(k, v);
  return q.toString();
}

/** GET com cancelamento ao trocar de filtro. `url = null` não busca nada. */
export function useFetch<T>(url: string | null) {
  const [nonce, setNonce] = useState(0);
  const key = url ? `${nonce}:${url}` : null;
  // Resultado guardado com a chave que o gerou: "carregando" = chave diferente.
  const [result, setResult] = useState<{ key: string | null; data: T | null; error: string | null }>({
    key: null,
    data: null,
    error: null,
  });

  useEffect(() => {
    if (!url || !key) return;
    const ctrl = new AbortController();
    fetch(url, { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(body.error || `HTTP ${r.status}`);
        setResult({ key, data: body as T, error: null });
      })
      .catch((err: Error) => {
        if (err.name !== "AbortError") setResult((prev) => ({ key, data: prev.data, error: err.message }));
      });
    return () => ctrl.abort();
  }, [url, key]);

  return {
    // Mantém os dados anteriores visíveis enquanto a nova busca carrega.
    data: result.data,
    error: result.key === key ? result.error : null,
    loading: key !== null && result.key !== key,
    reload: () => setNonce((n) => n + 1),
  };
}

export function useDuration() {
  const t = useT("analytics");
  return (sec: number) => {
    const s = Math.round(sec);
    if (s < 60) return t("units.seconds", { n: s });
    return t("units.minutes", { m: Math.floor(s / 60), s: s % 60 });
  };
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-white/5 rounded-lg ${className}`} />;
}

/** Valor monetário; sem moeda conhecida mostra só o número. */
export function useMoney() {
  const f = useFormat();
  return (value: number, currency: string | null | undefined) => {
    if (!currency) return f.number(value, { maximumFractionDigits: 2 });
    try {
      return f.number(value, { style: "currency", currency, maximumFractionDigits: value >= 1000 ? 0 : 2 });
    } catch {
      return `${f.number(value, { maximumFractionDigits: 2 })} ${currency}`;
    }
  };
}

/** Separador e decimal no padrão do Excel do idioma atual. */
export function useCsvFormat(): CsvOptions {
  const locale = useLocale();
  return locale === "en" ? { sep: ",", decimal: "." } : { sep: ";", decimal: "," };
}

export function downloadCsv(filename: string, headers: string[], rows: CsvCell[][], options: CsvOptions) {
  const blob = new Blob([toCsv(headers, rows, options)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function CsvButton({ onClick, label }: { onClick: () => void; label?: string }) {
  const t = useT("analytics");
  return (
    <button
      onClick={onClick}
      className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-gray-400 hover:text-gray-100 bg-gray-800/60 hover:bg-gray-800 border border-white/8 rounded-lg transition-all"
    >
      <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
      </svg>
      {label ?? t("export.csv")}
    </button>
  );
}

export function dateStamp() {
  return new Date().toISOString().slice(0, 10);
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  className = "",
}: {
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`bg-gray-900/60 border border-white/6 rounded-2xl overflow-hidden ${className}`}>
      {(title || actions) && (
        <div className="px-5 py-4 border-b border-white/5 flex items-start justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{title}</h2>
            )}
            {subtitle && <p className="text-xs text-gray-600 mt-1">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </div>
  );
}

const KPI_ACCENTS = {
  indigo: "text-indigo-300",
  emerald: "text-emerald-300",
  violet: "text-violet-300",
  amber: "text-amber-300",
  red: "text-red-300",
  gray: "text-gray-100",
};

export function Kpi({
  label,
  value,
  sub,
  accent = "gray",
  loading,
}: {
  label: string;
  value: string;
  sub?: string;
  accent?: keyof typeof KPI_ACCENTS;
  loading?: boolean;
}) {
  return (
    <div className="bg-gray-900/60 border border-white/6 rounded-2xl p-4 flex flex-col gap-2 min-w-0">
      <span className="text-[11px] font-medium text-gray-500 uppercase tracking-wider truncate">{label}</span>
      {loading ? (
        <Skeleton className="h-7 w-20" />
      ) : (
        <p className={`text-2xl font-bold tracking-tight ${KPI_ACCENTS[accent]}`}>{value}</p>
      )}
      {sub && <p className="text-[11px] text-gray-600 leading-snug">{sub}</p>}
    </div>
  );
}

const TYPE_STYLES: Record<PageType, string> = {
  adv: "bg-violet-500/10 text-violet-300 border-violet-500/20",
  product: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  cart: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  checkout: "bg-sky-500/10 text-sky-300 border-sky-500/20",
};

export function TypeBadge({ type }: { type: PageType }) {
  const t = useT("analytics");
  return (
    <span className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded border ${TYPE_STYLES[type]}`}>
      {t(`pageTypes.${type}`)}
    </span>
  );
}

const OUTCOME_STYLES: Record<Outcome, string> = {
  reading: "bg-gray-500/10 text-gray-400 border-gray-500/20",
  abandoned: "bg-red-500/10 text-red-300 border-red-500/20",
  adv_to_product: "bg-indigo-500/10 text-indigo-300 border-indigo-500/20",
  add_to_cart: "bg-emerald-500/10 text-emerald-300 border-emerald-500/20",
  checkout: "bg-amber-500/10 text-amber-300 border-amber-500/20",
  purchase: "bg-lime-500/15 text-lime-300 border-lime-500/30",
};

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  const t = useT("analytics");
  return (
    <span className={`shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded border whitespace-nowrap ${OUTCOME_STYLES[outcome]}`}>
      {t(`outcomes.${outcome}`)}
    </span>
  );
}

/** Barra horizontal proporcional usada em funis e tabelas. */
export function Bar({ pct, color = "bg-indigo-500" }: { pct: number; color?: string }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="px-5 py-12 text-center">
      <p className="text-sm text-gray-400">{title}</p>
      {hint && <p className="text-xs text-gray-600 mt-1">{hint}</p>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  const tc = useT("common");
  return (
    <div className="px-5 py-10 text-center space-y-3">
      <p className="text-sm text-red-300">{message}</p>
      <button
        onClick={onRetry}
        className="px-3.5 py-2 text-xs font-medium text-gray-300 bg-gray-800/60 hover:bg-gray-800 border border-white/8 rounded-xl transition-all"
      >
        {tc("actions.retry")}
      </button>
    </div>
  );
}

export function TruncatedNote({ show }: { show: boolean | undefined }) {
  const t = useT("analytics");
  if (!show) return null;
  return <p className="text-[11px] text-amber-400/80">{t("truncated")}</p>;
}
