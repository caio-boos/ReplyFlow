"use client";

import { useEffect, useState } from "react";
import { useFormat, useT } from "@/lib/i18n/client";
import type { VisitRow } from "@/lib/analytics/aggregate";
import Paginator from "../Paginator";
import {
  Card,
  EmptyState,
  ErrorState,
  OutcomeBadge,
  Skeleton,
  TruncatedNote,
  TypeBadge,
  useDuration,
  useMoney,
} from "./ui";

export interface VisitsResponse {
  visits: VisitRow[];
  total: number;
  page: number;
  totalPages: number;
  truncated: boolean;
}

const ACTION_STYLES: Record<string, string> = {
  add_to_cart: "text-emerald-300",
  checkout: "text-amber-300",
  purchase: "text-lime-300",
  adv_to_product: "text-indigo-300",
  step_change: "text-sky-300",
};

function VisitDrawer({ visit, onClose }: { visit: VisitRow; onClose: () => void }) {
  const t = useT("analytics");
  const tc = useT("common");
  const f = useFormat();
  const dur = useDuration();
  const money = useMoney();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const maxBlockSec = Math.max(1, ...Object.values(visit.blockTimes));
  const utm = [
    ["utm_source", visit.utmSource],
    ["utm_medium", visit.utmMedium],
    ["utm_campaign", visit.utmCampaign],
    ["utm_content", visit.utmContent],
    ["utm_term", visit.utmTerm],
    ["click_id", visit.clickId],
  ].filter(([, v]) => v);

  const facts: [string, React.ReactNode][] = [
    [t("drawer.when"), f.dateTime(visit.createdAt)],
    [t("drawer.device"), `${t(`devices.${visit.device}`)} · ${t(`browsers.${visit.inAppBrowser}`)}${visit.screen ? ` · ${visit.screen}` : ""}`],
    [t("drawer.scroll"), `${visit.maxScroll}%`],
    [t("drawer.active"), dur(visit.activeSec)],
    [t("drawer.total"), dur(visit.totalSec)],
    [t("drawer.exitAt"), visit.lastBlock || "—"],
    [t("drawer.entryAdv"), visit.entryAdv || "—"],
    [t("drawer.referrer"), visit.referrer || "—"],
    [t("drawer.session"), <span key="s" className="font-mono">{visit.sessionId.slice(0, 12)}…</span>],
    ...(visit.orderId || visit.revenue > 0
      ? ([[t("drawer.order"), `${visit.orderId ?? "—"} · ${money(visit.revenue, visit.currency)}`]] as [string, React.ReactNode][])
      : []),
  ];

  return (
    <div className="fixed inset-0 z-70 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="visit-title">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <aside className="relative z-10 w-full max-w-lg h-full bg-gray-900 border-l border-white/10 shadow-2xl overflow-y-auto">
        <div className="sticky top-0 bg-gray-900/95 backdrop-blur border-b border-white/5 px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h3 id="visit-title" className="text-sm font-semibold text-gray-100">{t("drawer.title")}</h3>
            <div className="flex items-center gap-2 min-w-0">
              <TypeBadge type={visit.pageType} />
              <span className="text-[11px] text-gray-500 font-mono truncate">{visit.path}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <OutcomeBadge outcome={visit.outcome} />
            <button onClick={onClose} aria-label={tc("actions.close")} className="text-gray-500 hover:text-gray-200">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-6">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {facts.map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-[11px] text-gray-600 uppercase tracking-wider">{k}</dt>
                <dd className="text-xs text-gray-300 mt-0.5 break-words">{v}</dd>
              </div>
            ))}
          </dl>

          {utm.length > 0 && (
            <section>
              <h4 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-2">{t("drawer.utm")}</h4>
              <dl className="space-y-1">
                {utm.map(([k, v]) => (
                  <div key={k} className="flex gap-2 text-xs">
                    <dt className="text-gray-600 font-mono shrink-0 w-24">{k}</dt>
                    <dd className="text-gray-300 break-all">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          <section>
            <h4 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-2">{t("drawer.blocksTitle")}</h4>
            {visit.blocksSeen.length === 0 ? (
              <p className="text-xs text-gray-600">—</p>
            ) : (
              <ol className="space-y-2">
                {visit.blocksSeen.map((b) => {
                  const sec = visit.blockTimes[b] ?? 0;
                  const isExit = b === visit.lastBlock && visit.outcome === "abandoned";
                  return (
                    <li key={b} className="space-y-1">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className={`truncate ${isExit ? "text-red-300 font-medium" : "text-gray-300"}`}>
                          {b}
                          {isExit && <span className="ml-2 text-[10px] uppercase">· {t("drawer.exitHere")}</span>}
                        </span>
                        <span className="shrink-0 text-gray-500 tabular-nums">{dur(sec)}</span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-white/5 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isExit ? "bg-red-500/70" : "bg-indigo-500/70"}`}
                          style={{ width: `${(sec / maxBlockSec) * 100}%` }}
                        />
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          <section>
            <h4 className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-2">{t("drawer.actionsTitle")}</h4>
            {visit.actions.length === 0 ? (
              <p className="text-xs text-gray-600">{t("drawer.noActions")}</p>
            ) : (
              <ol className="relative border-l border-white/8 ml-1.5 space-y-3">
                {visit.actions.map((a, i) => (
                  <li key={i} className="pl-4 relative">
                    <span className="absolute -left-1.25 top-1.5 w-2 h-2 rounded-full bg-gray-600" />
                    <p className="text-xs">
                      <span className="text-gray-600 tabular-nums mr-2">{dur(a.t)}</span>
                      <span className={`font-medium ${ACTION_STYLES[a.type] ?? "text-gray-300"}`}>
                        {t.dynamic(`actionTypes.${a.type}`, undefined, a.type)}
                      </span>
                      {a.label && <span className="text-gray-400"> — {a.label}</span>}
                    </p>
                    {a.block && <p className="text-[11px] text-gray-600 truncate">{a.block}</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

export default function SessionsTab({
  data,
  loading,
  error,
  onRetry,
  page,
  onPageChange,
  pathFilter,
  onClearPath,
}: {
  data: VisitsResponse | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  page: number;
  onPageChange: (page: number) => void;
  pathFilter: string;
  onClearPath: () => void;
}) {
  const t = useT("analytics");
  const f = useFormat();
  const dur = useDuration();
  const [open, setOpen] = useState<VisitRow | null>(null);

  return (
    <div className="space-y-4">
      {pathFilter && (
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <span>{t("sessions.filteredBy")}</span>
          <span className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-mono">
            {pathFilter}
            <button onClick={onClearPath} aria-label={t("sessions.clearPath")} className="hover:text-white">
              ×
            </button>
          </span>
        </div>
      )}

      <Card title={t("sessions.title")} subtitle={<TruncatedNote show={data?.truncated} />}>
        {error ? (
          <ErrorState message={error} onRetry={onRetry} />
        ) : !data ? (
          <div className="p-4 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : data.visits.length === 0 ? (
          <EmptyState title={t("sessions.empty")} />
        ) : (
          <div className={`overflow-x-auto transition-opacity ${loading ? "opacity-60" : ""}`}>
            <table className="w-full">
              <thead>
                <tr>
                  {(["when", "page", "outcome", "scroll", "active", "lastBlock", "source"] as const).map((c, i) => (
                    <th
                      key={c}
                      className={`px-4 py-2.5 text-[11px] font-medium text-gray-600 uppercase tracking-wider whitespace-nowrap ${i === 3 || i === 4 ? "text-right" : "text-left"}`}
                    >
                      {t(`sessions.columns.${c}`)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.visits.map((v) => (
                  <tr
                    key={v.visitId}
                    onClick={() => setOpen(v)}
                    className="border-t border-white/5 hover:bg-white/3 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-2.5 text-xs text-gray-400 whitespace-nowrap">{f.dateTime(v.createdAt)}</td>
                    <td className="px-4 py-2.5 max-w-60">
                      <div className="flex items-center gap-2 min-w-0">
                        <TypeBadge type={v.pageType} />
                        <span className="text-xs text-gray-300 font-mono truncate">{v.path}</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5">
                      <OutcomeBadge outcome={v.outcome} />
                    </td>
                    <td className="px-4 py-2.5 text-xs text-violet-300 text-right tabular-nums">{v.maxScroll}%</td>
                    <td className="px-4 py-2.5 text-xs text-gray-300 text-right tabular-nums whitespace-nowrap">{dur(v.activeSec)}</td>
                    <td className="px-4 py-2.5 text-xs text-gray-400 max-w-56 truncate">{v.lastBlock || "—"}</td>
                    <td className="px-4 py-2.5 text-xs text-gray-500 max-w-48">
                      <p className="truncate">{v.utmContent || v.utmSource || "—"}</p>
                      <p className="text-[11px] text-gray-600">
                        {t(`devices.${v.device}`)} · {t(`browsers.${v.inAppBrowser}`)}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {data && <Paginator page={page} totalPages={data.totalPages} onPageChange={onPageChange} />}

      {open && <VisitDrawer visit={open} onClose={() => setOpen(null)} />}
    </div>
  );
}
