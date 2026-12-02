"use client";

import { useMemo, useState } from "react";
import {
  Area,
  Bar as RBar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useFormat, useT } from "@/lib/i18n/client";
import type { Funnel } from "@/lib/analytics/aggregate";
import type {
  AdvRow,
  FunnelStep,
  Insight,
  ProductRow,
  RankMetric,
  Report,
  SegmentRow,
} from "@/lib/analytics/insights";
import { MIN_SESSIONS_ADV } from "@/lib/analytics/insights";
import {
  Card,
  CsvButton,
  EmptyState,
  ErrorState,
  Kpi,
  Skeleton,
  TruncatedNote,
  dateStamp,
  downloadCsv,
  useCsvFormat,
  useDuration,
  useMoney,
} from "./ui";

export interface ReportResponse extends Report {
  truncated: boolean;
}

const TOOLTIP_STYLE = {
  contentStyle: {
    background: "#0f172a",
    border: "1px solid rgba(255,255,255,0.08)",
    borderRadius: 10,
    fontSize: 12,
    padding: "8px 12px",
  },
  labelStyle: { color: "#9ca3af", marginBottom: 4 },
};

const STEP_COLORS: Record<FunnelStep, string> = {
  sessions: "#8b5cf6",
  clicked: "#6366f1",
  reachedProduct: "#0ea5e9",
  addToCart: "#10b981",
  checkout: "#f59e0b",
  purchases: "#84cc16",
};

const STEPS: FunnelStep[] = ["sessions", "clicked", "reachedProduct", "addToCart", "checkout", "purchases"];

function shortDate(iso: string) {
  const [, m, d] = iso.split("-");
  return `${d}/${m}`;
}

// ─── Destaques ───────────────────────────────────────────────────────────────

const strong = (chunks: React.ReactNode) => <span className="text-gray-100 font-semibold">{chunks}</span>;

function InsightLine({ insight }: { insight: Insight }) {
  const t = useT("analytics");
  const money = useMoney();
  const metric = (m: RankMetric) => t(`report.metrics.${m}`);
  const ratio = (v: number, a: number) => (a > 0 ? Math.round((v / a) * 10) / 10 : 0);

  let icon = "💡";
  let tone = "border-white/6";
  let body: React.ReactNode;
  switch (insight.type) {
    case "bestAdv":
      icon = "🏆";
      tone = "border-emerald-500/25 bg-emerald-500/5";
      body = (
        <>
          {t.rich("report.insights.bestAdv", { strong }, {
            title: insight.title || insight.path,
            metric: metric(insight.metric),
            value: insight.value,
            avg: insight.avg,
            ratio: ratio(insight.value, insight.avg),
            sessions: insight.sessions,
          })}
          {insight.lowSample && <span className="text-amber-300/80"> {t("report.insights.lowSample", { min: MIN_SESSIONS_ADV })}</span>}
        </>
      );
      break;
    case "worstAdv":
      icon = "⚠️";
      tone = "border-red-500/25 bg-red-500/5";
      body = t.rich("report.insights.worstAdv", { strong }, {
        title: insight.title || insight.path,
        metric: metric(insight.metric),
        value: insight.value,
        avg: insight.avg,
        sessions: insight.sessions,
      });
      break;
    case "topRevenueAdv":
      icon = "💰";
      tone = "border-lime-500/25 bg-lime-500/5";
      body = t.rich("report.insights.topRevenueAdv", { strong }, {
        title: insight.title || insight.path,
        revenue: money(insight.revenue, insight.currency),
        count: insight.purchases,
      });
      break;
    case "bestCreative":
      icon = "🎯";
      body = t.rich("report.insights.bestCreative", { strong }, {
        label: insight.label,
        metric: metric(insight.metric),
        value: insight.value,
        avg: insight.avg,
        sessions: insight.sessions,
      });
      break;
    case "bestSource":
      icon = "📲";
      body = t.rich("report.insights.bestSource", { strong }, {
        source: t.dynamic(`browsers.${insight.key}`, undefined, insight.key),
        metric: metric(insight.metric),
        value: insight.value,
        avg: insight.avg,
      });
      break;
    case "device":
      icon = "📱";
      body = t.rich("report.insights.device", { strong }, {
        metric: metric(insight.metric),
        mobile: insight.mobile,
        desktop: insight.desktop,
        mobileSessions: insight.mobileSessions,
        desktopSessions: insight.desktopSessions,
      });
      break;
    case "weakestStep":
      icon = "🚧";
      tone = "border-amber-500/25 bg-amber-500/5";
      body = t.rich("report.insights.weakestStep", { strong }, {
        from: t(`report.steps.${insight.from}`),
        to: t(`report.steps.${insight.to}`),
        rate: insight.rate,
      });
      break;
    case "topExit":
      icon = "🚪";
      body = t.rich("report.insights.topExit", { strong }, {
        title: insight.title || insight.path,
        block: insight.block,
        pct: insight.pct,
      });
      break;
    case "noPurchases":
      icon = "🛒";
      tone = "border-indigo-500/25 bg-indigo-500/5";
      body = t("report.insights.noPurchases");
      break;
  }

  return (
    <li className={`flex gap-3 rounded-xl border px-4 py-3 ${tone}`}>
      <span className="text-base leading-5 shrink-0" aria-hidden>
        {icon}
      </span>
      <p className="text-sm text-gray-400 leading-relaxed">{body}</p>
    </li>
  );
}

