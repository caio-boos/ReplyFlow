import { RemarketingTemplateConfig, ReplyTemplateConfig } from "@/lib/types";

const REPLY_DEFAULTS: ReplyTemplateConfig = {
  primaryColor: "#1d4ed8",
  backgroundColor: "#f3f4f6",
  borderColor: "#e5e7eb",
  textColor: "#374151",
  footerBackgroundColor: "#f9fafb",
  footerTextColor: "#9ca3af",
  showLogo: false,
};

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Converts inline markdown to HTML:
 * - [label](url) → styled anchor
 * - **bold** → <strong>
 */
function parseInline(raw: string): string {
  const escaped = escapeHtml(raw);
  return escaped
    .replace(
      /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
      (_, label, url) =>
        `<a href="${url}" style="color:#2563eb;text-decoration:none;font-weight:500;border-bottom:1px solid #bfdbfe">${label}</a>`,
    )
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

export interface RemarketingEmailItem {
  title: string;
  quantity: number;
  price: number;
  imageUrl?: string;
  currency: string;
}

export interface RemarketingEmailData {
  customerName: string;
  storeName: string;
  items: RemarketingEmailItem[];
  totalPrice: number;
  currency: string;
  discountPercent: number;
  checkoutUrl: string;
  language?: string;
  couponCode?: string;
  /** Momento do envio — base de cálculo do cronômetro. Default: agora. */
  sentAt?: Date;
}

const REMARKETING_TRANSLATIONS = {
  "pt-BR": {
    greeting: (name: string) => `Olá, ${name}!`,
    body: (store: string) =>
      `Você deixou alguns itens no seu carrinho em <strong>${escapeHtml(store)}</strong>. Preparamos uma oferta exclusiva para você finalizar sua compra:`,
    cartTitle: "Seu carrinho",
    qty: "Qtd.",
    totalLabel: "Total",
    discountBanner: (pct: number) =>
      `🎁 Desconto de <strong>${pct}%</strong> aplicado automaticamente no link abaixo`,
    button: (pct: number) => `Finalizar compra com ${pct}% de desconto →`,
    footer: (store: string) =>
      `Dúvidas? Responda este e-mail que te ajudamos. — ${escapeHtml(store)}`,
    validNote: "Oferta válida por 48 horas.",
  },
  en: {
    greeting: (name: string) => `Hi, ${name}!`,
    body: (store: string) =>
      `You left some items in your cart at <strong>${escapeHtml(store)}</strong>. We've prepared an exclusive offer to help you complete your purchase:`,
    cartTitle: "Your cart",
    qty: "Qty.",
    totalLabel: "Total",
    discountBanner: (pct: number) =>
      `🎁 <strong>${pct}% discount</strong> applied automatically via the link below`,
    button: (pct: number) => `Complete purchase with ${pct}% off →`,
    footer: (store: string) =>
      `Questions? Just reply to this email. — ${escapeHtml(store)}`,
    validNote: "Offer valid for 48 hours.",
  },
  es: {
    greeting: (name: string) => `¡Hola, ${name}!`,
    body: (store: string) =>
      `Dejaste algunos artículos en tu carrito en <strong>${escapeHtml(store)}</strong>. Preparamos una oferta exclusiva para que completes tu compra:`,
    cartTitle: "Tu carrito",
    qty: "Cant.",
    totalLabel: "Total",
    discountBanner: (pct: number) =>
      `🎁 Descuento del <strong>${pct}%</strong> aplicado automáticamente en el enlace`,
    button: (pct: number) => `Completar compra con ${pct}% de descuento →`,
    footer: (store: string) =>
      `¿Preguntas? Responde este correo. — ${escapeHtml(store)}`,
    validNote: "Oferta válida por 48 horas.",
  },
  ja: {
    greeting: (name: string) => `${name}様、こんにちは！`,
    body: (store: string) =>
      `<strong>${escapeHtml(store)}</strong>のカートに商品が残っています。ご購入を完了していただくための特別オファーをご用意しました：`,
    cartTitle: "カートの商品",
    qty: "数量",
    totalLabel: "合計",
    discountBanner: (pct: number) =>
      `🎁 以下のリンクから<strong>${pct}%割引</strong>が自動的に適用されます`,
    button: (pct: number) => `${pct}%割引で購入を完了する →`,
    footer: (store: string) =>
      `ご質問はこのメールに返信ください。— ${escapeHtml(store)}`,
    validNote: "オファーは48時間有効です。",
  },
  fr: {
    greeting: (name: string) => `Bonjour, ${name} !`,
    body: (store: string) =>
      `Vous avez laissé des articles dans votre panier chez <strong>${escapeHtml(store)}</strong>. Nous avons préparé une offre exclusive pour vous aider à finaliser votre achat :`,
    cartTitle: "Votre panier",
    qty: "Qté",
    totalLabel: "Total",
    discountBanner: (pct: number) =>
      `🎁 <strong>${pct}% de réduction</strong> appliquée automatiquement via le lien ci-dessous`,
    button: (pct: number) => `Finaliser l'achat avec ${pct}% de réduction →`,
    footer: (store: string) =>
      `Des questions ? Répondez simplement à cet e-mail. — ${escapeHtml(store)}`,
    validNote: "Offre valable 48 heures.",
  },
  de: {
    greeting: (name: string) => `Hallo, ${name}!`,
    body: (store: string) =>
      `Du hast einige Artikel in deinem Warenkorb bei <strong>${escapeHtml(store)}</strong> gelassen. Wir haben ein exklusives Angebot für dich vorbereitet:`,
    cartTitle: "Dein Warenkorb",
    qty: "Menge",
    totalLabel: "Gesamt",
    discountBanner: (pct: number) =>
      `🎁 <strong>${pct}% Rabatt</strong> wird automatisch über den Link unten angewendet`,
    button: (pct: number) => `Kauf mit ${pct}% Rabatt abschließen →`,
    footer: (store: string) =>
      `Fragen? Antworte einfach auf diese E-Mail. — ${escapeHtml(store)}`,
    validNote: "Angebot 48 Stunden gültig.",
  },
  it: {
    greeting: (name: string) => `Ciao, ${name}!`,
    body: (store: string) =>
      `Hai lasciato alcuni articoli nel tuo carrello su <strong>${escapeHtml(store)}</strong>. Abbiamo preparato un'offerta esclusiva per aiutarti a completare l'acquisto:`,
    cartTitle: "Il tuo carrello",
    qty: "Qtà",
    totalLabel: "Totale",
    discountBanner: (pct: number) =>
      `🎁 <strong>Sconto del ${pct}%</strong> applicato automaticamente tramite il link sottostante`,
    button: (pct: number) => `Completa l'acquisto con il ${pct}% di sconto →`,
    footer: (store: string) =>
      `Domande? Rispondi a questa email. — ${escapeHtml(store)}`,
    validNote: "Offerta valida per 48 ore.",
  },
  nl: {
    greeting: (name: string) => `Hallo, ${name}!`,
    body: (store: string) =>
      `Je hebt enkele artikelen achtergelaten in je winkelwagen bij <strong>${escapeHtml(store)}</strong>. We hebben een exclusieve aanbieding voor je voorbereid:`,
    cartTitle: "Jouw winkelwagen",
    qty: "Aantal",
    totalLabel: "Totaal",
    discountBanner: (pct: number) =>
      `🎁 <strong>${pct}% korting</strong> automatisch toegepast via onderstaande link`,
    button: (pct: number) => `Aankoop afronden met ${pct}% korting →`,
    footer: (store: string) =>
      `Vragen? Reageer gewoon op deze e-mail. — ${escapeHtml(store)}`,
    validNote: "Aanbieding 48 uur geldig.",
  },
  zh: {
    greeting: (name: string) => `你好，${name}！`,
    body: (store: string) =>
      `您在 <strong>${escapeHtml(store)}</strong> 的购物车中留有商品。我们为您准备了专属优惠，帮助您完成购买：`,
    cartTitle: "您的购物车",
    qty: "数量",
    totalLabel: "总计",
    discountBanner: (pct: number) =>
      `🎁 通过以下链接自动享受 <strong>${pct}% 折扣</strong>`,
    button: (pct: number) => `以 ${pct}% 折扣完成购买 →`,
    footer: (store: string) =>
      `有疑问？直接回复此邮件即可。— ${escapeHtml(store)}`,
    validNote: "优惠有效期 48 小时。",
  },
} as const;

function resolveLanguage(lang?: string): keyof typeof REMARKETING_TRANSLATIONS {
  if (!lang) return "pt-BR";
  const l = lang.toLowerCase();
  if (l.startsWith("en")) return "en";
  if (l.startsWith("es")) return "es";
  if (l.startsWith("ja")) return "ja";
  if (l.startsWith("fr")) return "fr";
  if (l.startsWith("de")) return "de";
  if (l.startsWith("it")) return "it";
  if (l.startsWith("nl")) return "nl";
  if (l.startsWith("zh")) return "zh";
  return "pt-BR";
}

/* ─── Cronômetro de urgência ───────────────────────────────────────────────── */

type CountdownKey = keyof typeof REMARKETING_TRANSLATIONS;

const COUNTDOWN_TRANSLATIONS: Record<
  CountdownKey,
  {
    intl: string;
    label: string;
    days: string;
    hours: string;
    minutes: string;
    endsAt: (when: string) => string;
    endsToday: string;
  }
> = {
  "pt-BR": {
    intl: "pt-BR",
    label: "A oferta termina em",
    days: "dias",
    hours: "horas",
    minutes: "min",
    endsAt: (when) => `Válido até ${when}`,
    endsToday: "Só até o fim do dia!",
  },
  en: {
    intl: "en-US",
    label: "This offer ends in",
    days: "days",
    hours: "hours",
    minutes: "min",
    endsAt: (when) => `Valid until ${when}`,
    endsToday: "Today only!",
  },
  es: {
    intl: "es-ES",
    label: "La oferta termina en",
    days: "días",
    hours: "horas",
    minutes: "min",
    endsAt: (when) => `Válido hasta ${when}`,
    endsToday: "¡Solo hasta el final del día!",
  },
  ja: {
    intl: "ja-JP",
    label: "オファー終了まで",
    days: "日",
    hours: "時間",
    minutes: "分",
    endsAt: (when) => `${when} まで有効`,
    endsToday: "本日限り！",
  },
  fr: {
    intl: "fr-FR",
    label: "L'offre se termine dans",
    days: "jours",
    hours: "heures",
    minutes: "min",
    endsAt: (when) => `Valable jusqu'au ${when}`,
    endsToday: "Jusqu'à la fin de la journée !",
  },
  de: {
    intl: "de-DE",
    label: "Das Angebot endet in",
    days: "Tage",
    hours: "Std.",
    minutes: "Min.",
    endsAt: (when) => `Gültig bis ${when}`,
    endsToday: "Nur bis Tagesende!",
  },
  it: {
    intl: "it-IT",
    label: "L'offerta scade tra",
    days: "giorni",
    hours: "ore",
    minutes: "min",
    endsAt: (when) => `Valido fino al ${when}`,
    endsToday: "Solo fino a fine giornata!",
  },
  nl: {
    intl: "nl-NL",
    label: "De aanbieding eindigt over",
    days: "dagen",
    hours: "uur",
    minutes: "min",
    endsAt: (when) => `Geldig tot ${when}`,
    endsToday: "Alleen vandaag!",
  },
  zh: {
    intl: "zh-CN",
    label: "优惠倒计时",
    days: "天",
    hours: "小时",
    minutes: "分",
    endsAt: (when) => `有效期至 ${when}`,
    endsToday: "仅限今天！",
  },
};

function timeZoneParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  })
    .formatToParts(date)
    .reduce<Record<string, string>>((acc, part) => {
      if (part.type !== "literal") acc[part.type] = part.value;
      return acc;
    }, {});

  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour) % 24,
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

