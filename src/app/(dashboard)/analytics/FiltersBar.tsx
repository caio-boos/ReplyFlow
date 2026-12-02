"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { IN_APP_BROWSERS, PAGE_TYPES } from "@/lib/analytics/visits";
import { useStoreContext } from "../store-context";
import type { Filters, Period } from "./ui";

const SELECT =
  "bg-gray-900/60 border border-white/8 rounded-xl px-3 py-2 text-xs text-gray-200 focus:outline-none focus:border-indigo-500/50 min-w-0";

/** Campo de texto que só aplica o filtro após uma pausa na digitação. */
function DebouncedInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  const [local, setLocal] = useState(value);
  const [synced, setSynced] = useState(value);
  // Valor externo mudou (ex.: filtro limpo): ajusta durante o render.
  if (value !== synced) {
    setSynced(value);
    setLocal(value);
  }
  useEffect(() => {
    if (local === value) return;
    const id = setTimeout(() => onChange(local), 450);
    return () => clearTimeout(id);
  }, [local, value, onChange]);
  return (
    <input
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      placeholder={placeholder}
      className={`${SELECT} w-full sm:w-40 placeholder:text-gray-600`}
    />
  );
}

export default function FiltersBar({
  filters,
  onChange,
}: {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
}) {
  const t = useT("analytics");
  const { accounts, setSelectedAccountId } = useStoreContext();
  const periods: Period[] = ["today", "7d", "30d", "custom"];

  return (
    <div className="bg-gray-900/40 border border-white/6 rounded-2xl p-3 flex flex-wrap items-center gap-2">
      <select
        aria-label={t("filters.store")}
        value={filters.accountId}
        onChange={(e) => {
          setSelectedAccountId(e.target.value);
          onChange({ accountId: e.target.value, shop: "", path: "" });
        }}
        className={SELECT}
      >
        <option value="all">{t("filters.allStores")}</option>
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.label}
          </option>
        ))}
      </select>

      <div className="flex items-center gap-1 bg-gray-900/60 border border-white/6 rounded-xl p-1">
        {periods.map((p) => (
          <button
            key={p}
            onClick={() => onChange({ period: p })}
            className={`px-3 py-1 rounded-lg text-xs font-medium transition-all ${
              filters.period === p ? "bg-indigo-600 text-white shadow-sm" : "text-gray-500 hover:text-gray-200"
            }`}
          >
            {t(`filters.periods.${p}`)}
          </button>
        ))}
      </div>

      {filters.period === "custom" && (
        <div className="flex items-center gap-1.5">
          <input
            type="date"
            aria-label={t("filters.from")}
            value={filters.from}
            max={filters.to || undefined}
            onChange={(e) => onChange({ from: e.target.value })}
            className={`${SELECT} scheme-dark`}
          />
          <span className="text-gray-600 text-xs">→</span>
          <input
            type="date"
            aria-label={t("filters.to")}
            value={filters.to}
            min={filters.from || undefined}
            onChange={(e) => onChange({ to: e.target.value })}
            className={`${SELECT} scheme-dark`}
          />
        </div>
      )}

      <select
        aria-label={t("filters.pageType")}
        value={filters.pageType}
        onChange={(e) => onChange({ pageType: e.target.value as Filters["pageType"] })}
        className={SELECT}
      >
        <option value="">{t("filters.allTypes")}</option>
        {PAGE_TYPES.map((p) => (
          <option key={p} value={p}>
            {t(`pageTypeNames.${p}`)}
          </option>
        ))}
      </select>

      <select
        aria-label={t("filters.device")}
        value={filters.device}
        onChange={(e) => onChange({ device: e.target.value as Filters["device"] })}
        className={SELECT}
      >
        <option value="">{t("filters.allDevices")}</option>
        <option value="mobile">{t("devices.mobile")}</option>
        <option value="desktop">{t("devices.desktop")}</option>
      </select>

      <select
        aria-label={t("filters.webview")}
        value={filters.inAppBrowser}
        onChange={(e) => onChange({ inAppBrowser: e.target.value as Filters["inAppBrowser"] })}
        className={SELECT}
      >
        <option value="">{t("filters.allWebviews")}</option>
        {IN_APP_BROWSERS.map((b) => (
          <option key={b} value={b}>
            {t(`browsers.${b}`)}
          </option>
        ))}
      </select>

      <DebouncedInput
        value={filters.utmCampaign}
        onChange={(v) => onChange({ utmCampaign: v })}
        placeholder={t("filters.utmCampaign")}
      />
      <DebouncedInput
        value={filters.utmContent}
        onChange={(v) => onChange({ utmContent: v })}
        placeholder={t("filters.utmContent")}
      />
    </div>
  );
}
