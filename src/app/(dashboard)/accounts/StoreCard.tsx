"use client";

import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import { useConfirm } from "../ConfirmDialog";
import {
  type Account,
  PROVIDER_LABELS,
  RICH_TAGS,
  Spinner,
  installUrl,
  shopifyStatus,
} from "./shared";

const COUPON_GUIDE_STEPS = ["step1", "step2", "step3", "step4", "step5", "step6", "step7", "step8"] as const;

async function patchAccount(id: string, body: Record<string, unknown>) {
  await fetch(`/api/accounts/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export default function StoreCard({
  acc,
  onEdit,
  onChanged,
}: {
  acc: Account;
  onEdit: () => void;
  onChanged: () => Promise<void> | void;
}) {
  const t = useT("stores");
  const tc = useT("common");
  const confirm = useConfirm();
  const status = shopifyStatus(acc);
  const [busy, setBusy] = useState(false);
  const [testOpen, setTestOpen] = useState(false);

  async function run(body: Record<string, unknown>) {
    setBusy(true);
    await patchAccount(acc.id, body);
    await onChanged();
    setBusy(false);
  }

  async function handleDisconnect() {
    const ok = await confirm({
      title: t("confirm.disconnectTitle"),
      description: t("confirm.disconnectShopify"),
      confirmLabel: t("list.disconnect"),
      danger: true,
    });
    if (ok) run({ disconnectShopify: true });
  }

  async function handleDelete() {
    const ok = await confirm({
      title: t("confirm.deleteTitle"),
      description: t("confirm.deleteAccount"),
      confirmLabel: t("list.remove"),
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    await fetch(`/api/accounts/${acc.id}`, { method: "DELETE" });
    await onChanged();
  }

  const badge = !acc.active
    ? { label: t("status.paused"), cls: "bg-gray-500/10 text-gray-400 border-gray-500/20", dot: "bg-gray-500" }
    : status === "connected"
      ? { label: t("status.connected"), cls: "bg-[#96BF48]/10 text-[#96BF48] border-[#96BF48]/25", dot: "bg-[#96BF48]" }
      : status === "pending"
        ? { label: t("status.pendingAuth"), cls: "bg-amber-500/10 text-amber-400 border-amber-500/20", dot: "bg-amber-400" }
        : { label: t("status.noShopify"), cls: "bg-gray-500/10 text-gray-400 border-gray-500/20", dot: "bg-gray-500" };

  return (
    <div className={`bg-gray-900/50 border border-white/8 rounded-2xl ${acc.active ? "" : "opacity-75"}`}>
      <div className="flex items-center gap-4 px-5 py-4">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 overflow-hidden bg-indigo-500/10 border border-indigo-500/20">
          {acc.logoUrl ? (
            <img src={acc.logoUrl} alt={acc.label} className="w-full h-full object-contain" />
          ) : (
            <span className="text-indigo-300 text-lg font-bold">{acc.label[0]?.toUpperCase()}</span>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-white text-sm truncate">{acc.label}</span>
            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium ${badge.cls}`}>
              <span className={`w-1.5 h-1.5 rounded-full ${badge.dot}`} />
              {badge.label}
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1 truncate">
            {[acc.shopifyDomain, acc.email, PROVIDER_LABELS[acc.provider] ?? (acc.provider === "other" ? t("providers.other") : acc.provider)]
              .filter(Boolean)
              .join(" · ")}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {status === "pending" && (
            <a href={installUrl(acc.id)} className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#96BF48] hover:bg-[#85aa3d] text-white transition-colors">
              {t("list.authorize")}
            </a>
          )}
          {status === "none" && (
            <button onClick={onEdit} className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#96BF48]/15 hover:bg-[#96BF48]/25 text-[#96BF48] border border-[#96BF48]/25 transition-colors">
              {t("list.setupShopify")}
            </button>
          )}
          <button onClick={onEdit} className="px-3.5 py-2 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors">
            {t("list.edit")}
          </button>
          <ActionsMenu
            label={t("list.more")}
            disabled={busy}
            items={[
              status === "connected" && { label: t("list.test"), onClick: () => setTestOpen((v) => !v) },
              status === "connected" && { label: t("list.reconnect"), href: installUrl(acc.id) },
              { label: acc.active ? t("list.deactivate") : t("list.activate"), onClick: () => run({ active: !acc.active }) },
              status !== "none" && { label: t("list.disconnect"), onClick: handleDisconnect, danger: true },
              { label: t("list.remove"), onClick: handleDelete, danger: true },
            ]}
          />
        </div>
      </div>

      {status === "pending" && (
        <p className="px-5 pb-4 -mt-1 text-xs text-amber-300/80">{t("list.pendingHint")}</p>
      )}
      {status === "none" && acc.active && (
        <p className="px-5 pb-4 -mt-1 text-xs text-gray-500">{t("list.noShopifyHint")}</p>
      )}

      {testOpen && <ShopifyTest accountId={acc.id} />}

      {status === "connected" && <RemarketingSettings acc={acc} onChanged={onChanged} />}

      {busy && (
        <div className="px-5 pb-3 text-xs text-gray-500 flex items-center gap-2">
          <Spinner className="w-3 h-3" /> {tc("states.loading")}
        </div>
      )}
    </div>
  );
}

