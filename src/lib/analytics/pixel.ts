/**
 * Código do "pixel personalizado" (Shopify → Configurações → Eventos de
 * clientes). Roda no checkout, onde o tema (e o tracker.js) não carrega, e
 * registra a chegada ao checkout e a compra na mesma sessão do tracker.
 */
export function pixelSnippet(origin: string): string {
  return `// ReplyFlow — rastreamento de checkout e compras
const RF_ENDPOINT = "${origin}/api/track";

function rfClean(value, max) {
  return String(value == null ? "" : value).replace(/[^A-Za-z0-9_-]/g, "").slice(0, max);
}

function rfRandom() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
}

async function rfSend(event, outcome, checkout, ctx) {
  try {
    let sid = await browser.localStorage.getItem("pd_sid");
    if (!sid || !/^[A-Za-z0-9_-]{8,64}$/.test(sid)) sid = "px_" + rfRandom();
    let attr = {};
    try { attr = JSON.parse((await browser.localStorage.getItem("pd_attr")) || "{}") || {}; } catch (e) {}
    const entryAdv = await browser.localStorage.getItem("pd_entry_adv");
    const ua = (ctx.navigator && ctx.navigator.userAgent) || "";
    const screen = ctx.window && ctx.window.screen;
    const token = rfClean(checkout.token, 56) || rfClean(checkout.order && checkout.order.id, 56) || rfRandom();
    const total = checkout.totalPrice || {};
    const body = {
      event: event,
      visit_id: "chk_" + token,
      session_id: sid,
      shop: (init.data.shop && init.data.shop.myshopifyDomain) || ctx.document.location.hostname,
      page_type: "checkout",
      path: "/checkout",
      page_title: "Checkout",
      referrer: ctx.document.referrer || "",
      device: /Mobi|Android|iPhone|iPad|iPod/i.test(ua) ? "mobile" : "desktop",
      in_app_browser: /Instagram/i.test(ua) ? "instagram" : /FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua) ? "facebook" : /musical_ly|BytedanceWebview|TikTok|trill_/i.test(ua) ? "tiktok" : /\\bLine\\//i.test(ua) ? "line" : "browser",
      screen: screen ? screen.width + "x" + screen.height : "",
      utm_source: attr.utm_source || null,
      utm_medium: attr.utm_medium || null,
      utm_campaign: attr.utm_campaign || null,
      utm_content: attr.utm_content || null,
      utm_term: attr.utm_term || null,
      click_id: attr.click_id || null,
      entry_adv: entryAdv || null,
      outcome: outcome,
      max_scroll: 0,
      order_id: checkout.order && checkout.order.id ? String(checkout.order.id) : null,
      revenue: Number(total.amount) || 0,
      currency: total.currencyCode || checkout.currencyCode || null,
    };
    await fetch(RF_ENDPOINT, {
      method: "POST",
      body: JSON.stringify(body),
      keepalive: true,
      headers: { "Content-Type": "text/plain" },
    });
  } catch (e) {}
}

analytics.subscribe("checkout_started", (event) => {
  rfSend("checkout_started", "checkout", event.data.checkout, event.context);
});

analytics.subscribe("checkout_completed", (event) => {
  rfSend("purchase", "purchase", event.data.checkout, event.context);
});
`;
}
