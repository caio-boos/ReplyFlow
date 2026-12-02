"use client";

import { Bar as RBar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useFormat, useT } from "@/lib/i18n/client";
import type { PageDetail, SegmentRow, Summary } from "@/lib/analytics/aggregate";
import type { PageType } from "@/lib/analytics/visits";
import { SummaryKpis } from "./PagesTab";
import {
  Bar,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
  TruncatedNote,
  TypeBadge,
  useDuration,
} from "./ui";

export interface PageDetailResponse extends PageDetail {
  shop: string | null;
  path: string;
  title: string;
  pageType: PageType | null;
  truncated: boolean;
}

const DEPTH_COLORS = ["#818cf8", "#7c83f5", "#6d72ee", "#5e60e4", "#4f4fd8", "#4338ca"];

function DepthChart({ depth }: { depth: PageDetail["depth"] }) {
  const t = useT("analytics");
  const data = depth.map((d) => ({ name: `${d.milestone}%`, pct: d.pct, count: d.count }));
  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 18, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
        <XAxis dataKey="name" tick={{ fill: "#6b7280", fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis
          domain={[0, 100]}
          tick={{ fill: "#6b7280", fontSize: 10 }}
          axisLine={false}
          tickLine={false}
          tickFormatter={(v) => `${v}%`}
        />
        <Tooltip
          cursor={{ fill: "rgba(255,255,255,0.03)" }}
          contentStyle={{
            background: "#0f172a",
            border: "1px solid rgba(255,255,255,0.08)",
            borderRadius: 10,
            fontSize: 12,
            padding: "8px 12px",
          }}
          labelStyle={{ color: "#9ca3af", marginBottom: 4 }}
          formatter={(value, _name, item) => [
            `${value}% · ${t("detail.visitsCount", { count: (item?.payload as { count: number }).count })}`,
            t("detail.reached"),
          ]}
        />
        <RBar dataKey="pct" radius={[6, 6, 0, 0]} label={{ position: "top", fill: "#9ca3af", fontSize: 11, formatter: (v: unknown) => `${v}%` }}>
          {data.map((_, i) => (
            <Cell key={i} fill={DEPTH_COLORS[i]} />
          ))}
        </RBar>
      </BarChart>
    </ResponsiveContainer>
  );
}

function SegmentTable({ rows, label }: { rows: SegmentRow[]; label: (key: string) => string }) {
  const t = useT("analytics");
  const f = useFormat();
  if (rows.length === 0) return <EmptyState title={t("detail.noData")} />;
  return (
    <table className="w-full">
      <thead>
        <tr>
          {(["segment", "visits", "scroll", "conversion", "abandon"] as const).map((c, i) => (
            <th key={c} className={`px-4 py-2 text-[11px] font-medium text-gray-600 uppercase tracking-wider ${i === 0 ? "text-left" : "text-right"}`}>
              {t(`detail.columns.${c}`)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <SegmentLine key={r.key} name={label(r.key)} s={r} format={f.number} />
        ))}
      </tbody>
    </table>
  );
}

function SegmentLine({ name, s, format }: { name: React.ReactNode; s: Summary; format: (n: number) => string }) {
  return (
    <tr className="border-t border-white/5">
      <td className="px-4 py-2.5 text-sm text-gray-300">{name}</td>
      <td className="px-4 py-2.5 text-sm text-gray-300 text-right tabular-nums">{format(s.visits)}</td>
      <td className="px-4 py-2.5 text-sm text-violet-300 text-right tabular-nums">{s.avgScroll}%</td>
      <td className="px-4 py-2.5 text-sm text-emerald-300 text-right tabular-nums">{s.passRate}%</td>
      <td className="px-4 py-2.5 text-sm text-red-300 text-right tabular-nums">{s.abandonRate}%</td>
    </tr>
  );
}

export default function PageDetailView({
  data,
  loading,
  error,
  onRetry,
  onBack,
  onSessions,
}: {
  data: PageDetailResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onBack: () => void;
  onSessions: () => void;
}) {
  const t = useT("analytics");
  const f = useFormat();
  const dur = useDuration();

  const header = (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onBack}
          className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-400 hover:text-gray-200 bg-gray-900/60 border border-white/8 rounded-xl transition-all"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.75 19.5L8.25 12l7.5-7.5" />
          </svg>
          {t("detail.back")}
        </button>
        {data && (
          <div className="min-w-0 flex items-center gap-2">
            {data.pageType && <TypeBadge type={data.pageType} />}
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-100 truncate">{data.title || data.path}</p>
              <p className="text-[11px] text-gray-600 font-mono truncate">
                {data.shop}
                {data.path}
              </p>
            </div>
          </div>
        )}
      </div>
      <button
        onClick={onSessions}
        className="shrink-0 self-start sm:self-auto px-3 py-1.5 text-xs font-medium text-indigo-300 hover:text-indigo-200 bg-indigo-500/10 border border-indigo-500/20 rounded-xl transition-all"
      >
        {t("detail.viewSessions")}
      </button>
    </div>
  );

  if (error) {
    return (
      <div className="space-y-4">
        {header}
        <Card>
          <ErrorState message={error} onRetry={onRetry} />
        </Card>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4">
        {header}
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const topAbandon = data.abandonment.slice(0, 8);

  return (
    <div className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
      {header}
      <TruncatedNote show={data.truncated} />
      <SummaryKpis summary={data.summary} loading={false} />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title={t("detail.depthTitle")} subtitle={t("detail.depthSub")}>
          <div className="p-4">
            {data.summary.visits === 0 ? <EmptyState title={t("detail.noData")} /> : <DepthChart depth={data.depth} />}
          </div>
        </Card>

        <Card
          title={<span className="text-red-300">{t("detail.abandonTitle")}</span>}
          subtitle={t("detail.abandonSub", { count: data.summary.outcomes.abandoned })}
          className="border-red-500/20"
        >
          {topAbandon.length === 0 ? (
            <EmptyState title={t("detail.noAbandons")} />
          ) : (
            <ol className="divide-y divide-white/5">
              {topAbandon.map((a, i) => (
                <li key={a.block} className="px-5 py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm text-gray-200 truncate">
                      <span className="text-gray-600 tabular-nums mr-2">#{i + 1}</span>
                      {a.block}
                    </p>
                    <span className="shrink-0 text-sm font-semibold text-red-300 tabular-nums">{a.pct}%</span>
                  </div>
                  <Bar pct={a.pct} color="bg-red-500/70" />
                  <p className="text-[11px] text-gray-600">
                    {t("detail.abandonMeta", {
                      count: a.count,
                      scroll: a.avgScroll,
                      time: dur(a.avgBlockSec),
                    })}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>

      <Card title={t("detail.retentionTitle")} subtitle={t("detail.retentionSub")}>
        {data.retention.length === 0 ? (
          <EmptyState title={t("detail.noBlocks")} hint={t("detail.noBlocksHint")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  {(["block", "seenBy", "retention", "drop"] as const).map((c, i) => (
                    <th key={c} className={`px-4 py-2 text-[11px] font-medium text-gray-600 uppercase tracking-wider ${i === 0 ? "text-left" : "text-right"}`}>
                      {t(`detail.columns.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.retention.map((r) => (
                  <tr key={r.block} className="border-t border-white/5">
                    <td className="px-4 py-2.5 max-w-sm">
                      <p className="text-sm text-gray-300 truncate">{r.block}</p>
                      <div className="mt-1.5 max-w-xs">
                        <Bar pct={r.pct} />
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-sm text-gray-300 text-right tabular-nums">{f.number(r.count)}</td>
                    <td className="px-4 py-2.5 text-sm text-indigo-300 text-right tabular-nums">{r.pct}%</td>
                    <td className={`px-4 py-2.5 text-sm text-right tabular-nums ${r.dropPct >= 20 ? "text-red-300 font-semibold" : "text-gray-500"}`}>
                      {r.dropPct > 0 ? `−${r.dropPct}%` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={t("detail.utmTitle")} subtitle={t("detail.utmSub")}>
        {data.utm.length === 0 ? (
          <EmptyState title={t("detail.noData")} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr>
                  {(["creative", "visits", "scroll", "active", "conversion", "abandon"] as const).map((c, i) => (
                    <th key={c} className={`px-4 py-2 text-[11px] font-medium text-gray-600 uppercase tracking-wider ${i === 0 ? "text-left" : "text-right"}`}>
                      {t(`detail.columns.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.utm.map((u) => (
                  <tr key={`${u.utmCampaign}|${u.utmContent}`} className="border-t border-white/5">
                    <td className="px-4 py-2.5 max-w-sm">
                      <p className="text-sm text-gray-200 truncate">{u.utmContent || t("detail.none")}</p>
                      <p className="text-[11px] text-gray-600 truncate">{u.utmCampaign || t("detail.none")}</p>
                    </td>
                    <td className="px-4 py-2.5 text-sm text-gray-300 text-right tabular-nums">{f.number(u.visits)}</td>
                    <td className="px-4 py-2.5 text-sm text-violet-300 text-right tabular-nums">{u.avgScroll}%</td>
                    <td className="px-4 py-2.5 text-sm text-gray-300 text-right tabular-nums whitespace-nowrap">{dur(u.avgActiveSec)}</td>
                    <td className="px-4 py-2.5 text-sm text-emerald-300 text-right tabular-nums">{u.passRate}%</td>
                    <td className="px-4 py-2.5 text-sm text-red-300 text-right tabular-nums">{u.abandonRate}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title={t("detail.browsersTitle")}>
          <SegmentTable rows={data.browsers} label={(k) => t.dynamic(`browsers.${k}`, undefined, k)} />
        </Card>
        <Card title={t("detail.devicesTitle")}>
          <SegmentTable rows={data.devices} label={(k) => t.dynamic(`devices.${k}`, undefined, k)} />
        </Card>
      </div>
    </div>
  );
}