// ─── Funil geral ─────────────────────────────────────────────────────────────

function FunnelBars({ funnel }: { funnel: Funnel }) {
  const t = useT("analytics");
  const f = useFormat();
  const base = funnel.sessions || 1;
  return (
    <div className="p-5 space-y-3.5">
      {STEPS.map((step, i) => {
        const value = funnel[step] as number;
        const prev = i === 0 ? value : (funnel[STEPS[i - 1]] as number);
        const width = (value / base) * 100;
        return (
          <div key={step} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <span className="text-gray-400 truncate">{t(`report.steps.${step}`)}</span>
              <span className="tabular-nums whitespace-nowrap">
                <span className="text-gray-100 font-semibold">{f.number(value)}</span>
                {i > 0 && (
                  <span className="text-gray-500 ml-2">
                    {prev > 0 ? `${Math.round((value / prev) * 1000) / 10}%` : "—"}
                  </span>
                )}
              </span>
            </div>
            <div className="h-2.5 rounded-full bg-white/4 overflow-hidden">
              <div
                className="h-full rounded-full"
                style={{ width: `${Math.max(width, value > 0 ? 1.5 : 0)}%`, background: STEP_COLORS[step] }}
              />
            </div>
          </div>
        );
      })}
      <p className="text-[11px] text-gray-600 pt-1">{t("report.funnelNote")}</p>
    </div>
  );
}

// ─── Tabelas ─────────────────────────────────────────────────────────────────

type SortDir = "asc" | "desc";

function useSort<T>(rows: T[], initial: keyof T, initialDir: SortDir = "desc") {
  const [key, setKey] = useState<keyof T>(initial);
  const [dir, setDir] = useState<SortDir>(initialDir);
  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const va = a[key];
      const vb = b[key];
      const cmp = typeof va === "number" && typeof vb === "number" ? va - vb : String(va ?? "").localeCompare(String(vb ?? ""));
      return dir === "asc" ? cmp : -cmp;
    });
    return copy;
  }, [rows, key, dir]);
  const toggle = (k: keyof T) => {
    if (k === key) setDir((d) => (d === "asc" ? "desc" : "asc"));
    else {
      setKey(k);
      setDir(k === "rank" ? "asc" : "desc");
    }
  };
  return { sorted, key, dir, toggle };
}

function Th<T>({
  label,
  k,
  sort,
  left,
}: {
  label: string;
  k: keyof T;
  sort: { key: keyof T; dir: SortDir; toggle: (k: keyof T) => void };
  left?: boolean;
}) {
  const active = sort.key === k;
  return (
    <th className={`px-3 py-2.5 text-[11px] font-medium uppercase tracking-wider whitespace-nowrap ${left ? "text-left" : "text-right"}`}>
      <button
        onClick={() => sort.toggle(k)}
        className={`inline-flex items-center gap-1 hover:text-gray-300 ${active ? "text-gray-300" : "text-gray-600"}`}
      >
        {label}
        {active && <span aria-hidden>{sort.dir === "asc" ? "↑" : "↓"}</span>}
      </button>
    </th>
  );
}