/** Último instante do dia (23:59:59) do fuso informado, para a data do envio. */
function endOfDayInTimeZone(date: Date, timeZone: string): Date {
  const p = timeZoneParts(date, timeZone);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const offset = asUtc - Math.floor(date.getTime() / 1000) * 1000;
  return new Date(Date.UTC(p.year, p.month - 1, p.day, 23, 59, 59) - offset);
}

function safeTimeZone(timeZone?: string): string {
  if (!timeZone) return "UTC";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date());
    return timeZone;
  } catch {
    return "UTC";
  }
}

/**
 * Prazo final da oferta no momento do envio. Retorna `null` quando o
 * cronômetro está desligado ou o prazo já passou.
 */
export function resolveCountdownDeadline(
  config: RemarketingTemplateConfig | undefined,
  sentAt: Date,
): Date | null {
  if (!config?.countdownEnabled) return null;

  const mode = config.countdownMode ?? "endOfDay";

  if (mode === "fixedDate") {
    if (!config.countdownDeadline) return null;
    const deadline = new Date(config.countdownDeadline);
    if (Number.isNaN(deadline.getTime())) return null;
    return deadline.getTime() > sentAt.getTime() ? deadline : null;
  }

  if (mode === "hours") {
    const hours = Math.min(Math.max(config.countdownHours ?? 24, 1), 720);
    return new Date(sentAt.getTime() + hours * 60 * 60 * 1000);
  }

  const deadline = endOfDayInTimeZone(
    sentAt,
    safeTimeZone(config.countdownTimezone),
  );
  return deadline.getTime() > sentAt.getTime() ? deadline : null;
}

