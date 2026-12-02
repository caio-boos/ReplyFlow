export type EmailStatus =
  | "pending"
  | "processing"
  | "sent"
  | "failed"
  | "cancelled";

export interface EmailAttachment {
  filename: string;
  contentType: string;
  url: string;
}

export interface EmailDoc {
  id: string;
  accountId: string;
  accountEmail: string;
  customerId: string;
  messageId: string;
  inReplyTo: string | null;
  references: string[];
  from: string;
  fromName: string;
  to: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  receivedAt: { seconds: number; nanoseconds: number };
  scheduledReplyAt: { seconds: number; nanoseconds: number };
  status: EmailStatus;
  aiResponse: string | null;
  sentAt: { seconds: number; nanoseconds: number } | null;
  error: string | null;
  attachments?: EmailAttachment[];
  chargebackRisk?: boolean;
  orderValue?: number | null;
  remarketing?: boolean;
  remarketingId?: string | null;
  classifyConfidence?: "high" | "medium" | "low";
}

export interface RemarketingTemplateConfig {
  // Cores
  primaryColor: string;
  accentColor: string;
  backgroundColor: string;
  textColor: string;
  borderColor: string;

  // Botão
  buttonColor: string;
  buttonTextColor: string;
  buttonBorderRadius: string;

  // Banner de desconto
  bannerBackgroundColor: string;
  bannerBorderColor: string;
  bannerTextColor: string;

  // Footer
  footerBackgroundColor: string;
  footerTextColor: string;

  // Textos customizados (opcional - usa defaults se vazio)
  // Placeholders: {{name}}, {{store}}, {{discount}}, {{coupon}}, {{deadline}}
  customGreeting?: string; // Ex: "Olá {{name}}, tudo bem?"
  customBody?: string; // Ex: "Vimos que você deixou algo no carrinho..."
  customButtonText?: string; // Ex: "Aproveitar desconto de {{discount}}%"
  customSubject?: string; // Ex: "BLACK FRIDAY: {{discount}}% só até meia-noite"
  customBannerText?: string; // Substitui o texto do banner de desconto
  customFooterText?: string; // Substitui o texto do rodapé

  // Idioma dos textos do e-mail (ex.: "pt", "en"); vazio = idioma da loja
  language?: string;

  // Campanha sazonal (Black Friday, Dia das Mães, ...)
  campaignId?: CampaignPresetId | string;

  // Faixa de campanha no topo do email
  headerBannerEnabled?: boolean;
  headerBannerText?: string; // Ex: "🖤 BLACK FRIDAY — até 70% OFF"
  headerBannerBackgroundColor?: string;
  headerBannerTextColor?: string;

  // Cronômetro de urgência (renderizado estático no momento do envio)
  countdownEnabled?: boolean;
  countdownMode?: CountdownMode;
  countdownHours?: number; // usado quando countdownMode === "hours"
  countdownDeadline?: string; // ISO — usado quando countdownMode === "fixedDate"
  countdownTimezone?: string; // IANA, usado em "endOfDay"/"fixedDate"
  countdownLabel?: string; // Ex: "A oferta termina em"
  countdownBackgroundColor?: string;
  countdownTextColor?: string;
  countdownBoxColor?: string;
  countdownBoxTextColor?: string;

  // Produtos
  showProductImages?: boolean; // default: true
}

/** Como o prazo do cronômetro é calculado no momento do envio. */
export type CountdownMode = "endOfDay" | "hours" | "fixedDate";

export type CampaignPresetId =
  | "none"
  | "blackFriday"
  | "cyberMonday"
  | "christmas"
  | "newYear"
  | "womensDay"
  | "mothersDay"
  | "fathersDay"
  | "valentines"
  | "childrensDay"
  | "lastChance";

export type TemplateType = "reply" | "remarketing";

export interface TemplateLibraryItem {
  id: string;
  accountId: string;
  type: TemplateType;
  name: string;
  isActive: boolean;
  createdAt: { seconds: number; nanoseconds: number };
  config: ReplyTemplateConfig | RemarketingTemplateConfig;
}

export interface ReplyTemplateConfig {
  primaryColor: string; // barra topo do email
  backgroundColor: string; // fundo externo
  borderColor: string; // borda do card
  textColor: string; // corpo do texto
  footerBackgroundColor: string;
  footerTextColor: string;
  showLogo: boolean; // exibe logo da conta (account.logoUrl)
}

