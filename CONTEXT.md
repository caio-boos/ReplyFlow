# ReplyFlow — Project Context

## What is ReplyFlow?

ReplyFlow is an **AI-powered email auto-reply SaaS** built for e-commerce businesses. It automatically reads incoming customer support emails, generates contextual responses using GPT-4o, and sends replies — with zero manual intervention for the majority of cases. The primary business goal is to **reduce chargebacks, automate tier-1 support, and escalate only truly complex cases to human review**.

The system is designed especially for e-commerce stores (dropshipping, fashion, etc.) that receive high volumes of complaints about product quality, delivery delays, and refund/chargeback threats.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16.2.6 (App Router, TypeScript) |
| UI | React 19 + Tailwind CSS v4 |
| Database | Firebase Firestore (via Admin SDK on server) |
| AI | OpenAI GPT-4o (`openai` SDK v6) |
| Email Inbound | ImapFlow (IMAP) |
| Email Outbound | Nodemailer (SMTP) |
| Auth | JWT via `jose` (HS256, cookie-based, 8h session) |
| Encryption | AES-256-GCM (Node.js `crypto` module) |
| Deployment | Vercel (with native Cron Jobs) |

---

## Architecture Overview

### Data Flow

```
Vercel Cron (every 2 min)
    → /api/cron/fetch-emails
        → IMAP: fetch new emails per active account
        → Spam filter (headers-based)
        → AI classification (ignore / alert / normal)
        → Customer match/create (Firestore)
        → Save EmailDoc (status: "pending", reply scheduled in 10 min)

Vercel Cron (every 1 min)
    → /api/cron/process-replies
        → Query: emails where status="pending" AND scheduledReplyAt <= now
        → Fetch customer history + Shopify order data
        → GPT-4o generates reply
        → SMTP sends email
        → Update EmailDoc (status: "sent")
        → Extract AI flags → create TaskDoc if human action needed
```

### Firestore Collections

| Collection | Purpose |
|---|---|
| `accounts` | Email account configs (IMAP/SMTP), encrypted credentials, optional Shopify integration |
| `emails` | All inbound emails with full lifecycle status tracking |
| `customers` | Deduplicated customer profiles linked to emails |
| `tasks` | Human-action tasks created by AI when manual review is needed |
| `config/context` | The editable AI system prompt stored as `systemPrompt` field |
| `billing/{ownerUid}` (`billing_test` with test keys) | Workspace subscription state mirrored from Stripe (plan, status, dates, card brand/last4 only) |
| `billing/{ownerUid}/usage/{YYYY-MM}` | Monthly AI reply counter (fair-use display) |
| `stripeEvents/{eventId}` (`stripeEvents_test`) | Webhook idempotency log (processing/processed/failed) |
| `billingFeedback` | Cancellation reasons/comments |
| `page_visits` | Funnel analytics: 1 doc per storefront page visit (id = `visitId`), upserted by `/api/track` |

---

## Core Modules

### `/src/lib/email/imap.ts`
Fetches new emails via IMAP using `ImapFlow`. On first run (lastUid=0) fetches from account creation date; subsequently fetches only emails with UID > lastUid. Runs spam/automated-email filtering before returning results.

### `/src/lib/email/smtp.ts`
Sends replies via SMTP using `nodemailer`. Handles threading headers (`In-Reply-To`, `References`).

### `/src/lib/email/spam-filter.ts`
Header-based filter to drop bulk mail, newsletters, and automated responses before they enter the pipeline. Checks: `List-Unsubscribe`, `Precedence`, `Auto-Submitted`, `X-AutoReply`, no-reply sender addresses.

### `/src/lib/ai/openai.ts`
All AI interactions:
- `classifyEmail()` — Determines if an email should be processed, ignored, or flagged as a critical alert.
- `generateReply()` — Generates a customer support reply using GPT-4o. Injects full customer history, current email, and Shopify order data. Strips quoted reply text from email threads.
- `extractFlags()` — Parses the AI response to extract internal action flags (chargeback_risk, manual_review, refund_pending, photos_received, etc.).

**AI Behavior rules (enforced via system prompt):**
- Always replies in **English** regardless of customer language
- Never reveals it's an AI
- Focuses on chargeback prevention (offer solutions before chargeback is opened)
- Signature always ends with the store name (never a hardcoded agent name)
- When customer accepts an offer, confirms it — does NOT escalate to a higher offer

### `/src/lib/customer/identifier.ts`
Customer deduplication engine:
1. Exact email match
2. Order number match (extracted from email body via regex)
3. Fuzzy name match (Levenshtein distance)
4. Creates new customer if no match found
Also provides `getCustomerEmailHistory()` for building AI context.