function splitRemaining(ms: number) {
  const totalMinutes = Math.max(0, Math.floor(ms / 60000));
  return {
    days: Math.floor(totalMinutes / 1440),
    hours: Math.floor((totalMinutes % 1440) / 60),
    minutes: totalMinutes % 60,
  };
}

/** Prazo formatado no idioma/fuso da loja — usado no email e no texto puro. */
export function formatDeadline(
  deadline: Date,
  language: string | undefined,
  timeZone?: string,
): string {
  const lang = COUNTDOWN_TRANSLATIONS[resolveLanguage(language)];
  try {
    return new Intl.DateTimeFormat(lang.intl, {
      timeZone: safeTimeZone(timeZone),
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(deadline);
  } catch {
    return deadline.toISOString();
  }
}

function renderCountdownBlock(
  config: RemarketingTemplateConfig,
  deadline: Date,
  sentAt: Date,
  language: string | undefined,
): string {
  const lang = COUNTDOWN_TRANSLATIONS[resolveLanguage(language)];
  const { days, hours, minutes } = splitRemaining(
    deadline.getTime() - sentAt.getTime(),
  );

  const bg = config.countdownBackgroundColor ?? "#111827";
  const text = config.countdownTextColor ?? "#fbbf24";
  const boxBg = config.countdownBoxColor ?? "#1f2937";
  const boxText = config.countdownBoxTextColor ?? "#ffffff";

  const units: Array<{ value: number; label: string }> = [
    { value: days, label: lang.days },
    { value: hours, label: lang.hours },
    { value: minutes, label: lang.minutes },
  ];
  // Esconde "dias" quando a oferta acaba hoje/amanhã para não exibir "00"
  const visible = days > 0 ? units : units.slice(1);

  const boxes = visible
    .map(
      (unit) => `
        <td align="center" valign="top" style="padding:0 5px">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0">
            <tr>
              <td align="center" style="background-color:${boxBg};border-radius:6px;padding:10px 14px">
                <span style="font-size:24px;font-weight:700;color:${boxText};line-height:1;font-family:Arial,Helvetica,sans-serif">
                  ${String(unit.value).padStart(2, "0")}
                </span>
              </td>
            </tr>
            <tr>
              <td align="center" style="padding-top:5px">
                <span style="font-size:10px;color:${text};text-transform:uppercase;letter-spacing:0.08em">${escapeHtml(unit.label)}</span>
              </td>
            </tr>
          </table>
        </td>`,
    )
    .join("");

  const label = config.countdownLabel?.trim()
    ? escapeHtml(config.countdownLabel.trim())
    : escapeHtml(lang.label);

  const endsAtText =
    (config.countdownMode ?? "endOfDay") === "endOfDay" && days === 0
      ? lang.endsToday
      : lang.endsAt(
          formatDeadline(deadline, language, config.countdownTimezone),
        );

  return `
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:24px">
      <tr>
        <td align="center" style="background-color:${bg};border-radius:8px;padding:18px 16px">
          <p style="margin:0 0 12px;font-size:12px;font-weight:700;color:${text};text-transform:uppercase;letter-spacing:0.08em">
            ⏳ ${label}
          </p>
          <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0">
            <tr>${boxes}</tr>
          </table>
          <p style="margin:12px 0 0;font-size:12px;color:${text};opacity:0.85">${escapeHtml(endsAtText)}</p>
        </td>
      </tr>
    </table>`;
}

/** Substitui {{name}}, {{store}}, {{discount}}, {{coupon}} e {{deadline}}. */
function applyPlaceholders(
  raw: string,
  vars: Record<string, string>,
): string {
  return raw.replace(
    /\{\{\s*(name|store|discount|coupon|deadline)\s*\}\}/g,
    (_, key: string) => vars[key] ?? "",
  );
}

/** Versão para texto puro (assunto, corpo em texto) — não escapa HTML. */
export function applyRemarketingPlaceholders(
  raw: string,
  vars: {
    name?: string;
    store?: string;
    discount?: number | string;
    coupon?: string;
    deadline?: string;
  },
): string {
  return applyPlaceholders(raw, {
    name: vars.name ?? "",
    store: vars.store ?? "",
    discount: vars.discount !== undefined ? String(vars.discount) : "",
    coupon: vars.coupon ?? "",
    deadline: vars.deadline ?? "",
  });
}

export function renderRemarketingEmailHtml(
  data: RemarketingEmailData,
  customTemplate?: RemarketingTemplateConfig,
): string {
  const language = customTemplate?.language || data.language;
  const t = REMARKETING_TRANSLATIONS[resolveLanguage(language)];

  // Cores do template (usa custom ou defaults)
  const colors = customTemplate
    ? {
        primary: customTemplate.primaryColor,
        accent: customTemplate.accentColor,
        background: customTemplate.backgroundColor,
        text: customTemplate.textColor,
        border: customTemplate.borderColor,
        buttonBg: customTemplate.buttonColor,
        buttonText: customTemplate.buttonTextColor,
        buttonRadius: customTemplate.buttonBorderRadius,
        bannerBg: customTemplate.bannerBackgroundColor,
        bannerBorder: customTemplate.bannerBorderColor,
        bannerText: customTemplate.bannerTextColor,
        footerBg: customTemplate.footerBackgroundColor,
        footerText: customTemplate.footerTextColor,
      }
    : {
        primary: "#1d4ed8",
        accent: "#fbbf24",
        background: "#f3f4f6",
        text: "#111827",
        border: "#e5e7eb",
        buttonBg: "#1d4ed8",
        buttonText: "#ffffff",
        buttonRadius: "6px",
        bannerBg: "#fffbeb",
        bannerBorder: "#fbbf24",
        bannerText: "#92400e",
        footerBg: "#f9fafb",
        footerText: "#9ca3af",
      };

  const itemsHtml = data.items
    .map((item) => {
      const showImage =
        customTemplate?.showProductImages !== false && Boolean(item.imageUrl);
      const imgCell = showImage
        ? `<td width="80" valign="top" style="padding-right:14px">
            <img src="${item.imageUrl}" width="72" height="72" alt="${escapeHtml(item.title)}"
              style="border-radius:6px;border:1px solid #e5e7eb;display:block;object-fit:cover" />
          </td>`
        : "";
      const contentWidth = showImage ? "" : ` colspan="2"`;
      return `
        <tr>
          <td style="padding-bottom:14px">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
              <tr>
                ${imgCell}
                <td${contentWidth} valign="middle">
                  <p style="margin:0 0 3px;font-size:14px;font-weight:600;color:#111827;line-height:1.4">
                    ${escapeHtml(item.title)}
                  </p>
                  <p style="margin:0;font-size:13px;color:#6b7280">
                    ${t.qty} ${item.quantity} &nbsp;·&nbsp; ${item.currency} ${item.price.toFixed(2)}
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>`;
    })
    .join("");

  const totalFormatted = data.totalPrice.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
  });

  const sentAt = data.sentAt ?? new Date();
  const deadline = resolveCountdownDeadline(customTemplate, sentAt);
  const countdownHtml =
    customTemplate && deadline
      ? renderCountdownBlock(customTemplate, deadline, sentAt, language)
      : "";

  const vars: Record<string, string> = {
    name: escapeHtml(data.customerName),
    store: escapeHtml(data.storeName),
    discount: String(data.discountPercent),
    coupon: escapeHtml(data.couponCode ?? ""),
    deadline: deadline
      ? escapeHtml(
          formatDeadline(
            deadline,
            language,
            customTemplate?.countdownTimezone,
          ),
        )
      : "",
  };

  const headerBannerHtml =
    customTemplate?.headerBannerEnabled && customTemplate.headerBannerText?.trim()
      ? `<tr>
            <td align="center" style="background-color:${customTemplate.headerBannerBackgroundColor ?? colors.primary};padding:12px 20px">
              <p style="margin:0;font-size:14px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${customTemplate.headerBannerTextColor ?? "#ffffff"}">
                ${applyPlaceholders(customTemplate.headerBannerText.trim(), vars)}
              </p>
            </td>
          </tr>`
      : "";

  const greetingHtml = customTemplate?.customGreeting?.trim()
    ? applyPlaceholders(customTemplate.customGreeting.trim(), vars)
    : t.greeting(vars.name);

  const bodyHtml = customTemplate?.customBody?.trim()
    ? applyPlaceholders(customTemplate.customBody.trim(), vars)
    : t.body(data.storeName);

  const buttonHtml = customTemplate?.customButtonText?.trim()
    ? applyPlaceholders(customTemplate.customButtonText.trim(), vars)
    : t.button(data.discountPercent);

  const bannerHtml = customTemplate?.customBannerText?.trim()
    ? applyPlaceholders(customTemplate.customBannerText.trim(), vars)
    : t.discountBanner(data.discountPercent);

  const footerHtml = customTemplate?.customFooterText?.trim()
    ? applyPlaceholders(customTemplate.customFooterText.trim(), vars)
    : t.footer(data.storeName);

  // Com cronômetro, o prazo exato substitui o aviso genérico de 48h
  const validNoteHtml = deadline
    ? COUNTDOWN_TRANSLATIONS[resolveLanguage(language)].endsAt(
        formatDeadline(
          deadline,
          language,
          customTemplate?.countdownTimezone,
        ),
      )
    : t.validNote;

  return `<!DOCTYPE html>
<html lang="${resolveLanguage(language)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
</head>
<body style="margin:0;padding:0;background-color:${colors.background};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
    style="background-color:${colors.background};padding:40px 16px;min-width:320px">
    <tr>
      <td align="center" valign="top">

        <!-- Card -->
        <table role="presentation" width="580" cellpadding="0" cellspacing="0" border="0"
          style="max-width:580px;width:100%;background-color:#ffffff;border-radius:6px;
                 border:1px solid ${colors.border};overflow:hidden">

          <!-- Top accent bar -->
          <tr>
            <td style="height:4px;background-color:${colors.primary};font-size:0;line-height:0">&nbsp;</td>
          </tr>

          <!-- Campaign banner -->
          ${headerBannerHtml}

          <!-- Greeting + body -->
          <tr>
            <td style="padding:36px 48px 24px 48px">
              <p style="margin:0 0 16px;font-size:22px;font-weight:700;color:${colors.text};line-height:1.3">
                ${greetingHtml}
              </p>
              <p style="margin:0 0 28px;font-size:15px;line-height:1.7;color:#374151">
                ${bodyHtml}
              </p>

              <!-- Countdown -->
              ${countdownHtml}

              <!-- Cart title -->
              <p style="margin:0 0 12px;font-size:12px;font-weight:600;color:#6b7280;text-transform:uppercase;letter-spacing:0.06em">
                ${t.cartTitle}
              </p>

              <!-- Items -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                style="border:1px solid ${colors.border};border-radius:6px;padding:16px 16px 2px 16px;margin-bottom:20px">
                ${itemsHtml}
                <!-- Total row -->
                <tr>
                  <td style="border-top:1px solid ${colors.border};padding-top:12px;padding-bottom:14px">
                    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                      <tr>
                        <td style="font-size:14px;font-weight:600;color:${colors.text}">${t.totalLabel}</td>
                        <td align="right" style="font-size:15px;font-weight:700;color:${colors.text}">
                          ${data.currency} ${totalFormatted}
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Discount banner -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                style="margin-bottom:24px">
                <tr>
                  <td style="background-color:${colors.bannerBg};border:1px solid ${colors.bannerBorder};border-radius:6px;padding:12px 16px;text-align:center">
                    <p style="margin:0;font-size:14px;color:${colors.bannerText}">
                      ${bannerHtml}
                    </p>
                    <p style="margin:4px 0 0;font-size:12px;color:${colors.bannerText}">${escapeHtml(validNoteHtml)}</p>
                  </td>
                </tr>
              </table>

              <!-- CTA Button -->
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
                style="margin-bottom:8px">
                <tr>
                  <td align="center">
                    <a href="${data.checkoutUrl}"
                      style="display:inline-block;background-color:${colors.buttonBg};color:${colors.buttonText};font-size:15px;font-weight:600;
                             padding:14px 32px;border-radius:${colors.buttonRadius};text-decoration:none;letter-spacing:0.01em;
                             mso-padding-alt:14px 32px">
                      ${buttonHtml}
                    </a>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td style="padding:16px 48px 24px 48px;border-top:1px solid ${colors.border};background-color:${colors.footerBg}">
              <p style="margin:0;font-size:12px;color:${colors.footerText};line-height:1.5">
                ${footerHtml}
              </p>
            </td>
          </tr>

        </table>
        <!-- /Card -->

      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderEmailHtml(
  text: string,
  storeName: string,
  config?: Partial<ReplyTemplateConfig>,
  logoUrl?: string | null,
): string {
  const c = { ...REPLY_DEFAULTS, ...config };

  const paragraphs = text
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const bodyHtml = paragraphs
    .map((block) => {
      const lines = block.split("\n").map(parseInline).join("<br>");
      return `<p style="margin:0 0 20px;font-size:15px;line-height:1.7;color:${escapeHtml(c.textColor)}">${lines}</p>`;
    })
    .join("");

  const logoBlock =
    c.showLogo && logoUrl
      ? `<tr>
            <td style="padding:24px 48px 0 48px">
              <img src="${escapeHtml(logoUrl)}" alt="${escapeHtml(storeName)}" style="max-height:40px;max-width:160px;object-fit:contain;display:block" />
            </td>
          </tr>`
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
</head>
<body style="margin:0;padding:0;background-color:${escapeHtml(c.backgroundColor)};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"
    style="background-color:${escapeHtml(c.backgroundColor)};padding:40px 16px;min-width:320px">
    <tr>
      <td align="center" valign="top">

        <!-- Card -->
        <table role="presentation" width="580" cellpadding="0" cellspacing="0" border="0"
          style="max-width:580px;width:100%;background-color:#ffffff;border-radius:6px;
                 border:1px solid ${escapeHtml(c.borderColor)};overflow:hidden">

          <!-- Top accent bar -->
          <tr>
            <td style="height:4px;background-color:${escapeHtml(c.primaryColor)};font-size:0;line-height:0">&nbsp;</td>
          </tr>

          ${logoBlock}

          <!-- Body -->
          <tr>
            <td style="padding:40px 48px 24px 48px">
              ${bodyHtml}
            </td>
          </tr>

          <!-- Divider + footer -->
          <tr>
            <td style="padding:16px 48px 24px 48px;border-top:1px solid ${escapeHtml(c.borderColor)};background-color:${escapeHtml(c.footerBackgroundColor)}">
              <p style="margin:0;font-size:12px;color:${escapeHtml(c.footerTextColor)};line-height:1.5">
                ${escapeHtml(storeName)}
              </p>
            </td>
          </tr>

        </table>
        <!-- /Card -->

      </td>
    </tr>
  </table>
</body>
</html>`;
}
