"use client";

import { useState, useSyncExternalStore } from "react";
import { useT } from "@/lib/i18n/client";
import type { RichTags } from "@/lib/i18n/rich";
import { SHOPIFY_CONFIG_SCOPES_STRING } from "@/lib/shopify/scopes";
import { shopifyAppsUrl } from "@/lib/shopify/domain";

export interface Account {
  id: string;
  label: string;
  provider: string;
  email: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
  shopifyDomain: string | null;
  shopifyClientId: string | null;
  shopifyConnected: boolean;
  trackingUrlTemplate: string | null;
  logoUrl?: string | null;
  replyLanguage?: string;
  active: boolean;
  remarketingEnabled?: boolean;
  testEmail?: string | null;
  fantasyName?: string | null;
  recoveryLookbackDays?: number | null;
  couponCode?: string | null;
  discountPercent?: number | null;
}

export type ShopifyStatus = "connected" | "pending" | "none";

const noopSubscribe = () => () => {};

export function shopifyStatus(acc: Account): ShopifyStatus {
  if (acc.shopifyConnected) return "connected";
  if (acc.shopifyClientId) return "pending";
  return "none";
}

export function installUrl(accountId: string) {
  return `/api/shopify/install?accountId=${encodeURIComponent(accountId)}`;
}

export const PROVIDER_LABELS: Record<string, string> = {
  godaddy: "GoDaddy",
  hostinger: "Hostinger",
};

export const PROVIDER_DEFAULTS: Record<
  string,
  { imapHost: string; smtpHost: string; imapPort: string; smtpPort: string }
> = {
  godaddy: { imapHost: "imap.secureserver.net", smtpHost: "smtpout.secureserver.net", imapPort: "993", smtpPort: "465" },
  hostinger: { imapHost: "imap.hostinger.com", smtpHost: "smtp.hostinger.com", imapPort: "993", smtpPort: "465" },
  other: { imapHost: "", smtpHost: "", imapPort: "993", smtpPort: "465" },
};

export interface ServerSettings {
  provider: string;
  imapHost: string;
  imapPort: string;
  smtpHost: string;
  smtpPort: string;
}

export const REPLY_LANGUAGES: [string, string][] = [
  ["en", "English"],
  ["pt", "Português"],
  ["es", "Español"],
  ["fr", "Français"],
  ["de", "Deutsch"],
  ["it", "Italiano"],
  ["nl", "Nederlands"],
  ["ja", "日本語"],
  ["zh", "中文（简体）"],
];

export const RICH_TAGS: RichTags = {
  mono: (c) => <span className="text-gray-300 font-mono">{c}</span>,
  b: (c) => <strong className="text-gray-200 font-medium">{c}</strong>,
  i: (c) => <em>{c}</em>,
  code: (c) => <code className="bg-gray-800 px-1.5 py-0.5 rounded text-yellow-300 font-mono">{c}</code>,
};

export const inputClass =
  "w-full bg-gray-800/60 border border-white/6 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-all disabled:opacity-60";

export function FieldLabel({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="block text-xs font-medium text-gray-400 mb-1.5">
      {children}
    </label>
  );
}