### `/src/lib/shopify/client.ts`
Shopify Admin REST API integration (v2024-10). Looks up orders by order number or customer email. Formats order data (fulfillment status, tracking, line items, days in transit) for injection into AI prompt.

### `/src/lib/crypto/encryption.ts`
AES-256-GCM encryption for sensitive stored values (email passwords, Shopify tokens). Key derived from `ENCRYPTION_KEY` env var. Format: `iv:tag:ciphertext` (hex-encoded).

### `/src/lib/auth/session.ts`
JWT session management using `jose`. Cookie name: `rf_session`. 8-hour expiry. Single-user admin system (no user accounts, just one admin login).

### `/src/lib/firebase/admin.ts`
Singleton Firebase Admin SDK initialization. Lazy-initialized Firestore instance.

---

## API Routes

### Cron (protected by `CRON_SECRET` header, not session)
- `GET/POST /api/cron/fetch-emails` — Fetches new emails from all active accounts
- `GET/POST /api/cron/process-replies` — Processes pending emails and sends AI replies

### Auth
- `POST /api/auth/login` — Validates admin credentials, sets JWT cookie
- `POST /api/auth/logout` — Clears session cookie

### Dashboard API (protected by session)
- `GET/POST /api/accounts` — List and create email accounts
- `GET/PUT/DELETE /api/accounts/[id]` — Account management
- `GET/PUT /api/context` — Read/write AI system prompt
- `GET /api/emails` — List emails with filters
- `GET /api/emails/[id]` — Single email detail
- `POST /api/emails/[id]/send` — Manually trigger reply for an email
- `POST /api/emails/[id]/cancel` — Cancel a pending reply
- `GET/POST /api/customers` — Customer list and creation
- `GET/PUT /api/customers/[id]` — Customer detail
- `GET/POST /api/tasks` — Task list and creation
- `GET/PUT /api/tasks/[id]` — Task detail
- `POST /api/admin/trigger` — Dashboard trigger for manually running cron jobs (force mode)
- `POST /api/translate` — Translation helper

### Shopify OAuth
- `GET /api/shopify/install` — Initiates OAuth flow
- `GET /api/shopify/callback` — OAuth callback, stores encrypted token
- `GET /api/shopify/test` — Tests Shopify connection for an account

---

## Dashboard Pages

All pages are under the `(dashboard)` route group with a shared sidebar layout.

| Route | Description |
|---|---|
| `/` | Main email inbox — lists emails grouped by customer, with status badges, real-time countdown to scheduled reply, account/status filters |
| `/tasks` | Human review tasks grouped by customer, sorted by priority (high/medium/low), with flag badges |
| `/context` | Editable AI system prompt (stored in Firestore `config/context`) |
| `/planos` | Plan selection + embedded Stripe Checkout (`/planos/sucesso` confirms) |
| `/perfil` | Account + "Minha assinatura" (plan, dates, card, usage, change/cancel/reactivate, invoices) |
| `/perfil/pagamento` | Failed-payment recovery (update card, retry charge) |
| `/accounts` | Email account management (add/edit/delete accounts, Shopify OAuth) |
| `/customers` | Customer CRM — list and detail views |
| `/analytics` | Funnel & Retention — page reading depth, block drop-off, ADV → Product → Cart journey, visit X-ray |
| `/emails/[id]` | Individual email detail with full thread and AI response preview |

---

## Email Status Lifecycle

```
pending → processing → sent
                     → failed
         cancelled
```

- `pending`: Email saved, waiting for scheduledReplyAt
- `processing`: Being processed by cron (prevents duplicate processing)
- `sent`: Reply successfully sent via SMTP
- `failed`: Error during processing (logged in `error` field)
- `cancelled`: Manually cancelled from dashboard

---

## AI System Prompt / Context

The file `prompt.md` at the root is the **reference template** for the AI system prompt. It defines the customer support workflow used in production. The actual live prompt is stored in Firestore at `config/context.systemPrompt` and is editable via the `/context` dashboard page.

The prompt defines escalation flows for:
- Fake/quality complaints: request photos → 40% refund → 50% → 70% → 100% on chargeback threat
- Delivery issues: tracking info, carrier delays, neighbor delivery
- Chargeback/PayPal disputes: immediate resolution offer
- Address changes: create `manual_review` flag for human team

---

## Task Flags

When the AI detects situations requiring human intervention, it sets flags on `TaskDoc`:

| Flag | Meaning |
|---|---|
| `chargeback_risk` | Customer threatened chargeback/dispute |
| `manual_review` | Needs human decision (address change, special case) |
| `refund_pending` | Refund was promised, needs processing |
| `photos_received` | Customer sent product photos |
| `carrier_problem` | Shipping carrier issue detected |
| `address_problem` | Delivery address issue |

