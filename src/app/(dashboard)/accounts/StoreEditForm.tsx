"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { normalizeShopDomain } from "@/lib/shopify/domain";
import {
  type Account,
  AdvancedServerSettings,
  ErrorBox,
  FieldLabel,
  Hint,
  Input,
  PasswordInput,
  ProviderPicker,
  REPLY_LANGUAGES,
  RICH_TAGS,
  ShopifySetupSteps,
  Spinner,
  inputClass,
  installUrl,
} from "./shared";

function toForm(acc: Account) {
  return {
    label: acc.label,
    fantasyName: acc.fantasyName ?? "",
    logoUrl: acc.logoUrl ?? "",
    replyLanguage: acc.replyLanguage ?? "en",
    trackingUrlTemplate: acc.trackingUrlTemplate ?? "",
    provider: acc.provider,
    password: "",
    imapHost: acc.imapHost,
    imapPort: String(acc.imapPort),
    smtpHost: acc.smtpHost,
    smtpPort: String(acc.smtpPort),
    shopifyDomain: acc.shopifyDomain ?? "",
    shopifyClientId: acc.shopifyClientId ?? "",
    shopifyClientSecret: "",
  };
}

type EditForm = ReturnType<typeof toForm>;

export default function StoreEditForm({
  account,
  onCancel,
  onSaved,
}: {
  account: Account;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const t = useT("stores");
  const tc = useT("common");
  const [form, setForm] = useState<EditForm>(() => toForm(account));
  const [saving, setSaving] = useState<"save" | "authorize" | null>(null);
  const [error, setError] = useState("");

  const domain = normalizeShopDomain(form.shopifyDomain);
  const domainInvalid = !!form.shopifyDomain.trim() && !domain;
  // The secret is never sent back to the client, so an existing Client ID means one is already stored.
  const canAuthorize =
    !account.shopifyConnected &&
    !!domain &&
    !!form.shopifyClientId.trim() &&
    (!!form.shopifyClientSecret.trim() || !!account.shopifyClientId);

  async function save(mode: "save" | "authorize") {
    if (domainInvalid) return;
    setSaving(mode);
    setError("");
    const body: Record<string, unknown> = {
      label: form.label.trim(),
      fantasyName: form.fantasyName.trim() || null,
      logoUrl: form.logoUrl || null,
      replyLanguage: form.replyLanguage || "en",
      trackingUrlTemplate: form.trackingUrlTemplate.trim() || null,
      provider: form.provider,
      imapHost: form.imapHost,
      imapPort: form.imapPort ? parseInt(form.imapPort, 10) : undefined,
      smtpHost: form.smtpHost,
      smtpPort: form.smtpPort ? parseInt(form.smtpPort, 10) : undefined,
      shopifyDomain: domain,
      shopifyClientId: form.shopifyClientId.trim() || null,
    };
    if (form.password) body.password = form.password;
    if (form.shopifyClientSecret.trim()) body.shopifyClientSecret = form.shopifyClientSecret.trim();

    const res = await fetch(`/api/accounts/${account.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? t("form.errors.edit"));
      setSaving(null);
      return;
    }
    if (mode === "authorize") {
      window.location.assign(installUrl(account.id));
      return;
    }
    setSaving(null);
    onSaved();
  }

  function handleLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 300 * 1024) {
      setError(t("form.logoTooLarge"));
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => setForm((f) => ({ ...f, logoUrl: ev.target?.result as string }));
    reader.readAsDataURL(file);
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save("save");
      }}
      className="max-w-2xl mx-auto space-y-5"
    >
      <h2 className="text-base font-semibold text-white">{t("form.editTitle", { name: account.label })}</h2>

      {/* Store */}
      <Section title={t("form.sections.store")}>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel>{t("form.accountName")}</FieldLabel>
            <Input required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder={t("form.accountNamePlaceholder")} />
          </div>
          <div>
            <FieldLabel>{t("form.fantasyName")}</FieldLabel>
            <Input value={form.fantasyName} onChange={(e) => setForm({ ...form, fantasyName: e.target.value })} placeholder={t("form.fantasyNamePlaceholder")} />
          </div>
        </div>
        <Hint>{t("form.fantasyNameHint")}</Hint>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel>{t("form.replyLanguage")}</FieldLabel>
            <select value={form.replyLanguage} onChange={(e) => setForm({ ...form, replyLanguage: e.target.value })} className={inputClass}>
              {REPLY_LANGUAGES.map(([code, name]) => (
                <option key={code} value={code}>{name}</option>
              ))}
            </select>
            <Hint>{t("form.replyLanguageHint")}</Hint>
          </div>
          <div>
            <FieldLabel>{t("form.logo")}</FieldLabel>
            <div className="flex items-center gap-3">
              {form.logoUrl ? (
                <img src={form.logoUrl} alt={t("form.logoAlt")} className="w-9 h-9 rounded-lg object-contain bg-gray-800 border border-white/6 shrink-0" />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-gray-800 border border-white/6 shrink-0" />
              )}
              <label className="flex-1 px-3 py-2 bg-gray-800/60 border border-white/6 rounded-lg text-sm text-gray-400 hover:text-gray-200 hover:border-white/12 cursor-pointer transition-all text-center">
                {form.logoUrl ? t("form.changeLogo") : t("form.uploadLogo")}
                <input type="file" accept="image/*" className="hidden" onChange={handleLogo} />
              </label>
              {form.logoUrl && (
                <button type="button" onClick={() => setForm({ ...form, logoUrl: "" })} className="text-gray-600 hover:text-red-400 transition-colors" title={t("form.removeLogo")}>
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
            <Hint>{t("form.logoHint")}</Hint>
          </div>
        </div>

        <div>
          <FieldLabel>{t("form.trackingUrl")}</FieldLabel>
          <Input
            value={form.trackingUrlTemplate}
            onChange={(e) => setForm({ ...form, trackingUrlTemplate: e.target.value })}
            placeholder={t("form.trackingUrlPlaceholder", { token: "{{tracking_number}}" })}
          />
          <Hint>
            {t.rich("form.trackingUrlHint", { code: (c) => <code className="bg-gray-800 px-1 rounded text-gray-400">{c}</code> }, { token: "{{tracking_number}}" })}
          </Hint>
        </div>
      </Section>

      {/* Support inbox */}
      <Section title={t("form.sections.email")}>
        <ProviderPicker value={form} onChange={setForm} />
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel>{t("form.email")}</FieldLabel>
            <Input value={account.email} disabled readOnly />
          </div>
          <div>
            <FieldLabel>
              {t("form.password")} <span className="text-gray-600 font-normal">{t("form.keepCurrent")}</span>
            </FieldLabel>
            <PasswordInput autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
          </div>
        </div>
        <AdvancedServerSettings value={form} onChange={setForm} />
      </Section>

      {/* Shopify */}
      <Section title={t("form.sections.shopify")}>
        <div>
          <FieldLabel>{t("form.shopDomain")}</FieldLabel>
          <Input
            spellCheck={false}
            autoComplete="off"
            value={form.shopifyDomain}
            onChange={(e) => setForm({ ...form, shopifyDomain: e.target.value })}
            placeholder={t("form.shopDomainPlaceholder")}
          />
          {domainInvalid && <Hint tone="error">{t("wizard.store.domainInvalid")}</Hint>}
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <FieldLabel>{t("form.clientId")}</FieldLabel>
            <Input spellCheck={false} autoComplete="off" value={form.shopifyClientId} onChange={(e) => setForm({ ...form, shopifyClientId: e.target.value })} placeholder="abc123def456..." />
          </div>
          <div>
            <FieldLabel>
              {t("form.clientSecret")}{" "}
              {account.shopifyClientId && <span className="text-gray-600 font-normal">{t("form.keepSecret")}</span>}
            </FieldLabel>
            <PasswordInput autoComplete="new-password" value={form.shopifyClientSecret} onChange={(e) => setForm({ ...form, shopifyClientSecret: e.target.value })} placeholder="shpss_..." />
          </div>
        </div>
        <details className="group rounded-lg border border-white/6 bg-black/10" open={!account.shopifyClientId}>
          <summary className="cursor-pointer select-none list-none flex items-center gap-1.5 px-4 py-3 text-xs font-medium text-gray-400 hover:text-gray-200">
            <svg className="w-3 h-3 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
            </svg>
            {t("form.howToCreateApp")}
          </summary>
          <div className="px-4 pb-4">
            <ShopifySetupSteps domain={domain} />
          </div>
        </details>
        {!account.shopifyConnected && account.shopifyClientId && (
          <p className="text-xs text-amber-300/90">{t.rich("list.pendingHint", RICH_TAGS)}</p>
        )}
      </Section>

      {error && <ErrorBox>{error}</ErrorBox>}

      <div className="flex items-center justify-end gap-3 pt-1">
        <button type="button" onClick={onCancel} className="px-4 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-white/5 transition-colors">
          {tc("actions.cancel")}
        </button>
        {canAuthorize && (
          <button
            type="button"
            onClick={() => save("authorize")}
            disabled={!!saving}
            className="flex items-center gap-2 px-4 py-2 bg-[#96BF48] hover:bg-[#85aa3d] disabled:opacity-50 rounded-lg text-sm font-semibold text-white transition-colors"
          >
            {saving === "authorize" && <Spinner className="w-3.5 h-3.5" />}
            {t("form.saveAndAuthorize")}
          </button>
        )}
        <button
          type="submit"
          disabled={!!saving || domainInvalid}
          className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 rounded-lg text-sm font-semibold text-white transition-colors"
        >
          {saving === "save" && <Spinner className="w-3.5 h-3.5" />}
          {saving === "save" ? tc("actions.saving") : t("form.saveChanges")}
        </button>
      </div>
    </form>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-gray-900/60 border border-white/8 rounded-2xl p-5 space-y-4">
      <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500">{title}</h3>
      {children}
    </section>
  );
}
