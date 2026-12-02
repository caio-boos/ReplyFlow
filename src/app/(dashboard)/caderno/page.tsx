import { I18nProvider } from "@/lib/i18n/client";
import { getLocale, getMessages } from "@/lib/i18n/server";
import NotebookClient from "./NotebookClient";

// Acesso (permissão "notebook" + plano) é verificado no proxy.
export default async function CadernoPage() {
  const locale = await getLocale();
  return (
    <I18nProvider locale={locale} messages={getMessages(locale, ["notebook"])}>
      <NotebookClient />
    </I18nProvider>
  );
}