---

## Environment Variables

```env
# OpenAI
OPENAI_API_KEY=

# Firebase Admin
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=

# Auth
JWT_SECRET=                  # min 32 chars
ADMIN_EMAIL=                 # dashboard login email
ADMIN_PASSWORD=              # dashboard login password

# Encryption
ENCRYPTION_KEY=              # 32-byte hex key for AES-256-GCM

# Cron protection
CRON_SECRET=                 # shared secret between Vercel cron and the app

# Shopify (optional)
SHOPIFY_CLIENT_ID=
SHOPIFY_CLIENT_SECRET=

# Stripe billing — see .env.local.example for details.
# Billing is OFF (full access, legacy behavior) until both STRIPE_SECRET_KEY and BILLING_LAUNCH_AT are set.
STRIPE_SECRET_KEY=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=
STRIPE_WEBHOOK_SECRET=
STRIPE_PORTAL_CONFIGURATION_ID=  # optional
STRIPE_LEGACY_COUPON_ID=         # optional
ADMIN_UIDS=                      # comma-separated Firebase UIDs with permanent unlimited access
BILLING_LAUNCH_AT=               # ISO date; accounts created before it are "legacy"
BILLING_LEGACY_ACCESS_DAYS=30
BILLING_GRACE_DAYS=7
BILLING_FIRST_CHARGE_GRACE_DAYS=3
```

---

## Internationalization (i18n)

