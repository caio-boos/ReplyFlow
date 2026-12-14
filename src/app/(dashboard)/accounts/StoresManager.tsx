"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useT } from "@/lib/i18n/client";
import { useStoreContext } from "../store-context";
import ConnectStoreWizard from "./ConnectStoreWizard";
import StoreCard from "./StoreCard";
import StoreEditForm from "./StoreEditForm";
import { type Account, Spinner } from "./shared";

export default function StoresManager() {
  const t = useT("stores");
  const tc = useT("common");
  const router = useRouter();
  const params = useSearchParams();
  const { refreshAccounts } = useStoreContext();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);

  const editId = params.get("edit");
  const view: "list" | "new" | "edit" = params.get("new") ? "new" : editId ? "edit" : "list";

  async function loadAccounts() {
    const res = await fetch("/api/accounts");
    if (res.ok) {
      const data = await res.json();
      setAccounts(data.accounts ?? []);
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/accounts")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return;
        if (data) setAccounts(data.accounts ?? []);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Feedback after returning from Shopify's OAuth screen (see /api/shopify/callback).
  const shopifyResult = params.get("shopify");
  const shopifyReason = params.get("reason");
  useEffect(() => {
    if (!shopifyResult) return;
    if (shopifyResult === "connected") {
      toast.success(t("shopifyCallback.connected"), { id: "shopify-callback" });
    } else if (shopifyResult === "error") {
      toast.error(
        shopifyReason
          ? t("shopifyCallback.errorWithReason", {
              reason: t.dynamic(`shopifyCallback.reasons.${shopifyReason}`, undefined, shopifyReason.replace(/_/g, " ")),
            })
          : t("shopifyCallback.error"),
        { id: "shopify-callback", duration: 10000 },
      );
    }
    router.replace("/accounts");
  }, [shopifyResult, shopifyReason]); // eslint-disable-line react-hooks/exhaustive-deps

  async function reload() {
    await loadAccounts();
    refreshAccounts();
  }

  const goList = () => router.push("/accounts");
  const goNew = () => router.push("/accounts?new=1");
  const goEdit = (id: string) => router.push(`/accounts?edit=${encodeURIComponent(id)}`);

  const editing = editId ? accounts.find((a) => a.id === editId) : undefined;

  return (
    <div className="max-w-4xl mx-auto px-4 md:px-6 py-8">
      <div className="flex items-start justify-between gap-4 mb-8">
        <div>
          {view !== "list" && (
            <button onClick={goList} className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-200 transition-colors mb-2">
              <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
              {t("page.back")}
            </button>
          )}
          <h1 className="text-lg font-semibold text-white">{view === "new" ? t("wizard.title") : t("page.title")}</h1>
          {view !== "edit" && <p className="text-xs text-gray-500 mt-1">{t("page.subtitle")}</p>}
        </div>
        {view === "list" && accounts.length > 0 && (
          <button
            onClick={goNew}
            className="shrink-0 flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            {t("page.connectStore")}
          </button>
        )}
      </div>

      {view === "new" ? (
        <ConnectStoreWizard
          onCancel={goList}
          onCreated={async () => {
            await reload();
            goList();
          }}
        />
      ) : loading ? (
        <div className="flex items-center justify-center py-16 text-gray-600 text-sm gap-2">
          <Spinner /> {tc("states.loading")}
        </div>
      ) : view === "edit" ? (
        editing ? (
          <StoreEditForm
            key={editing.id}
            account={editing}
            onCancel={goList}
            onSaved={async () => {
              await reload();
              goList();
            }}
          />
        ) : (
          <p className="text-sm text-gray-500 text-center py-16">{t("api.accountNotFound")}</p>
        )
      ) : accounts.length === 0 ? (
        <div className="border-2 border-dashed border-white/10 rounded-2xl px-6 py-14 text-center">
          <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-[#96BF48]/10 border border-[#96BF48]/20 flex items-center justify-center">
            <Image src="/images/shopify-logo.png" alt="Shopify" width={40} height={12} unoptimized style={{ height: "auto" }} />
          </div>
          <p className="text-base font-semibold text-white">{t("list.emptyTitle")}</p>
          <p className="text-sm text-gray-500 mt-1 mb-6">{t("list.emptyDescription")}</p>
          <button
            onClick={goNew}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#96BF48] hover:bg-[#85aa3d] text-white text-sm font-semibold rounded-xl transition-colors"
          >
            {t("page.connectStore")}
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {accounts.map((acc) => (
            <StoreCard key={acc.id} acc={acc} onEdit={() => goEdit(acc.id)} onChanged={reload} />
          ))}
        </div>
      )}
    </div>
  );
}
