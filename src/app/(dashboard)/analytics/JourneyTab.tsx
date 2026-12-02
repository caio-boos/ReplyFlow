"use client";

import { useFormat, useT } from "@/lib/i18n/client";
import type { JourneyRow } from "@/lib/analytics/aggregate";
import { Card, CsvButton, EmptyState, ErrorState, Skeleton, TruncatedNote, dateStamp, downloadCsv, useCsvFormat, useMoney } from "./ui";

export interface JourneyResponse {
  journeys: JourneyRow[];
  truncated: boolean;
}

const STEPS = ["entered", "clicked", "reachedProduct", "addToCart", "checkout", "purchases"] as const;
const STEP_COLORS = ["bg-violet-500", "bg-indigo-500", "bg-sky-500", "bg-emerald-500", "bg-amber-500", "bg-lime-500"];

function pct(part: number, total: number) {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

function JourneyCard({ row }: { row: JourneyRow }) {
  const t = useT("analytics");
  const f = useFormat();
  const money = useMoney();
  const base = row.entered;

  return (
    <Card
      title={
        <span className="normal-case tracking-normal text-sm text-gray-100 font-medium">
          {row.advPath ? row.advTitle || row.advPath : t("journey.noAdv")}
        </span>
      }
      subtitle={
        <span className="font-mono">
          {row.shop}
          {row.advPath ?? ""}
        </span>
      }
    >
      <div className="p-5 space-y-5">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          {STEPS.map((step, i) => {
            const value = row[step];
            const prev = i === 0 ? value : row[STEPS[i - 1]];
            const ofTotal = pct(value, base);
            return (
              <div key={step} className="relative bg-gray-950/50 border border-white/5 rounded-xl p-3 space-y-2">
                <p className="text-[11px] text-gray-500 uppercase tracking-wider">{t(`journey.steps.${step}`)}</p>
                <p className="text-xl font-bold text-gray-100 tabular-nums">{f.number(value)}</p>
                <div className="h-1.5 w-full rounded-full bg-white/5 overflow-hidden">
                  <div className={`h-full rounded-full ${STEP_COLORS[i]}`} style={{ width: `${ofTotal}%` }} />
                </div>
                <p className="text-[11px] text-gray-600 tabular-nums">
                  {i === 0
                    ? t("journey.sessions", { count: value })
                    : t("journey.ofPrevious", { pct: pct(value, prev) })}
                </p>
              </div>
            );
          })}
        </div>

        {row.revenue > 0 && (
          <p className="text-xs text-gray-400">
            {t("journey.revenue", { value: money(row.revenue, row.currency), perSession: money(base > 0 ? row.revenue / base : 0, row.currency) })}
          </p>
        )}

        {row.products.length > 0 && (
          <div>
            <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-2">
              {t("journey.productsTitle")}
            </p>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr>
                    {(["product", "sessions", "addToCart", "checkout", "purchases"] as const).map((c, i) => (
                      <th key={c} className={`px-3 py-1.5 text-[11px] font-medium text-gray-600 uppercase tracking-wider ${i === 0 ? "text-left" : "text-right"}`}>
                        {t(`journey.columns.${c}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {row.products.map((p) => (
                    <tr key={p.path} className="border-t border-white/5">
                      <td className="px-3 py-2 text-xs text-gray-300 font-mono truncate max-w-xs">{p.path}</td>
                      <td className="px-3 py-2 text-xs text-gray-300 text-right tabular-nums">{f.number(p.sessions)}</td>
                      <td className="px-3 py-2 text-xs text-emerald-300 text-right tabular-nums">
                        {f.number(p.addToCart)} <span className="text-gray-600">({pct(p.addToCart, p.sessions)}%)</span>
                      </td>
                      <td className="px-3 py-2 text-xs text-amber-300 text-right tabular-nums">
                        {f.number(p.checkout)} <span className="text-gray-600">({pct(p.checkout, p.sessions)}%)</span>
                      </td>
                      <td className="px-3 py-2 text-xs text-lime-300 text-right tabular-nums">
                        {f.number(p.purchases)} <span className="text-gray-600">({pct(p.purchases, p.sessions)}%)</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

export default function JourneyTab({
  data,
  loading,
  error,
  onRetry,
}: {
  data: JourneyResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  const t = useT("analytics");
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
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  function exportCsv() {
    if (!data) return;
    downloadCsv(
      `jornada-${dateStamp()}.csv`,
      ["shop", "adv_path", "adv_title", "entered", "clicked", "reached_product", "add_to_cart", "checkout", "purchases", "revenue", "currency"],
      data.journeys.map((j) => [j.shop, j.advPath, j.advTitle, j.entered, j.clicked, j.reachedProduct, j.addToCart, j.checkout, j.purchases, j.revenue, j.currency]),
      csv,
    );
  }

  return (
    <div className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <p className="text-xs text-gray-500">{t("journey.subtitle")}</p>
          <TruncatedNote show={data.truncated} />
        </div>
        {data.journeys.length > 0 && <CsvButton onClick={exportCsv} />}
      </div>
      {data.journeys.length === 0 ? (
        <Card>
          <EmptyState title={t("journey.empty")} hint={t("pages.emptyHint")} />
        </Card>
      ) : (
        data.journeys.map((row) => <JourneyCard key={`${row.shop}|${row.advPath ?? ""}`} row={row} />)
      )}
    </div>
  );
}