- **Languages**: English (default), Portuguese, Spanish, French — `src/lib/i18n/config.ts`.
- **No URL prefixes**: the locale lives in the `rf_locale` cookie (set by `POST /api/locale`, public). Logged-in choices are also saved in Firestore `userSettings/{uid}.locale` and re-applied at login on other devices.
- **Dictionaries**: `src/lib/i18n/messages/{en,pt,es,fr}/<namespace>.ts`. `en` is the source; other locales are typed as `Messages["ns"]`, so a missing/extra key fails `tsc`.
- **Namespaces**: public (`common, landing, auth, billing, permissions`) are sent from the root layout; app namespaces (`shell, team, stores, settings, inbox, workspace, compose, marketing, tools`) only from the dashboard layout.
- **API**: client `useT(ns)`, `useFormat()`, `useLocale()`; server `getT(ns)`, `getLocale()`, `createT(locale, ns)` (background jobs use the owner's saved locale). Messages support `{var}`, ICU-style `plural`/`select` and `<tag>` markup via `t.rich`.
- **Not translated by design**: AI prompts, content sent to shoppers (follows the store's `replyLanguage`), stored data values. Stripe Checkout/Portal receive the user's locale; prices stay in USD.
- Language selector: `src/components/i18n/LanguageSwitcher.tsx` (landing, login, register, plans, Settings → Language, Profile → Account).

## Billing (Stripe)

- **Catalog**: `src/lib/billing/plans.ts` is the single source of truth (Starter/Growth/Scale, USD monthly/yearly, features = permission keys, limits). `pnpm stripe:setup` creates Products/Prices (lookup keys `replyflow_<plan>_<monthly|yearly>`), the Customer Portal config and the webhook endpoint from it.
- **Billing is per workspace (owner uid)**. Team members inherit the owner's plan; effective member access = member permissions ∩ plan features.
- **Checkout**: embedded Stripe Checkout (`ui_mode: embedded_page`), cards only, USD only (adaptive pricing off), card required, 30-day trial once per workspace.
- **Sync**: webhooks (`/api/stripe/webhook`) verify the signature, dedupe by `event.id` in `stripeEvents`, then re-read the customer's current subscription from Stripe (`syncCustomer`) — order-independent and idempotent. Checkout return and in-app actions sync immediately too.
- **Access** (`src/lib/billing/entitlements.ts`, pure): `full` (trial, active, cancel scheduled, payment within grace, legacy), `readonly` (payment failed after grace, unpaid, canceled, legacy expired — GET only, automation paused, data kept), `blocked` (never subscribed → `/planos`). Enforced in `src/proxy.ts` (pages + APIs), crons (`fetch-emails`, `process-replies`, `abandoned-checkouts`) and creation limits (`/api/accounts`, `/api/team`).
- **Legacy members**: accounts created before `BILLING_LAUNCH_AT` keep full access until launch + `BILLING_LEGACY_ACCESS_DAYS`; subscribing early sets the trial end to `max(now + 30d, transition end)`. `pnpm billing:migrate` (dry-run; `-- --apply`) pre-creates `billing/{uid}` docs without touching any other data.
- **Admin accounts**: Firebase UIDs listed in `ADMIN_UIDS` get permanent, unlimited access (all features, no limits, automation on) regardless of Stripe state — checked before any Firestore read. Applies to the whole workspace, including invited members. Changing it requires a redeploy.
- **Comp accounts**: set `comp: { reason: "..." }` (optionally `until`) on `billing/{uid}` in Firestore for free full access.

---

## Funnel & Retention analytics

- **Tracker**: `public/tracker.js` (served at `/tracker.js`, headers in `next.config.ts`). Shopify stores embed `<script src="https://reply.picdev.com.br/tracker.js" defer></script>`; it detects ADV (`/pages/`), product and cart pages, maps blocks (`[data-step]` → `[data-track]` → `h1–h3` in `main/article/.shopify-section`), tracks scroll milestones, active time per block, interactions, add-to-cart (fetch/XHR `/cart/add`) and checkout, and sends cumulative state via `sendBeacon` (text/plain). Optional script attributes: `data-type`, `data-endpoint`.
- **Ingestion**: `POST /api/track` (public, CORS `*`, 32KB limit). `src/lib/analytics/visits.ts` sanitizes and merges in a Firestore transaction — order-independent: max for scroll/time, sticky milestones, outcome only moves up (`reading < abandoned < adv_to_product < add_to_cart < checkout`).
- **Bots**: the tracker sends nothing until the first trusted human input (mouse/touch/key/wheel/click — scroll alone doesn't count) and skips `navigator.webdriver`/bot UAs; `/api/track` also drops bot User-Agents. This filters email link scanners (e.g. Klaviyo links opened by headless browsers). `pnpm analytics:cleanup-bots` (dry-run; `-- --apply`) removes legacy scanner visits.
- **Store link**: `Shopify.shop` is matched against `accounts.shopifyDomain` (`src/lib/analytics/shops.ts`) → `accountId`/`ownerId`. Visits from unmatched domains are stored but never shown.
- **Purchases**: the Shopify checkout doesn't load the theme, so a custom pixel (Settings → Customer events; code generated by `src/lib/analytics/pixel.ts`, shown in the "Install script" modal) sends `checkout_started`/`checkout_completed` as a `page_type: "checkout"` visit (`visitId = chk_<checkout token>`) with `orderId`, `revenue`, `currency`, reusing `pd_sid`/`pd_attr`/`pd_entry_adv` from localStorage for attribution. Outcome `purchase` is the top rank.
- **Report**: `GET /api/analytics/report` (`src/lib/analytics/insights.ts`) builds session-based funnels, daily series, advertorial/product/creative/source rankings and automatic highlights (best/worst ADV need ≥ 20 sessions). `GET /api/analytics/export` returns raw visits as CSV; tables export client-side (`src/lib/analytics/csv.ts`, `;` + decimal comma outside English).
- **Dashboard**: `/analytics` page (tabs: Report, Pages, Journey, Sessions) + `GET /api/analytics/{report,pages,page-detail,journey,visits,export}`, gated by the `advertorials` permission and scoped to the user's stores. Aggregation is in memory (`src/lib/analytics/aggregate.ts`) over a capped, date-bounded query; the cap is split evenly across up to 31 time slices (≈1/day) so a high-traffic day can't push older days out of the result.
- **Indexes**: `firestore.indexes.json` (deploy with `firebase deploy --only firestore:indexes`); queries need `page_visits(accountId, createdAt desc)` and `(accountId, path, createdAt desc)`.

---

## Key Design Decisions

1. **Single-user admin system** — No multi-tenancy. One admin login protects all routes.
2. **10-minute reply delay** — Intentional. Avoids instant robot-like responses and allows manual cancellation before sending.
3. **Batch processing (5 emails/cron run)** — Prevents Vercel function timeouts. With 1-minute cron frequency, any backlog drains quickly.
4. **Encrypted credentials in Firestore** — IMAP passwords and Shopify tokens are AES-256-GCM encrypted before storage; the encryption key never leaves the server environment.
5. **Customer deduplication** — One customer profile aggregates all emails across different addresses/order numbers to give the AI full context on repeat contacts.
6. **Shopify is optional per account** — Each account independently can be linked to a Shopify store. Order data enriches AI replies but is non-blocking if unavailable.
7. **All AI replies in English** — Hard-coded rule in the system prompt, cannot be overridden by customer language or store context templates.

---

## Project Conventions

- All server-side code uses **Firebase Admin SDK** (`@/lib/firebase/admin`)
- All client components are marked with `"use client"` — server components are default
- API routes follow **Next.js App Router** conventions (`route.ts` files)
- Tailwind CSS v4 with a dark theme (`bg-gray-950` base, indigo accent)
- TypeScript strict mode; all Firestore documents have typed interfaces in `src/lib/types.ts`
- No ORM — raw Firestore queries throughout
- `pnpm` is the package manager
