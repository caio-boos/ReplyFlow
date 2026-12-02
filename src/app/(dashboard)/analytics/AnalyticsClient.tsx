"use client";

import { useCallback, useMemo, useState } from "react";
import { useT } from "@/lib/i18n/client";
import type { PageRow } from "@/lib/analytics/aggregate";
import { useStoreContext } from "../store-context";
import FiltersBar from "./FiltersBar";
import InstallModal from "./InstallModal";
import JourneyTab, { type JourneyResponse } from "./JourneyTab";
import PageDetailView, { type PageDetailResponse } from "./PageDetailView";
import PagesTab, { type PagesResponse } from "./PagesTab";
import SessionsTab, { type VisitsResponse } from "./SessionsTab";
import { toQuery, useFetch, type Filters } from "./ui";

type Tab = "pages" | "journey" | "sessions";

interface Selected {
  shop: string;
  path: string;
  accountId: string | null;
}

type LocalFilters = Omit<Filters, "accountId">;

export default function AnalyticsClient() {
  const t = useT("analytics");
  const { selectedAccountId } = useStoreContext();
  const [tab, setTab] = useState<Tab>("pages");
  const [installOpen, setInstallOpen] = useState(false);
  const [selectedPage, setSelectedPage] = useState<Selected | null>(null);
  const [visitsPage, setVisitsPage] = useState(1);
  const [local, setLocal] = useState<LocalFilters>({
    period: "7d",
    from: "",
    to: "",
    pageType: "",
    device: "",
    inAppBrowser: "",
    utmCampaign: "",
    utmContent: "",
    path: "",
    shop: "",
  });

  // A loja vem do seletor global (barra lateral), compartilhado com o filtro.
  const filters: Filters = useMemo(() => ({ ...local, accountId: selectedAccountId }), [local, selectedAccountId]);

  // Página aberta de outra loja deixa de valer quando a loja muda.
  const selected =
    selectedPage && (selectedAccountId === "all" || selectedPage.accountId === selectedAccountId)
      ? selectedPage
      : null;

  const update = useCallback((patch: Partial<Filters>) => {
    const { accountId: _ignored, ...rest } = patch;
    void _ignored;
    setLocal((f) => ({ ...f, ...rest }));
    setVisitsPage(1);
  }, []);

  // Datas relativas ("últimos 7 dias") são calculadas só quando os filtros mudam.
  const query = useMemo(() => toQuery(filters), [filters]);
  const detailQuery = useMemo(
    () =>
      selected
        ? toQuery({
            ...filters,
            accountId: selected.accountId ?? filters.accountId,
            shop: selected.shop,
            path: selected.path,
            pageType: "",
          })
        : null,
    [filters, selected],
  );

  const pages = useFetch<PagesResponse>(tab === "pages" && !selected ? `/api/analytics/pages?${query}` : null);
  const detail = useFetch<PageDetailResponse>(
    tab === "pages" && detailQuery ? `/api/analytics/page-detail?${detailQuery}` : null,
  );
  const journey = useFetch<JourneyResponse>(tab === "journey" ? `/api/analytics/journey?${query}` : null);
  const visits = useFetch<VisitsResponse>(
    tab === "sessions" ? `/api/analytics/visits?${query}&page=${visitsPage}&pageSize=25` : null,
  );

  function openPage(p: PageRow) {
    setSelectedPage({ shop: p.shop, path: p.path, accountId: p.accountId });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function sessionsForSelected() {
    if (!selected) return;
    update({ path: selected.path, shop: selected.shop });
    setTab("sessions");
  }

  function changeTab(next: Tab) {
    setTab(next);
    // O filtro de página específica só existe na aba de sessões.
    if (next !== "sessions" && local.path) update({ path: "", shop: "" });
  }

  const tabs: Tab[] = ["pages", "journey", "sessions"];

  return (
    <div className="p-4 md:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-gray-100">{t("title")}</h1>
          <p className="text-gray-500 text-sm mt-0.5">{t("subtitle")}</p>
        </div>
        <button
          onClick={() => setInstallOpen(true)}
          className="self-start flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500/30 shadow-sm shadow-indigo-600/20 transition-all"
        >
          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.25 6.75L22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3l-4.5 16.5" />
          </svg>
          {t("install.button")}
        </button>
      </div>

      <FiltersBar filters={filters} onChange={update} />

      <div className="flex items-center gap-1 border-b border-white/6 overflow-x-auto">
        {tabs.map((k) => (
          <button
            key={k}
            onClick={() => changeTab(k)}
            className={`px-4 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 -mb-px transition-colors ${
              tab === k ? "border-indigo-500 text-gray-100" : "border-transparent text-gray-500 hover:text-gray-300"
            }`}
          >
            {t(`tabs.${k}`)}
          </button>
        ))}
      </div>

      {tab === "pages" &&
        (selected ? (
          <PageDetailView
            data={detail.data}
            loading={detail.loading}
            error={detail.error}
            onRetry={detail.reload}
            onBack={() => setSelectedPage(null)}
            onSessions={sessionsForSelected}
          />
        ) : (
          <PagesTab
            data={pages.data}
            loading={pages.loading}
            error={pages.error}
            onRetry={pages.reload}
            onOpen={openPage}
            onInstall={() => setInstallOpen(true)}
          />
        ))}

      {tab === "journey" && (
        <JourneyTab data={journey.data} loading={journey.loading} error={journey.error} onRetry={journey.reload} />
      )}

      {tab === "sessions" && (
        <SessionsTab
          data={visits.data}
          loading={visits.loading}
          error={visits.error}
          onRetry={visits.reload}
          page={visitsPage}
          onPageChange={setVisitsPage}
          pathFilter={local.path}
          onClearPath={() => update({ path: "", shop: "" })}
        />
      )}

      {installOpen && <InstallModal onClose={() => setInstallOpen(false)} />}
    </div>
  );
}