function AdvTable({ rows, metric }: { rows: AdvRow[]; metric: RankMetric }) {
  const t = useT("analytics");
  const f = useFormat();
  const money = useMoney();
  const dur = useDuration();
  const csv = useCsvFormat();
  const sort = useSort(rows, "rank", "asc");

  function exportCsv() {
    downloadCsv(
      `advertoriais-${dateStamp()}.csv`,
      ["rank", "shop", "path", "title", "visits", "sessions", "avg_scroll", "avg_active_sec", "abandon_rate", "click_rate", "add_to_cart_rate", "checkout_rate", "purchases", "purchase_rate", "revenue", "currency", "revenue_per_session", "avg_order_value", "top_exit_block", "low_sample"],
      rows.map((r) => [r.rank, r.shop, r.path, r.title, r.visits, r.sessions, r.avgScroll, r.avgActiveSec, r.abandonRate, r.clickRate, r.addToCartRate, r.checkoutRate, r.purchases, r.purchaseRate, r.revenue, r.currency, r.revenuePerSession, r.avgOrderValue, r.topExitBlock, r.lowSample]),
      csv,
    );
  }

  return (
    <Card
      title={t("report.advTitle")}
      subtitle={t("report.advSub", { metric: t(`report.metrics.${metric}`), min: MIN_SESSIONS_ADV })}
      actions={rows.length > 0 && <CsvButton onClick={exportCsv} />}
    >
      {rows.length === 0 ? (
        <EmptyState title={t("report.noAdvs")} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <Th label="#" k="rank" sort={sort} left />
                <Th label={t("report.columns.adv")} k="title" sort={sort} left />
                <Th label={t("report.columns.sessions")} k="sessions" sort={sort} />
                <Th label={t("report.columns.scroll")} k="avgScroll" sort={sort} />
                <Th label={t("report.columns.active")} k="avgActiveSec" sort={sort} />
                <Th label={t("report.columns.ctr")} k="clickRate" sort={sort} />
                <Th label={t("report.columns.atc")} k="addToCartRate" sort={sort} />
                <Th label={t("report.columns.checkout")} k="checkoutRate" sort={sort} />
                <Th label={t("report.columns.purchases")} k="purchases" sort={sort} />
                <Th label={t("report.columns.conv")} k="purchaseRate" sort={sort} />
                <Th label={t("report.columns.revenue")} k="revenue" sort={sort} />
                <Th label={t("report.columns.rps")} k="revenuePerSession" sort={sort} />
              </tr>
            </thead>
            <tbody>
              {sort.sorted.map((r) => (
                <tr key={`${r.shop}|${r.path}`} className={`border-t border-white/5 ${r.rank === 1 && !r.lowSample ? "bg-emerald-500/4" : ""}`}>
                  <td className="px-3 py-2.5 text-xs text-gray-500 tabular-nums">{r.rank}</td>
                  <td className="px-3 py-2.5 max-w-72">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-sm text-gray-200 truncate">{r.title || r.path}</p>
                      {r.rank === 1 && !r.lowSample && (
                        <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded border bg-emerald-500/10 text-emerald-300 border-emerald-500/25">
                          {t("report.best")}
                        </span>
                      )}
                      {r.lowSample && (
                        <span className="shrink-0 text-[10px] px-1.5 py-0.5 rounded border bg-amber-500/5 text-amber-400/80 border-amber-500/20">
                          {t("report.lowSample")}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-gray-600 font-mono truncate">{r.path}</p>
                    {r.topExitBlock && (
                      <p className="text-[11px] text-red-300/70 truncate">
                        {t("report.exitAt")} {r.topExitBlock}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-sm text-gray-300 text-right tabular-nums">{f.number(r.sessions)}</td>
                  <td className="px-3 py-2.5 text-sm text-violet-300 text-right tabular-nums">{r.avgScroll}%</td>
                  <td className="px-3 py-2.5 text-sm text-gray-300 text-right tabular-nums whitespace-nowrap">{dur(r.avgActiveSec)}</td>
                  <td className="px-3 py-2.5 text-sm text-indigo-300 text-right tabular-nums">{r.clickRate}%</td>
                  <td className="px-3 py-2.5 text-sm text-emerald-300 text-right tabular-nums">{r.addToCartRate}%</td>
                  <td className="px-3 py-2.5 text-sm text-amber-300 text-right tabular-nums">{r.checkoutRate}%</td>
                  <td className="px-3 py-2.5 text-sm text-gray-200 text-right tabular-nums">{f.number(r.purchases)}</td>
                  <td className="px-3 py-2.5 text-sm font-semibold text-lime-300 text-right tabular-nums">{r.purchaseRate}%</td>
                  <td className="px-3 py-2.5 text-sm text-gray-200 text-right tabular-nums whitespace-nowrap">{money(r.revenue, r.currency)}</td>
                  <td className="px-3 py-2.5 text-sm text-gray-400 text-right tabular-nums whitespace-nowrap">{money(r.revenuePerSession, r.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function AdvChart({ rows, metric }: { rows: AdvRow[]; metric: RankMetric }) {
  const t = useT("analytics");
  const data = rows
    .filter((r) => r.sessions > 0)
    .slice(0, 10)
    .map((r) => ({
      name: (r.title || r.path).slice(0, 28),
      clickRate: r.clickRate,
      addToCartRate: r.addToCartRate,
      checkoutRate: r.checkoutRate,
      purchaseRate: r.purchaseRate,
    }));
  if (data.length === 0) return null;
  return (
    <Card title={t("report.advChartTitle")} subtitle={t("report.advChartSub", { metric: t(`report.metrics.${metric}`) })}>
      <div className="p-4">
        <ResponsiveContainer width="100%" height={Math.max(220, data.length * 46)}>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" horizontal={false} />
            <XAxis type="number" tick={{ fill: "#6b7280", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `${v}%`} />
            <YAxis type="category" dataKey="name" width={170} tick={{ fill: "#9ca3af", fontSize: 11 }} axisLine={false} tickLine={false} />
            <Tooltip {...TOOLTIP_STYLE} cursor={{ fill: "rgba(255,255,255,0.03)" }} formatter={(v) => `${v}%`} />
            <Legend wrapperStyle={{ fontSize: 11, color: "#9ca3af" }} />
            <RBar dataKey="clickRate" name={t("report.metrics.clickRate")} fill={STEP_COLORS.clicked} radius={[0, 4, 4, 0]} />
            <RBar dataKey="addToCartRate" name={t("report.metrics.addToCartRate")} fill={STEP_COLORS.addToCart} radius={[0, 4, 4, 0]} />
            <RBar dataKey="checkoutRate" name={t("report.metrics.checkoutRate")} fill={STEP_COLORS.checkout} radius={[0, 4, 4, 0]} />
            <RBar dataKey="purchaseRate" name={t("report.metrics.purchaseRate")} fill={STEP_COLORS.purchases} radius={[0, 4, 4, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function FunnelTable<T extends Funnel>({
  title,
  subtitle,
  rows,
  label,
  sub,
  filename,
  extraCsv,
  extraCols,
}: {
  title: string;
  subtitle?: string;
  rows: T[];
  label: (r: T) => string;
  sub?: (r: T) => string | null;
  filename: string;
  extraCsv?: { headers: string[]; values: (r: T) => (string | number | null)[] };
  extraCols?: { header: string; cell: (r: T) => React.ReactNode }[];
}) {
  const t = useT("analytics");
  const f = useFormat();
  const money = useMoney();
  const csv = useCsvFormat();

  function exportCsv() {
    downloadCsv(
      `${filename}-${dateStamp()}.csv`,
      ["name", ...(extraCsv?.headers ?? []), "sessions", "click_rate", "add_to_cart", "add_to_cart_rate", "checkout", "checkout_rate", "purchases", "purchase_rate", "revenue", "currency", "revenue_per_session"],
      rows.map((r) => [label(r), ...(extraCsv?.values(r) ?? []), r.sessions, r.clickRate, r.addToCart, r.addToCartRate, r.checkout, r.checkoutRate, r.purchases, r.purchaseRate, r.revenue, r.currency, r.revenuePerSession]),
      csv,
    );
  }

  return (
    <Card title={title} subtitle={subtitle} actions={rows.length > 0 && <CsvButton onClick={exportCsv} />}>
      {rows.length === 0 ? (
        <EmptyState title={t("detail.noData")} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr>
                <th className="px-3 py-2.5 text-[11px] font-medium text-gray-600 uppercase tracking-wider text-left">{t("report.columns.name")}</th>
                {extraCols?.map((c) => (
                  <th key={c.header} className="px-3 py-2.5 text-[11px] font-medium text-gray-600 uppercase tracking-wider text-right whitespace-nowrap">{c.header}</th>
                ))}
                {(["sessions", "atc", "checkout", "purchases", "conv", "revenue"] as const).map((c) => (
                  <th key={c} className="px-3 py-2.5 text-[11px] font-medium text-gray-600 uppercase tracking-wider text-right whitespace-nowrap">
                    {t(`report.columns.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${label(r)}-${i}`} className="border-t border-white/5">
                  <td className="px-3 py-2.5 max-w-72">
                    <p className="text-sm text-gray-200 truncate">{label(r)}</p>
                    {sub?.(r) && <p className="text-[11px] text-gray-600 truncate font-mono">{sub(r)}</p>}
                  </td>
                  {extraCols?.map((c) => (
                    <td key={c.header} className="px-3 py-2.5 text-sm text-gray-300 text-right tabular-nums whitespace-nowrap">{c.cell(r)}</td>
                  ))}
                  <td className="px-3 py-2.5 text-sm text-gray-300 text-right tabular-nums">{f.number(r.sessions)}</td>
                  <td className="px-3 py-2.5 text-sm text-emerald-300 text-right tabular-nums">{r.addToCartRate}%</td>
                  <td className="px-3 py-2.5 text-sm text-amber-300 text-right tabular-nums">{r.checkoutRate}%</td>
                  <td className="px-3 py-2.5 text-sm text-gray-200 text-right tabular-nums">{f.number(r.purchases)}</td>
                  <td className="px-3 py-2.5 text-sm font-semibold text-lime-300 text-right tabular-nums">{r.purchaseRate}%</td>
                  <td className="px-3 py-2.5 text-sm text-gray-200 text-right tabular-nums whitespace-nowrap">{money(r.revenue, r.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

// ─── Aba ─────────────────────────────────────────────────────────────────────

export default function ReportTab({
  data,
  loading,
  error,
  onRetry,
  exportUrl,
}: {
  data: ReportResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  exportUrl: string;
}) {
  const t = useT("analytics");
  const f = useFormat();
  const money = useMoney();
  const dur = useDuration();
  const csv = useCsvFormat();

  if (error) {
    return (
      <Card>
        <ErrorState message={error} onRetry={onRetry} />
      </Card>
    );
  }
  if (!data) {
    return (
      <div className="space-y-4">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const o = data.overview;
  const hasDaily = data.daily.some((d) => d.sessions > 0);
  const hasRevenue = data.daily.some((d) => d.revenue > 0);
  const dailyRows = data.daily.map((d) => ({ ...d, label: shortDate(d.date) }));

  function exportDaily() {
    downloadCsv(
      `diario-${dateStamp()}.csv`,
      ["date", "sessions", "clicked", "add_to_cart", "checkout", "purchases", "revenue"],
      data!.daily.map((d) => [d.date, d.sessions, d.clicked, d.addToCart, d.checkout, d.purchases, d.revenue]),
      csv,
    );
  }

  const exportHref = `${exportUrl}&sep=${encodeURIComponent(csv.sep ?? ",")}&decimal=${encodeURIComponent(csv.decimal ?? ".")}`;

  return (
    <div className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TruncatedNote show={data.truncated} />
        <a
          href={exportHref}
          className="ml-auto flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-300 hover:text-white bg-gray-800/60 hover:bg-gray-800 border border-white/8 rounded-xl transition-all"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
          </svg>
          {t("export.raw")}
        </a>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Kpi label={t("report.kpis.sessions")} value={f.number(o.sessions)} sub={t("report.kpis.visitsSub", { count: o.visits })} accent="indigo" />
        <Kpi label={t("report.kpis.addToCart")} value={`${o.addToCartRate}%`} sub={t("report.kpis.countSub", { count: o.addToCart })} accent="emerald" />
        <Kpi label={t("report.kpis.checkout")} value={`${o.checkoutRate}%`} sub={t("report.kpis.countSub", { count: o.checkout })} accent="amber" />
        <Kpi label={t("report.kpis.purchaseRate")} value={`${o.purchaseRate}%`} sub={t("report.kpis.purchasesSub", { count: o.purchases })} accent="emerald" />
        <Kpi label={t("report.kpis.revenue")} value={money(o.revenue, o.currency)} accent="emerald" />
        <Kpi label={t("report.kpis.aov")} value={money(o.avgOrderValue, o.currency)} />
        <Kpi label={t("report.kpis.rps")} value={money(o.revenuePerSession, o.currency)} />
        <Kpi label={t("report.kpis.reading")} value={`${o.avgScroll}%`} sub={t("report.kpis.readingSub", { time: dur(o.avgActiveSec) })} accent="violet" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <Card title={t("report.insightsTitle")} subtitle={t("report.insightsSub")} className="lg:col-span-3">
          {data.insights.length === 0 ? (
            <EmptyState title={t("report.noInsights")} />
          ) : (
            <ul className="p-4 space-y-2">
              {data.insights.map((ins, i) => (
                <InsightLine key={i} insight={ins} />
              ))}
            </ul>
          )}
        </Card>
        <Card title={t("report.funnelTitle")} subtitle={t("report.funnelSub")} className="lg:col-span-2">
          <FunnelBars funnel={o} />
        </Card>
      </div>

      <Card title={t("report.dailyTitle")} subtitle={t("report.dailySub")} actions={hasDaily && <CsvButton onClick={exportDaily} />}>
        <div className="p-4">
          {!hasDaily ? (
            <EmptyState title={t("detail.noData")} />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <ComposedChart data={dailyRows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="rf-sessions" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={STEP_COLORS.sessions} stopOpacity={0.3} />
                    <stop offset="90%" stopColor={STEP_COLORS.sessions} stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#6b7280", fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis allowDecimals={false} tick={{ fill: "#6b7280", fontSize: 10 }} axisLine={false} tickLine={false} />
                <Tooltip {...TOOLTIP_STYLE} />
                <Legend wrapperStyle={{ fontSize: 11, color: "#9ca3af" }} />
                <Area type="monotone" dataKey="sessions" name={t("report.steps.sessions")} stroke={STEP_COLORS.sessions} fill="url(#rf-sessions)" strokeWidth={2} />
                <Line type="monotone" dataKey="clicked" name={t("report.steps.clicked")} stroke={STEP_COLORS.clicked} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="addToCart" name={t("report.steps.addToCart")} stroke={STEP_COLORS.addToCart} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="checkout" name={t("report.steps.checkout")} stroke={STEP_COLORS.checkout} strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="purchases" name={t("report.steps.purchases")} stroke={STEP_COLORS.purchases} strokeWidth={2.5} dot={{ r: 2 }} />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      {hasRevenue && (
        <Card title={t("report.revenueTitle")}>
          <div className="p-4">
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={dailyRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "#6b7280", fontSize: 10 }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis tick={{ fill: "#6b7280", fontSize: 10 }} axisLine={false} tickLine={false} width={64} tickFormatter={(v) => money(Number(v), o.currency)} />
                <Tooltip {...TOOLTIP_STYLE} cursor={{ fill: "rgba(255,255,255,0.03)" }} formatter={(v) => [money(Number(v), o.currency), t("report.kpis.revenue")]} />
                <RBar dataKey="revenue" fill={STEP_COLORS.purchases} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <AdvChart rows={data.advs} metric={data.metric} />
      <AdvTable rows={data.advs} metric={data.metric} />

      <FunnelTable<ProductRow>
        title={t("report.productsTitle")}
        subtitle={t("report.productsSub")}
        rows={data.products}
        label={(r) => r.title || r.path}
        sub={(r) => r.path}
        filename="produtos"
        extraCsv={{ headers: ["path", "visits", "avg_scroll", "avg_active_sec"], values: (r) => [r.path, r.visits, r.avgScroll, r.avgActiveSec] }}
        extraCols={[
          { header: t("report.columns.visits"), cell: (r) => f.number(r.visits) },
          { header: t("report.columns.scroll"), cell: (r) => `${r.avgScroll}%` },
        ]}
      />

      <FunnelTable<SegmentRow>
        title={t("report.creativesTitle")}
        subtitle={t("report.creativesSub")}
        rows={data.creatives}
        label={(r) => r.key || t("detail.none")}
        sub={(r) => r.campaign ?? null}
        filename="criativos"
        extraCsv={{ headers: ["utm_campaign"], values: (r) => [r.campaign ?? null] }}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <FunnelTable<SegmentRow>
          title={t("report.sourcesTitle")}
          rows={data.sources}
          label={(r) => t.dynamic(`browsers.${r.key}`, undefined, r.key)}
          filename="origens"
        />
        <FunnelTable<SegmentRow>
          title={t("report.devicesTitle")}
          rows={data.devices}
          label={(r) => t.dynamic(`devices.${r.key}`, undefined, r.key)}
          filename="dispositivos"
        />
      </div>

      <div className="bg-gray-900/40 border border-white/5 rounded-xl p-4 text-xs text-gray-500 space-y-1.5 leading-relaxed">
        <p className="font-medium text-gray-400">{t("report.explain.title")}</p>
        <p>{t("report.explain.sessions")}</p>
        <p>{t("report.explain.conversion")}</p>
        <p>{t("report.explain.best", { min: MIN_SESSIONS_ADV })}</p>
        <p>{t("report.explain.attribution")}</p>
      </div>
    </div>
  );
}
