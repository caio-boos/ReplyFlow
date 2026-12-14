"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { normalizeShopDomain } from "@/lib/shopify/domain";
import {
  AdvancedServerSettings,
  ErrorBox,
  FieldLabel,
  Hint,
  Input,
  PasswordInput,
  PROVIDER_DEFAULTS,
  ProviderPicker,
  ShopifySetupSteps,
  Spinner,
  installUrl,
} from "./shared";

const EMPTY = {
  label: "",
  shopifyDomain: "",
  provider: "godaddy",
  email: "",
  password: "",
  ...PROVIDER_DEFAULTS.godaddy,
  shopifyClientId: "",
  shopifyClientSecret: "",
};

type WizardForm = typeof EMPTY;

const STEPS = ["store", "email", "shopify"] as const;

export default function ConnectStoreWizard({
  onCancel,
  onCreated,
}: {
  onCancel: () => void;
  onCreated: () => void;
}) {
  const t = useT("stores");
  const [step, setStep] = useState(0);
  const [form, setForm] = useState<WizardForm>(EMPTY);
  const [domainTouched, setDomainTouched] = useState(false);
  const [saving, setSaving] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState("");

  const domain = normalizeShopDomain(form.shopifyDomain);
  const hasCredentials = !!form.shopifyClientId.trim() && !!form.shopifyClientSecret.trim();

  function next(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (step === 0 && !domain) {
      setDomainTouched(true);
      return;
    }
    setStep((s) => s + 1);
  }

  async function save(withShopify: boolean) {
    setSaving(true);
    setError("");
    const res = await fetch("/api/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        label: form.label.trim(),
        provider: form.provider,
        email: form.email,
        password: form.password,
        imapHost: form.imapHost,
        imapPort: form.imapPort ? parseInt(form.imapPort, 10) : undefined,
        smtpHost: form.smtpHost,
        smtpPort: form.smtpPort ? parseInt(form.smtpPort, 10) : undefined,
        shopifyDomain: domain ?? undefined,
        shopifyClientId: withShopify ? form.shopifyClientId.trim() : undefined,
        shopifyClientSecret: withShopify ? form.shopifyClientSecret.trim() : undefined,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(data.error ?? t("form.errors.save"));
      setSaving(false);
      return;
    }
    if (withShopify && data.id) {
      setRedirecting(true);
      window.location.assign(installUrl(data.id));
      return;
    }
    setSaving(false);
    onCreated();
  }

  function submitShopify(e: React.FormEvent) {
    e.preventDefault();
    if (hasCredentials) save(true);
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* Stepper */}
      <div className="flex items-center gap-2 mb-8">
        {STEPS.map((key, i) => {
          const done = i < step;
          const current = i === step;
          return (
            <div key={key} className="flex items-center gap-2 flex-1 last:flex-none">
              <button
                type="button"
                disabled={!done || saving}
                onClick={() => setStep(i)}
                className="flex items-center gap-2 shrink-0 disabled:cursor-default"
              >
                <span
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border transition-colors ${
                    done
                      ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-400"
                      : current
                        ? "bg-indigo-600 border-indigo-500 text-white"
                        : "bg-gray-800/60 border-white/8 text-gray-500"
                  }`}
                >
                  {done ? (
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M4.5 12.75l6 6 9-13.5" />
                    </svg>
                  ) : (
                    i + 1
                  )}
                </span>
                <span className={`text-sm ${current ? "text-white font-medium" : done ? "text-gray-300" : "text-gray-500"}`}>
                  {t(`wizard.steps.${key}`)}
                </span>
              </button>
              {i < STEPS.length - 1 && <div className={`h-px flex-1 ${done ? "bg-emerald-500/40" : "bg-white/8"}`} />}
            </div>
          );
        })}
      </div>

      <div className="bg-gray-900/60 border border-white/8 rounded-2xl overflow-hidden">
        {step === 0 && (
          <form onSubmit={next}>
            <StepHeader title={t("wizard.store.title")} description={t("wizard.store.description")} step={1} />
            <div className="p-6 space-y-5">
              <div>
                <FieldLabel htmlFor="wiz-label">{t("wizard.store.name")}</FieldLabel>
                <Input
                  id="wiz-label"
                  required
                  autoFocus
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder={t("wizard.store.namePlaceholder")}
                />
              </div>
              <div>
                <FieldLabel htmlFor="wiz-domain">{t("wizard.store.domain")}</FieldLabel>
                <Input
                  id="wiz-domain"
                  required
                  autoComplete="off"
                  spellCheck={false}
                  value={form.shopifyDomain}
                  onChange={(e) => setForm({ ...form, shopifyDomain: e.target.value })}
                  onBlur={() => setDomainTouched(true)}
                  placeholder={t("wizard.store.domainPlaceholder")}
                />
                {domainTouched && form.shopifyDomain && !domain ? (
                  <Hint tone="error">{t("wizard.store.domainInvalid")}</Hint>
                ) : domain && domain !== form.shopifyDomain.trim().toLowerCase() ? (
                  <Hint tone="success">{t("wizard.store.domainDetected", { domain })}</Hint>
                ) : (
                  <Hint>{t("wizard.store.domainHint")}</Hint>
                )}
              </div>
            </div>
            <Footer>
              <GhostButton onClick={onCancel}>{t("wizard.cancel")}</GhostButton>
              <PrimaryButton>{t("wizard.next")}</PrimaryButton>
            </Footer>
          </form>
        )}

        {step === 1 && (
          <form onSubmit={next}>
            <StepHeader title={t("wizard.email.title")} description={t("wizard.email.description")} step={2} />
            <div className="p-6 space-y-5">
              <div>
                <FieldLabel>{t("wizard.email.provider")}</FieldLabel>
                <ProviderPicker value={form} onChange={setForm} />
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <FieldLabel htmlFor="wiz-email">{t("wizard.email.email")}</FieldLabel>
                  <Input
                    id="wiz-email"
                    required
                    autoFocus
                    type="email"
                    autoComplete="off"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder={t("form.emailPlaceholder")}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="wiz-password">{t("wizard.email.password")}</FieldLabel>
                  <PasswordInput
                    id="wiz-password"
                    required
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="••••••••"
                  />
                </div>
              </div>
              <Hint>{t("wizard.email.passwordHint")}</Hint>
              <AdvancedServerSettings value={form} onChange={setForm} />
            </div>
            <Footer>
              <GhostButton onClick={() => setStep(0)}>{t("wizard.back")}</GhostButton>
              <PrimaryButton>{t("wizard.next")}</PrimaryButton>
            </Footer>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={submitShopify}>
            <StepHeader title={t("wizard.shopify.title")} description={t("wizard.shopify.description")} step={3} />
            <div className="p-6 space-y-6">
              <ShopifySetupSteps domain={domain} />
              <div className="grid sm:grid-cols-2 gap-4 pt-5 border-t border-white/6">
                <div>
                  <FieldLabel htmlFor="wiz-client-id">{t("form.clientId")}</FieldLabel>
                  <Input
                    id="wiz-client-id"
                    autoComplete="off"
                    spellCheck={false}
                    value={form.shopifyClientId}
                    onChange={(e) => setForm({ ...form, shopifyClientId: e.target.value })}
                    placeholder="abc123def456..."
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="wiz-client-secret">{t("form.clientSecret")}</FieldLabel>
                  <PasswordInput
                    id="wiz-client-secret"
                    autoComplete="new-password"
                    value={form.shopifyClientSecret}
                    onChange={(e) => setForm({ ...form, shopifyClientSecret: e.target.value })}
                    placeholder="shpss_..."
                  />
                </div>
              </div>
              {error && <ErrorBox>{error}</ErrorBox>}
            </div>
            <Footer>
              <GhostButton onClick={() => setStep(1)} disabled={saving}>
                {t("wizard.back")}
              </GhostButton>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => save(false)}
                  disabled={saving}
                  className="text-xs text-gray-500 hover:text-gray-300 disabled:opacity-50 transition-colors"
                >
                  {t("wizard.shopify.skip")}
                </button>
                <button
                  type="submit"
                  disabled={saving || !hasCredentials}
                  className="flex items-center gap-2 px-5 py-2.5 bg-[#96BF48] hover:bg-[#85aa3d] disabled:opacity-40 disabled:cursor-not-allowed rounded-lg text-sm font-semibold text-white transition-colors"
                >
                  {saving && <Spinner className="w-3.5 h-3.5" />}
                  {redirecting ? t("wizard.shopify.redirecting") : t("wizard.shopify.submit")}
                </button>
              </div>
            </Footer>
          </form>
        )}
      </div>
    </div>
  );
}

function StepHeader({ title, description, step }: { title: string; description: string; step: number }) {
  const t = useT("stores");
  return (
    <div className="px-6 pt-6 pb-2">
      <p className="text-[11px] font-medium uppercase tracking-wider text-indigo-400 mb-1.5">
        {t("wizard.stepOf", { current: step, total: STEPS.length })}
      </p>
      <h2 className="text-base font-semibold text-white">{title}</h2>
      <p className="text-sm text-gray-500 mt-1">{description}</p>
    </div>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-white/6 bg-black/20">{children}</div>;
}

function GhostButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="px-4 py-2 rounded-lg text-sm text-gray-400 hover:text-white hover:bg-white/5 disabled:opacity-50 transition-colors"
    >
      {children}
    </button>
  );
}

function PrimaryButton({ children }: { children: React.ReactNode }) {
  return (
    <button
      type="submit"
      className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-500 rounded-lg text-sm font-semibold text-white shadow-lg shadow-indigo-600/20 transition-colors"
    >
      {children}
      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
      </svg>
    </button>
  );
}