type MenuItem = { label: string; onClick?: () => void; href?: string; danger?: boolean };

function ActionsMenu({ label, items, disabled }: { label: string; items: (MenuItem | false)[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const itemCls = (danger?: boolean) =>
    `block w-full text-left px-3 py-2 text-sm transition-colors ${danger ? "text-red-400 hover:bg-red-500/10" : "text-gray-300 hover:bg-white/5"}`;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={label}
        title={label}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-50 transition-colors"
      >
        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
          <circle cx="12" cy="5" r="1.75" />
          <circle cx="12" cy="12" r="1.75" />
          <circle cx="12" cy="19" r="1.75" />
        </svg>
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1 z-30 min-w-48 py-1 bg-gray-800 border border-white/10 rounded-xl shadow-2xl overflow-hidden">
          {items.filter((i): i is MenuItem => !!i).map((item) =>
            item.href ? (
              <a key={item.label} href={item.href} className={itemCls(item.danger)}>
                {item.label}
              </a>
            ) : (
              <button
                key={item.label}
                type="button"
                onClick={() => {
                  setOpen(false);
                  item.onClick?.();
                }}
                className={itemCls(item.danger)}
              >
                {item.label}
              </button>
            ),
          )}
        </div>
      )}
    </div>
  );
}

function ShopifyTest({ accountId }: { accountId: string }) {
  const t = useT("stores");
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; data?: string; error?: string } | null>(null);

  async function search() {
    if (!query.trim()) return;
    setLoading(true);
    setResult(null);
    const res = await fetch("/api/shopify/test", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountId, query: query.trim() }),
    });
    const data = await res.json();
    setResult(res.ok ? { success: true, data: data.result } : { success: false, error: data.error });
    setLoading(false);
  }

  return (
    <div className="px-5 py-4 border-t border-white/5 bg-black/20 space-y-3">
      <p className="text-xs text-violet-400 font-medium">{t("test.title")}</p>
      <div className="flex gap-2">
        <input
          autoFocus
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && search()}
          className="flex-1 bg-gray-800/60 border border-white/6 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-violet-500/40 transition-all"
          placeholder={t("test.placeholder")}
        />
        <button
          onClick={search}
          disabled={loading || !query.trim()}
          className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded-lg text-sm font-semibold text-white transition-all"
        >
          {loading && <Spinner className="w-3.5 h-3.5" />}
          {loading ? t("test.searching") : t("test.search")}
        </button>
      </div>
      {result &&
        (result.success ? (
          <pre className="bg-gray-950 border border-white/6 rounded-lg p-3 text-xs text-emerald-300 whitespace-pre-wrap overflow-auto max-h-64">{result.data}</pre>
        ) : (
          <div className="bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2.5 text-xs text-red-400">{result.error}</div>
        ))}
    </div>
  );
}