export function Input({ className = "", ...props }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${inputClass} ${className}`} />;
}

export function Hint({ children, tone = "muted" }: { children: React.ReactNode; tone?: "muted" | "error" | "success" }) {
  const color = tone === "error" ? "text-red-400" : tone === "success" ? "text-emerald-400" : "text-gray-600";
  return <p className={`text-xs mt-1.5 ${color}`}>{children}</p>;
}

export function Spinner({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg className={`${className} animate-spin`} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}

export function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2 bg-red-500/10 border border-red-500/20 text-red-400 text-sm rounded-lg px-3 py-2.5">
      <svg className="w-4 h-4 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z" />
      </svg>
      <span>{children}</span>
    </div>
  );
}

export function PasswordInput(props: Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? "text" : "password"} className="pr-10" />
      <button
        type="button"
        tabIndex={-1}
        onClick={() => setShow((v) => !v)}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-600 hover:text-gray-300 transition-colors"
      >
        {show ? (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" />
          </svg>
        ) : (
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" />
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
          </svg>
        )}
      </button>
    </div>
  );
}

/** Segmented picker for the email provider; presets fill the server fields. */
export function ProviderPicker<T extends ServerSettings>({ value, onChange }: { value: T; onChange: (v: T) => void }) {
  const t = useT("stores");
  const options: [string, string][] = [
    ["godaddy", "GoDaddy"],
    ["hostinger", "Hostinger"],
    ["other", t("providers.otherOption")],
  ];
  return (
    <div className="grid grid-cols-3 gap-2">
      {options.map(([key, label]) => {
        const active = value.provider === key;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onChange({ ...value, provider: key, ...PROVIDER_DEFAULTS[key] })}
            className={`px-3 py-2 rounded-lg text-sm border transition-all ${
              active
                ? "bg-indigo-500/15 border-indigo-500/40 text-indigo-200 ring-1 ring-inset ring-indigo-500/30"
                : "bg-gray-800/40 border-white/6 text-gray-400 hover:text-gray-200 hover:bg-gray-800/70"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function ServerFields<T extends ServerSettings>({ value, onChange }: { value: T; onChange: (v: T) => void }) {
  const t = useT("stores");
  const required = value.provider === "other";
  return (
    <div className="grid grid-cols-4 gap-3">
      <div className="col-span-3">
        <FieldLabel>{t("form.imapHost")}</FieldLabel>
        <Input required={required} value={value.imapHost} onChange={(e) => onChange({ ...value, imapHost: e.target.value })} placeholder="imap.example.com" />
      </div>
      <div>
        <FieldLabel>{t("form.port")}</FieldLabel>
        <Input inputMode="numeric" value={value.imapPort} onChange={(e) => onChange({ ...value, imapPort: e.target.value })} />
      </div>
      <div className="col-span-3">
        <FieldLabel>{t("form.smtpHost")}</FieldLabel>
        <Input required={required} value={value.smtpHost} onChange={(e) => onChange({ ...value, smtpHost: e.target.value })} placeholder="smtp.example.com" />
      </div>
      <div>
        <FieldLabel>{t("form.port")}</FieldLabel>
        <Input inputMode="numeric" value={value.smtpPort} onChange={(e) => onChange({ ...value, smtpPort: e.target.value })} />
      </div>
    </div>
  );
}

/** Server fields are only noise for known providers, so they stay collapsed unless "Other" is chosen. */
export function AdvancedServerSettings<T extends ServerSettings>({ value, onChange }: { value: T; onChange: (v: T) => void }) {
  const t = useT("stores");
  const [open, setOpen] = useState(false);
  if (value.provider === "other") return <ServerFields value={value} onChange={onChange} />;
  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-300 transition-colors"
      >
        <svg className={`w-3 h-3 transition-transform ${open ? "rotate-90" : ""}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 5l7 7-7 7" />
        </svg>
        {t("wizard.email.advanced")}
        <span className="text-gray-600">· {t("wizard.email.advancedHint")}</span>
      </button>
      {open && (
        <div className="mt-3">
          <ServerFields value={value} onChange={onChange} />
        </div>
      )}
    </div>
  );
}

export function CopyField({ value }: { value: string }) {
  const t = useT("stores");
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard can be blocked (e.g. insecure context); the text stays selectable.
    }
  }
  return (
    <div className="flex items-stretch mt-2 rounded-lg border border-white/8 bg-gray-950/60 overflow-hidden">
      <code className="flex-1 min-w-0 px-3 py-2 text-xs text-gray-200 font-mono break-all select-all">{value}</code>
      <button
        type="button"
        onClick={copy}
        className={`shrink-0 px-3 text-xs font-medium border-l border-white/8 transition-colors ${
          copied ? "text-emerald-400 bg-emerald-500/10" : "text-gray-400 hover:text-white hover:bg-white/5"
        }`}
      >
        {copied ? t("wizard.shopify.copied") : t("wizard.shopify.copy")}
      </button>
    </div>
  );
}

/** Checklist for creating the merchant's own Shopify app, with one-click copy for the values to paste. */
export function ShopifySetupSteps({ domain }: { domain: string | null }) {
  const t = useT("stores");
  const origin = useSyncExternalStore(
    noopSubscribe,
    () => window.location.origin,
    () => "",
  );
  const callbackUrl = `${origin}/api/shopify/callback`;

  const steps: { key: string; content: React.ReactNode }[] = [
    {
      key: "create",
      content: (
        <>
          <p>{t.rich("wizard.shopify.steps.create", RICH_TAGS)}</p>
          <a
            href={shopifyAppsUrl(domain)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#96BF48] hover:bg-[#85aa3d] text-white transition-colors"
          >
            {t("wizard.shopify.openShopify")}
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
            </svg>
          </a>
        </>
      ),
    },
    {
      key: "url",
      content: (
        <>
          <p>{t.rich("wizard.shopify.steps.url", RICH_TAGS)}</p>
          <CopyField value={callbackUrl} />
        </>
      ),
    },
    {
      key: "scopes",
      content: (
        <>
          <p>{t.rich("wizard.shopify.steps.scopes", RICH_TAGS)}</p>
          <CopyField value={SHOPIFY_CONFIG_SCOPES_STRING} />
        </>
      ),
    },
    { key: "access", content: <p>{t.rich("wizard.shopify.steps.access", RICH_TAGS)}</p> },
    { key: "credentials", content: <p>{t.rich("wizard.shopify.steps.credentials", RICH_TAGS)}</p> },
  ];

  return (
    <ol className="space-y-4">
      {steps.map((step, i) => (
        <li key={step.key} className="flex gap-3">
          <span className="w-6 h-6 shrink-0 rounded-full bg-[#96BF48]/15 border border-[#96BF48]/30 text-[#96BF48] text-xs font-bold flex items-center justify-center">
            {i + 1}
          </span>
          <div className="flex-1 min-w-0 text-sm text-gray-400 leading-relaxed pt-0.5">{step.content}</div>
        </li>
      ))}
    </ol>
  );
}
