"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useT } from "@/lib/i18n/client";
import { pixelSnippet } from "@/lib/analytics/pixel";

const code = (chunks: React.ReactNode) => (
  <code className="px-1 py-0.5 rounded bg-white/5 text-indigo-300 text-[11px] font-mono">{chunks}</code>
);
const strong = (chunks: React.ReactNode) => <span className="text-gray-300 font-medium">{chunks}</span>;

function CopyBlock({ text, maxHeight }: { text: string; maxHeight?: string }) {
  const tc = useT("common");
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(tc("actions.copied"));
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(tc("states.error"));
    }
  }

  return (
    <div className="relative">
      <pre
        className={`bg-gray-950 border border-white/8 rounded-xl p-4 pr-24 text-xs text-emerald-300 font-mono whitespace-pre-wrap break-all overflow-y-auto ${maxHeight ?? ""}`}
      >
        {text}
      </pre>
      <button
        onClick={copy}
        className="absolute top-2.5 right-2.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white border border-indigo-500/30 transition-all"
      >
        {copied ? tc("actions.copied") : tc("actions.copy")}
      </button>
    </div>
  );
}

export default function InstallModal({ onClose }: { onClose: () => void }) {
  const t = useT("analytics");
  const tc = useT("common");
  const closeRef = useRef<HTMLButtonElement>(null);

  const origin = typeof window !== "undefined" ? window.location.origin : "https://reply.picdev.com.br";
  const snippet = `<script src="${origin}/tracker.js" defer></script>`;

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="install-title">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-gray-900 border border-white/10 rounded-2xl shadow-2xl p-6 space-y-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 id="install-title" className="text-sm font-semibold text-gray-100">{t("install.title")}</h3>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">{t("install.description")}</p>
          </div>
          <button
            ref={closeRef}
            onClick={onClose}
            aria-label={tc("actions.close")}
            className="text-gray-500 hover:text-gray-200 transition-colors"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <section className="space-y-3">
          <p className="text-xs font-semibold text-gray-200">{t("install.step1Title")}</p>
          <CopyBlock text={snippet} />
          <ul className="space-y-2 text-xs text-gray-500 leading-relaxed list-disc pl-4">
            <li>{t.rich("install.whereTheme", { code, strong })}</li>
            <li>{t.rich("install.wherePage", { code, strong })}</li>
          </ul>
        </section>

        <section className="space-y-3 border-t border-white/6 pt-5">
          <div>
            <p className="text-xs font-semibold text-gray-200">{t("install.step2Title")}</p>
            <p className="text-xs text-gray-500 mt-1 leading-relaxed">{t("install.pixelDescription")}</p>
          </div>
          <ol className="space-y-1.5 text-xs text-gray-500 leading-relaxed list-decimal pl-4">
            <li>{t.rich("install.pixelStep1", { strong })}</li>
            <li>{t.rich("install.pixelStep2", { strong })}</li>
            <li>{t.rich("install.pixelStep3", { strong })}</li>
            <li>{t.rich("install.pixelStep4", { strong })}</li>
          </ol>
          <CopyBlock text={pixelSnippet(origin)} maxHeight="max-h-56" />
          <p className="text-[11px] text-gray-600 leading-relaxed">{t("install.pixelNote")}</p>
        </section>

        <div className="space-y-2 bg-indigo-500/5 border border-indigo-500/15 rounded-xl p-4">
          <p className="text-xs font-semibold text-indigo-300">{t("install.tipTitle")}</p>
          <ul className="space-y-1.5 text-xs text-gray-500 leading-relaxed list-disc pl-4">
            <li>{t.rich("install.tipBlocks", { code })}</li>
            <li>{t.rich("install.tipCta", { code })}</li>
            <li>{t.rich("install.tipType", { code })}</li>
          </ul>
        </div>

        <p className="text-[11px] text-gray-600 leading-relaxed">{t.rich("install.storeNote", { strong })}</p>
      </div>
    </div>
  );
}