export interface AccountDoc {
  id: string;
  label: string;
  provider: "godaddy" | "hostinger" | "other";
  email: string;
  imapHost: string;
  imapPort: number;
  smtpHost: string;
  smtpPort: number;
  encryptedPassword: string;
  lastUid: number;
  active: boolean;
  shopifyDomain?: string | null;
  shopifyClientId?: string | null;
  shopifyConnected?: boolean;
  trackingUrlTemplate?: string | null;
  systemPrompt?: string | null;
  logoUrl?: string | null;
  replyLanguage?: string;
  pausedReplies?: boolean;
  createdAt: { seconds: number; nanoseconds: number };
}

export interface CustomerDoc {
  id: string;
  name: string;
  emails: string[];
  orderNumbers: string[];
  linkedEmailIds: string[];
  suggestedLinks: Array<{
    incomingEmail: string;
    incomingEmailDocId: string;
    reason: string;
  }>;
  blocked?: boolean;
  pausedReplies?: boolean;
  createdAt: { seconds: number; nanoseconds: number };
  updatedAt: { seconds: number; nanoseconds: number };
}

export interface RemarketingLineItem {
  title: string;
  quantity: number;
  price: number;
  imageUrl?: string | null;
}

export interface RemarketingDoc {
  id: string;
  accountId: string;
  shopDomain: string;
  checkoutId: string;
  customerEmail: string;
  customerName: string;
  cartValue: number;
  currency: string;
  lineItems: RemarketingLineItem[];
  abandonedCheckoutUrl: string;
  couponCode: string;
  sentMessageId: string;
  status: "sent" | "failed" | "replied" | "recovered";
  errorMessage?: string;
  repliedEmailId: string | null;
  recoveredOrderId?: number | null;
  recoveredOrderName?: string | null;
  recoveredOrderTotal?: number | null;
  recoveredCurrency?: string | null;
  recoveredAt?: { seconds: number; nanoseconds: number } | null;
  sentAt: { seconds: number; nanoseconds: number } | null;
  createdAt: { seconds: number; nanoseconds: number };
}

export interface BulkCampaignRecipient {
  email: string;
  name: string;
  orderName: string;
  quantity: number;
  status: "pending" | "sent" | "failed";
  error: string | null;
}

export interface BulkCampaignDoc {
  id: string;
  userId: string;
  accountId: string;
  accountEmail: string;
  shopDomain: string;
  productId: number;
  productTitle: string;
  periodFrom: string;
  periodTo: string;
  onlySubscribed: boolean;
  subject: string;
  body: string;
  total: number;
  cursor: number;
  sentCount: number;
  failedCount: number;
  status: "pending" | "sending" | "completed" | "cancelled";
  recipients: BulkCampaignRecipient[];
  createdAt: { seconds: number; nanoseconds: number };
  updatedAt: { seconds: number; nanoseconds: number };
  completedAt: { seconds: number; nanoseconds: number } | null;
}

export type TaskPriority = "high" | "medium" | "low";

export interface AdvertorialDoc {
  id: string;
  userId: string;
  title: string;
  slug: string;
  html: string;
  customDomain: string | null;
  active: boolean;
  createdAt: { seconds: number; nanoseconds: number };
  updatedAt: { seconds: number; nanoseconds: number };
}

export interface AnnotationDoc {
  id: string;
  accountId: string;
  title: string;
  text: string;
  status: "open" | "done";
  linkedEmailId: string | null;
  linkedTaskId: string | null;
  orderNumber: string | null;
  customerName: string | null;
  customerEmail: string | null;
  createdBy: string;
  createdByEmail: string | null;
  createdAt: { seconds: number; nanoseconds: number };
  updatedAt: { seconds: number; nanoseconds: number } | null;
}

/** Nota do Caderno (Markdown) — compartilhada no workspace. */
export interface NotebookNoteDoc {
  id: string;
  /** Workspace (uid do dono). */
  ownerUid: string;
  title: string;
  content: string;
  createdBy: string;
  createdByEmail: string | null;
  updatedByEmail: string | null;
  createdAt: { seconds: number; nanoseconds: number } | null;
  updatedAt: { seconds: number; nanoseconds: number } | null;
}

export interface TaskDoc {
  id: string;
  emailId: string;
  customerId: string;
  accountId: string;
  accountEmail: string;
  customerName: string;
  emailSubject: string;
  description: string;
  priority: TaskPriority;
  completed: boolean;
  note?: string;
  flags: {
    chargeback_risk?: boolean;
    manual_review?: boolean;
    refund_pending?: boolean;
    photos_received?: boolean;
    carrier_problem?: boolean;
    address_problem?: boolean;
  };
  createdAt: { seconds: number; nanoseconds: number };
}
