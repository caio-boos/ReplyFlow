"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import type { PageRow, Summary } from "@/lib/analytics/aggregate";
import {
  Card,
  CsvButton,
  EmptyState,
  ErrorState,
  Kpi,
  Skeleton,
  TruncatedNote,
  TypeBadge,
  dateStamp,
  downloadCsv,
  useCsvFormat,
  useDuration,
  useMoney,
} from "./ui";

export interface PagesResponse {
  summary: Summary;
  pages: PageRow[];
  truncated: boolean;
}

export function SummaryKpis({ summary, loading }: { summary: Summary | null; loading: boolean }) {
  const t = useT("analytics");
  const f = useFormat();
  const dur = useDuration();
  const money = useMoney();
  const s = summary;
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-8 gap-3">
      <Kpi label={t("kpis.visits")} value={f.number(s?.visits ?? 0)} accent="indigo" loading={loading} />
      <Kpi label={t("kpis.sessions")} value={f.number(s?.sessions ?? 0)} loading={loading} />
      <Kpi label={t("kpis.avgScroll")} value={`${s?.avgScroll ?? 0}%`} accent="violet" loading={loading} />
      <Kpi label={t("kpis.avgActive")} value={dur(s?.avgActiveSec ?? 0)} loading={loading} />
      <Kpi
        label={t("kpis.passRate")}
        value={`${s?.passRate ?? 0}%`}
        sub={t("kpis.passRateSub")}
        accent="emerald"
        loading={loading}
      />
      <Kpi label={t("kpis.abandonRate")} value={`${s?.abandonRate ?? 0}%`} accent="red" loading={loading} />
      <Kpi label={t("kpis.purchases")} value={f.number(s?.purchases ?? 0)} accent="emerald" loading={loading} />
      <Kpi label={t("kpis.revenue")} value={money(s?.revenue ?? 0, s?.currency)} accent="emerald" loading={loading} />
    </div>
  );
}

export default function PagesTab({
  data,
  loading,
  error,
  onRetry,
  onOpen,
  onInstall,
}: {
  data: PagesResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpen: (page: PageRow) => void;
  onInstall: () => void;
}) {
  const t = useT("analytics");
  const f = useFormat();
  const dur = useDuration();
  const pages = data?.pages ?? [];
  const csv = useCsvFormat();

  function exportCsv() {
    downloadCsv(
      `paginas-${dateStamp()}.csv`,
      ["shop", "page_type", "path", "title", "visits", "sessions", "avg_scroll", "avg_active_sec", "pass_rate", "checkout_rate", "abandon_rate", "purchases", "revenue", "currency", "last_visit"],
      pages.map((p) => [p.shop, p.pageType, p.path, p.title, p.visits, p.sessions, p.avgScroll, p.avgActiveSec, p.passRate, p.checkoutRate, p.abandonRate, p.purchases, p.revenue, p.currency, p.lastVisitAt]),
      csv,
    );
  }

  return (
    <div className="space-y-4">
      <SummaryKpis summary={data?.summary ?? null} loading={loading && !data} />

      <Card
        title={t("pages.title")}
        subtitle={<TruncatedNote show={data?.truncated} />}
        actions={pages.length > 0 && <CsvButton onClick={exportCsv} />}
      >
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : loading && !data ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : pages.length === 0 ? (
          <div className="text-center">
            <EmptyState title={t("pages.empty")} hint={t("pages.emptyHint")} />
            <button
              onClick={onInstall}
              className="mb-10 px-3.5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition-all"
            >
              {t("install.button")}
            </button>
          </div>
        ) : (
          <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`}>
            <table className="w-full">
              <thead>
                <tr>
                  {(["page", "visits", "scroll", "active", "conversion", "abandon"] as const).map((c, i) => (
                    <th
                      key={c}
                      className={`px-4 py-2.5 text-[11px] font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap ${i === 0 ? "text-left" : "text-right"}`}
                    >
                      {t(`pages.columns.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pages.map((p) => (
                  <tr
                    key={`${p.shop}|${p.pageType}|${p.path}`}
                    onClick={() => onOpen(p)}
                    className="border-t border-white/5 hover:bg-white/3 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 max-w-md">
                      <div className="flex items-center gap-2 min-w-0">
                        <TypeBadge type={p.pageType} />
                        <div className="min-w-0">
                          <p className="text-sm text-gray-200 truncate">{p.title || p.path}</p>
                          <p className="text-[11px] text-gray-600 font-mono truncate">
                            {p.shop}
                            {p.path}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-300 text-right tabular-nums">
                      {f.number(p.visits)}
                      <p className="text-[11px] text-gray-600">{t("pages.sessions", { count: p.sessions })}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-violet-300 text-right tabular-nums">{p.avgScroll}%</td>
                    <td className="px-4 py-3 text-sm text-gray-300 text-right tabular-nums whitespace-nowrap">
                      {dur(p.avgActiveSec)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      <span className="text-sm font-semibold text-emerald-300">{p.passRate}%</span>
                      <p className="text-[11px] text-gray-600 whitespace-nowrap">{t(`pages.passLabel.${p.pageType}`)}</p>
                    </td>
                    <td className="px-4 py-3 text-sm text-red-300 text-right tabular-nums">{p.abandonRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