function RemarketingSettings({ acc, onChanged }: { acc: Account; onChanged: () => Promise<void> | void }) {
  const t = useT("stores");
  const tc = useT("common");
  const [toggling, setToggling] = useState(false);
  const [days, setDays] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState<string | null>(null);
  const [coupon, setCoupon] = useState<{ code: string; percent: string } | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);

  const couponCode = acc.couponCode ?? "CART20";
  const discountPercent = acc.discountPercent ?? 20;

  async function save(body: Record<string, unknown>) {
    await patchAccount(acc.id, body);
    await onChanged();
  }

  async function toggle() {
    setToggling(true);
    await save({ remarketingEnabled: !acc.remarketingEnabled });
    setToggling(false);
  }

  async function saveDays() {
    const n = parseInt(days ?? "", 10);
    if (!n || n < 1 || n > 365) return;
    await save({ recoveryLookbackDays: n });
    setDays(null);
  }

  async function saveTestEmail() {
    await save({ testEmail: (testEmail ?? "").trim() || null });
    setTestEmail(null);
  }

  async function saveCoupon() {
    if (!coupon) return;
    const pct = parseInt(coupon.percent, 10);
    if (!coupon.code.trim() || !pct || pct < 1 || pct > 100) return;
    await save({ couponCode: coupon.code.trim().toUpperCase(), discountPercent: pct });
    setCoupon(null);
  }

  const smallInput = "bg-gray-800/60 border border-white/6 rounded-md px-2 py-1 text-xs text-gray-200 focus:outline-none focus:ring-1 focus:ring-indigo-500/50";
  const saveBtn = "text-xs px-2.5 py-1 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md transition-colors shrink-0";

  return (
    <div className="border-t border-white/5 bg-black/10 rounded-b-2xl">
      <div className="flex items-center gap-4 px-5 py-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={!!acc.remarketingEnabled}
            onClick={toggle}
            disabled={toggling}
            className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${acc.remarketingEnabled ? "bg-indigo-600" : "bg-gray-700"}`}
          >
            <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow transition ${acc.remarketingEnabled ? "translate-x-4" : "translate-x-0"}`} />
          </button>
          <span className="text-xs text-gray-400">
            {t("remarketing.cartRecovery")}
            {!acc.remarketingEnabled && <span className="ml-1 text-gray-600">{t("remarketing.disabled")}</span>}
          </span>
        </div>
        {acc.remarketingEnabled && (
          <>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">{t("remarketing.window")}</span>
              <input
                type="number"
                min="1"
                max="365"
                value={days ?? String(acc.recoveryLookbackDays ?? 7)}
                onChange={(e) => setDays(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveDays()}
                className={`${smallInput} w-14 text-center`}
              />
              <span className="text-xs text-gray-600">{t("remarketing.days")}</span>
              {days !== null && <button type="button" onClick={saveDays} className={saveBtn}>{tc("actions.save")}</button>}
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">{t("remarketing.test")}</span>
              <input
                value={testEmail ?? acc.testEmail ?? ""}
                onChange={(e) => setTestEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && saveTestEmail()}
                className={`${smallInput} w-44 px-2.5 placeholder-gray-600`}
                placeholder={t("remarketing.testEmailPlaceholder")}
              />
              {testEmail !== null && <button type="button" onClick={saveTestEmail} className={saveBtn}>{tc("actions.save")}</button>}
              {testEmail === null && !acc.testEmail && <span className="text-xs text-gray-600">{t("remarketing.everyone")}</span>}
            </div>
          </>
        )}
      </div>

      {acc.remarketingEnabled && (
        <div className="px-5 py-3 border-t border-white/5 space-y-3">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-gray-300">{t("coupon.title")}</span>
              <span className="text-xs text-gray-600">{t("coupon.subtitle")}</span>
            </div>
            <button type="button" onClick={() => setGuideOpen((v) => !v)} className="text-xs text-indigo-400 hover:text-indigo-300 transition-colors">
              {t("coupon.howTo")}
            </button>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">{t("coupon.code")}</span>
              <input
                value={coupon?.code ?? couponCode}
                onChange={(e) => setCoupon({ code: e.target.value.toUpperCase(), percent: coupon?.percent ?? String(discountPercent) })}
                onKeyDown={(e) => e.key === "Enter" && saveCoupon()}
                className={`${smallInput} w-28 px-2.5 font-mono uppercase`}
                placeholder="CART20"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">{t("coupon.discount")}</span>
              <input
                type="number"
                min="1"
                max="100"
                value={coupon?.percent ?? String(discountPercent)}
                onChange={(e) => setCoupon({ code: coupon?.code ?? couponCode, percent: e.target.value })}
                onKeyDown={(e) => e.key === "Enter" && saveCoupon()}
                className={`${smallInput} w-14 text-center`}
              />
              <span className="text-xs text-gray-600">%</span>
            </div>
            {coupon ? (
              <button type="button" onClick={saveCoupon} className={saveBtn}>{tc("actions.save")}</button>
            ) : (
              <span className="text-xs text-yellow-400 font-mono">{t("coupon.summary", { code: couponCode, percent: discountPercent })}</span>
            )}
          </div>
          {guideOpen && (
            <div className="bg-yellow-500/5 border border-yellow-500/15 rounded-lg p-4 text-xs text-gray-400 space-y-2.5">
              <p className="font-medium text-yellow-400">{t.rich("coupon.guide.title", RICH_TAGS, { code: couponCode })}</p>
              <ol className="space-y-1.5">
                {COUPON_GUIDE_STEPS.map((step, i) => (
                  <li key={step} className="flex gap-2">
                    <span className="text-yellow-500 font-bold shrink-0">{i + 1}.</span>
                    <span>{t.rich(`coupon.guide.${step}`, RICH_TAGS, { code: couponCode, percent: discountPercent })}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
