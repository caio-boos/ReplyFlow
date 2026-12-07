/*! ReplyFlow funnel tracker — https://reply.picdev.com.br/tracker.js */
(function () {
  "use strict";
  try {
    if (window.__pdTracker) return;
    window.__pdTracker = true;
  } catch {
    return;
  }

  var SID_KEY = "pd_sid";
  var SID_SEEN_KEY = "pd_sid_seen";
  var ATTR_KEY = "pd_attr";
  var ENTRY_KEY = "pd_entry_adv";
  var SESSION_IDLE_MS = 30 * 60 * 1000;
  var ACTIVE_WINDOW_MS = 15000;
  var MILESTONES = [10, 25, 50, 75, 90, 100];
  var RANK = { reading: 0, abandoned: 1, adv_to_product: 2, add_to_cart: 3, checkout: 4 };
  var MAX_ACTIONS = 40;
  var MAX_BLOCKS = 80;
  var BOT_UA = /bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|prerender|phantomjs|puppeteer|playwright|selenium|preview|scanner|python-requests|curl\//i;

  function safe(fn) {
    return function () {
      try {
        return fn.apply(this, arguments);
      } catch {
        /* nunca quebrar a loja */
      }
    };
  }

  function txt(value, max) {
    return String(value == null ? "" : value)
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, max);
  }

  function rid() {
    try {
      if (window.crypto && window.crypto.getRandomValues) {
        var a = new Uint8Array(16);
        window.crypto.getRandomValues(a);
        var s = "";
        for (var i = 0; i < a.length; i++) s += ("0" + a[i].toString(16)).slice(-2);
        return s;
      }
    } catch {}
    return (Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)).slice(0, 32);
  }

  function store(key, value) {
    try {
      if (value === undefined) return window.localStorage.getItem(key);
      if (value === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, value);
    } catch {}
    return null;
  }

  // ─── Script / endpoint ────────────────────────────────────────────────────
  var script =
    document.currentScript ||
    (function () {
      var list = document.querySelectorAll('script[src*="tracker.js"]');
      return list[list.length - 1] || null;
    })();
  var scriptAttr = function (name) {
    return script && script.getAttribute ? script.getAttribute(name) : null;
  };
  var endpoint = scriptAttr("data-endpoint");
  if (!endpoint) {
    try {
      endpoint = new URL("/api/track", script && script.src ? script.src : "https://reply.picdev.com.br").href;
    } catch {
      endpoint = "https://reply.picdev.com.br/api/track";
    }
  }

  // ─── Tipo de página ───────────────────────────────────────────────────────
  var path = location.pathname.replace(/\/{2,}/g, "/");
  if (path.length > 1) path = path.replace(/\/+$/, "");
  var pageType = (function () {
    var forced = scriptAttr("data-type");
    if (forced === "adv" || forced === "product" || forced === "cart") return forced;
    var meta = "";
    try {
      meta = String(window.ShopifyAnalytics.meta.page.pageType || "").toLowerCase();
    } catch {}
    if (meta === "product") return "product";
    if (meta === "cart") return "cart";
    if (meta === "page") return "adv";
    if (/\/pages\//.test(path)) return "adv";
    if (/\/products\//.test(path)) return "product";
    if (/\/cart$/.test(path)) return "cart";
    return null;
  })();
  if (!pageType) return;

  // Robôs declarados (navegadores automatizados, crawlers, scanners de link).
  try {
    if (navigator.webdriver || BOT_UA.test(navigator.userAgent || "")) return;
  } catch {}

  // ─── Sessão e atribuição ──────────────────────────────────────────────────
  var now = Date.now();
  var sessionId = store(SID_KEY);
  var lastSeen = Number(store(SID_SEEN_KEY) || 0);
  if (!sessionId || !/^[A-Za-z0-9_-]{8,64}$/.test(sessionId) || now - lastSeen > SESSION_IDLE_MS) {
    sessionId = rid();
    store(SID_KEY, sessionId);
    store(ENTRY_KEY, null);
  }
  store(SID_SEEN_KEY, String(now));
  var visitId = rid();

  var params;
  try {
    params = new URLSearchParams(location.search);
  } catch {
    params = { get: function () { return null; } };
  }
  var attribution = null;
  try {
    attribution = JSON.parse(store(ATTR_KEY) || "null");
  } catch {}
  var clickKey = params.get("fbclid") ? "fbclid" : params.get("ttclid") ? "ttclid" : params.get("gclid") ? "gclid" : null;
  if (params.get("utm_source") || params.get("utm_campaign") || params.get("utm_content") || clickKey) {
    attribution = {
      utm_source: txt(params.get("utm_source"), 150) || null,
      utm_medium: txt(params.get("utm_medium"), 150) || null,
      utm_campaign: txt(params.get("utm_campaign"), 255) || null,
      utm_content: txt(params.get("utm_content"), 255) || null,
      utm_term: txt(params.get("utm_term"), 255) || null,
      click_id: clickKey ? txt(clickKey + ":" + params.get(clickKey), 255) : null,
    };
    store(ATTR_KEY, JSON.stringify(attribution));
  }
  attribution = attribution || {};

  if (pageType === "adv") store(ENTRY_KEY, path);
  var entryAdv = store(ENTRY_KEY) || null;

  // ─── Dispositivo / WebView ────────────────────────────────────────────────
  var ua = navigator.userAgent || "";
  var device =
    /Mobi|Android|iPhone|iPad|iPod/i.test(ua) || (navigator.maxTouchPoints > 1 && window.innerWidth < 1024)
      ? "mobile"
      : "desktop";
  var inApp = /Instagram/i.test(ua)
    ? "instagram"
    : /FBAN|FBAV|FB_IAB|FBIOS|FB4A/i.test(ua)
      ? "facebook"
      : /musical_ly|BytedanceWebview|TikTok|trill_/i.test(ua)
        ? "tiktok"
        : /\bLine\//i.test(ua)
          ? "line"
          : "browser";
  var shop = "";
  try {
    shop = (window.Shopify && window.Shopify.shop) || "";
  } catch {}
  shop = txt(shop || location.hostname, 150);

  // ─── Estado da visita ─────────────────────────────────────────────────────
  var state = {
    outcome: "reading",
    maxScroll: 0,
    reached: {},
    lastBlock: "",
    blocksSeen: [],
    blockTimes: {},
    actions: [],
    activeSec: 0,
  };
  var startedAt = now;
  // Só começa a contar tempo ativo após a primeira interação real.
  var lastInteraction = 0;
  var engaged = false;
  var currentStep = null;

  // ─── Blocos ───────────────────────────────────────────────────────────────
  var EXCLUDE = "header, footer, nav, [role='dialog'], [aria-modal='true']";
  var HEADINGS = "main h1, main h2, main h3, article h1, article h2, article h3, .shopify-section h1, .shopify-section h2, .shopify-section h3";

  function visible(el) {
    if (!el || !el.getClientRects || !el.getClientRects().length) return false;
    var cs = window.getComputedStyle(el);
    return cs.visibility !== "hidden" && cs.display !== "none";
  }

  function excluded(el) {
    return !!(el.closest && el.closest(EXCLUDE));
  }

  function headingText(root) {
    var h = root.querySelector("h1, h2");
    return h ? txt(h.textContent, 80) : "";
  }

  function readingLine() {
    return window.innerHeight * 0.55;
  }

  function stepBlock() {
    var steps = document.querySelectorAll("[data-step]");
    var best = null;
    var line = readingLine();
    for (var i = 0; i < steps.length; i++) {
      var el = steps[i];
      if (!visible(el) || excluded(el)) continue;
      var r = el.getBoundingClientRect();
      if (r.height === 0) continue;
      if (!best || (r.top <= line && r.bottom >= line)) best = el;
    }
    if (!best) return null;
    var id = txt(best.getAttribute("data-step"), 40) || "?";
    var title = headingText(best);
    return { id: id, label: "Step:" + id + (title ? " | " + title : "") };
  }

  var blockCache = null;
  var blockCacheAt = 0;

  function listBlocks() {
    // O DOM muda pouco; reescanear a cada 2s basta para conteúdo carregado depois.
    if (blockCache && Date.now() - blockCacheAt < 2000) return blockCache;
    blockCacheAt = Date.now();
    blockCache = scanBlocks();
    return blockCache;
  }

  function scanBlocks() {
    var nodes = document.querySelectorAll("[data-track], " + HEADINGS);
    var out = [];
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (excluded(el) || !visible(el)) continue;
      var tracked = el.hasAttribute("data-track");
      // Títulos dentro de um bloco [data-track] pertencem a ele.
      if (!tracked && el.parentElement && el.parentElement.closest("[data-track]")) continue;
      var name = tracked ? txt(el.getAttribute("data-track"), 120) : txt(el.textContent, 120);
      if (!name) continue;
      out.push({ el: el, name: name });
    }
    return out;
  }

  function pad(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function currentBlock() {
    var step = stepBlock();
    if (step) return step.label;
    var blocks = listBlocks();
    if (!blocks.length) return "";
    var line = readingLine();
    var idx = -1;
    for (var i = 0; i < blocks.length; i++) {
      if (blocks[i].el.getBoundingClientRect().top <= line) idx = i;
      else break;
    }
    if (idx < 0) return "00 | Top";
    return pad(idx + 1) + " | " + blocks[idx].name;
  }

  function seeBlock(label) {
    if (!label) return;
    state.lastBlock = label;
    if (state.blocksSeen.indexOf(label) < 0 && state.blocksSeen.length < MAX_BLOCKS) {
      state.blocksSeen.push(label);
    }
  }

  // ─── Envio ────────────────────────────────────────────────────────────────
  function payload(event, outcome) {
    var p = {
      event: event,
      visit_id: visitId,
      session_id: sessionId,
      shop: shop,
      page_type: pageType,
      path: path,
      page_title: txt(document.title, 160),
      referrer: txt(document.referrer, 255),
      device: device,
      in_app_browser: inApp,
      screen: (window.screen ? window.screen.width + "x" + window.screen.height : ""),
      utm_source: attribution.utm_source || null,
      utm_medium: attribution.utm_medium || null,
      utm_campaign: attribution.utm_campaign || null,
      utm_content: attribution.utm_content || null,
      utm_term: attribution.utm_term || null,
      click_id: attribution.click_id || null,
      entry_adv: entryAdv,
      outcome: outcome || state.outcome,
      max_scroll: state.maxScroll,
      last_block: state.lastBlock,
      blocks_seen: state.blocksSeen,
      block_times: state.blockTimes,
      actions: state.actions,
      active_sec: state.activeSec,
      total_sec: Math.round((Date.now() - startedAt) / 1000),
    };
    for (var i = 0; i < MILESTONES.length; i++) {
      p["reached_" + MILESTONES[i]] = !!state.reached[MILESTONES[i]];
    }
    return p;
  }

  var send = safe(function (event, outcome) {
    // Nada é enviado antes da primeira interação humana (filtra scanners de link
    // de e-mail que abrem a página num navegador real, mas nunca interagem).
    if (!engaged) return;
    store(SID_SEEN_KEY, String(Date.now()));
    var json = JSON.stringify(payload(event, outcome));
    var ok = false;
    try {
      if (navigator.sendBeacon) {
        ok = navigator.sendBeacon(endpoint, new Blob([json], { type: "text/plain" }));
      }
    } catch {}
    if (!ok && window.fetch) {
      originalFetch.call(window, endpoint, {
        method: "POST",
        body: json,
        keepalive: true,
        credentials: "omit",
        headers: { "Content-Type": "text/plain" },
      })["catch"](function () {});
    }
  });

  function addAction(type, label) {
    var a = {
      t: Math.round((Date.now() - startedAt) / 1000),
      type: type,
      label: txt(label, 120),
      block: state.lastBlock,
    };
    var last = state.actions[state.actions.length - 1];
    // Mesma ação repetida em sequência rápida (ex.: submit + fetch do tema).
    if (last && last.type === a.type && last.label === a.label && a.t - last.t <= 2) return;
    state.actions.push(a);
    if (state.actions.length > MAX_ACTIONS) state.actions.shift();
  }

  function convert(outcome, label) {
    addAction(outcome, label || "");
    if (RANK[outcome] > RANK[state.outcome]) {
      state.outcome = outcome;
      send(outcome);
    }
  }

  // ─── Scroll / tempo ativo ─────────────────────────────────────────────────
  function scrollPercent() {
    var doc = document.documentElement;
    var height = Math.max(doc.scrollHeight, document.body ? document.body.scrollHeight : 0);
    if (!height) return 0;
    var y = window.pageYOffset || doc.scrollTop || 0;
    return Math.min(100, Math.max(0, Math.round(((y + window.innerHeight) / height) * 100)));
  }

  var onScroll = safe(function () {
    if (engaged) lastInteraction = Date.now();
    var pct = scrollPercent();
    if (pct > state.maxScroll) state.maxScroll = pct;
    var hit = false;
    for (var i = 0; i < MILESTONES.length; i++) {
      var m = MILESTONES[i];
      if (state.maxScroll >= m && !state.reached[m]) {
        state.reached[m] = true;
        hit = true;
      }
    }
    seeBlock(currentBlock());
    if (hit) send("scroll_milestone");
  });

  var scrollTimer = null;
  window.addEventListener(
    "scroll",
    function () {
      if (scrollTimer) return;
      scrollTimer = setTimeout(function () {
        scrollTimer = null;
        onScroll();
      }, 250);
    },
    { passive: true },
  );

  // Rolagem não conta como interação: pode ser feita por script (robôs).
  var touch = safe(function (e) {
    if (e && e.isTrusted === false) return;
    lastInteraction = Date.now();
    if (!engaged) {
      engaged = true;
      send("page_enter");
    }
  });
  ["mousemove", "mousedown", "pointerdown", "touchstart", "keydown", "wheel", "click"].forEach(function (ev) {
    window.addEventListener(ev, touch, { passive: true, capture: true });
  });

  setInterval(
    safe(function () {
      if (!engaged || document.visibilityState !== "visible") return;
      if (Date.now() - lastInteraction > ACTIVE_WINDOW_MS) return;
      state.activeSec += 1;
      var block = currentBlock();
      seeBlock(block);
      if (block) state.blockTimes[block] = (state.blockTimes[block] || 0) + 1;

      var step = stepBlock();
      var stepId = step ? step.id : null;
      if (stepId !== currentStep) {
        var previous = currentStep;
        currentStep = stepId;
        if (previous !== null && stepId !== null) {
          addAction("step_change", previous + " → " + stepId);
          send("step_change");
        }
      }
    }),
    1000,
  );

  // ─── Add to cart / checkout ───────────────────────────────────────────────
  function urlOf(input) {
    try {
      if (typeof input === "string") return input;
      if (input && input.url) return String(input.url);
      return String(input || "");
    } catch {
      return "";
    }
  }

  var originalFetch = window.fetch;
  if (originalFetch) {
    window.fetch = function (input) {
      var result = originalFetch.apply(window, arguments);
      try {
        if (/\/cart\/add/.test(urlOf(input))) {
          result.then(
            safe(function (res) {
              if (res && res.ok) convert("add_to_cart", "fetch /cart/add");
            }),
            function () {},
          );
        }
      } catch {}
      return result;
    };
  }

  try {
    var xhrOpen = XMLHttpRequest.prototype.open;
    XMLHttpRequest.prototype.open = function (method, url) {
      try {
        if (/\/cart\/add/.test(urlOf(url))) {
          this.addEventListener(
            "load",
            safe(function () {
              if (this.status >= 200 && this.status < 400) convert("add_to_cart", "xhr /cart/add");
            }),
          );
        }
      } catch {}
      return xhrOpen.apply(this, arguments);
    };
  } catch {}

  document.addEventListener(
    "submit",
    safe(function (e) {
      var form = e.target;
      var action = (form && form.getAttribute && form.getAttribute("action")) || "";
      if (/\/cart\/add/.test(action)) convert("add_to_cart", "form /cart/add");
      else if (/\/checkout/.test(action) || (e.submitter && e.submitter.name === "checkout")) convert("checkout", "form checkout");
    }),
    true,
  );

  function label(el) {
    return txt(
      (el.getAttribute && (el.getAttribute("data-track-cta") || el.getAttribute("aria-label"))) ||
        el.textContent ||
        el.value ||
        "",
      120,
    );
  }

  var PURCHASE_AREA =
    "form[action*='/cart/add'], product-form, variant-radios, variant-selects, [class*='product-form'], [class*='bundle'], [class*='kaching'], [id*='product-form'], [data-product-form]";

  document.addEventListener(
    "click",
    safe(function (e) {
      var t = e.target;
      if (!t || !t.closest) return;

      var checkout = t.closest("a[href*='/checkout'], button[name='checkout'], input[name='checkout'], .shopify-payment-button button, .shopify-payment-button [role='button']");
      if (checkout) {
        convert("checkout", label(checkout) || "checkout");
        return;
      }

      if (pageType === "adv") {
        var cta = t.closest("[data-track-cta], a[href*='/products/']");
        if (cta) {
          convert("adv_to_product", label(cta) || cta.getAttribute("href") || "cta");
          return;
        }
      }

      var summary = t.closest("details > summary");
      if (summary) {
        addAction("faq", label(summary));
        return;
      }
      var toggle = t.closest("[aria-expanded]");
      if (toggle && !excluded(toggle)) {
        addAction("toggle", label(toggle));
        return;
      }
      var button = t.closest("button, a, [role='button']");
      if (button && !excluded(button) && button.closest(PURCHASE_AREA)) {
        addAction("click", label(button));
      }
    }),
    true,
  );

  document.addEventListener(
    "change",
    safe(function (e) {
      var t = e.target;
      if (!t || t.type !== "radio" || !t.closest || !t.closest(PURCHASE_AREA)) return;
      var lbl = (t.id && document.querySelector("label[for='" + (window.CSS && CSS.escape ? CSS.escape(t.id) : t.id) + "']")) || t.closest("label");
      addAction("option", (lbl ? label(lbl) : "") || txt(t.value, 120));
    }),
    true,
  );

  // ─── Entrada / saída ──────────────────────────────────────────────────────
  var lastExitAt = 0;
  function exit() {
    if (!engaged) return;
    // visibilitychange(hidden) e pagehide costumam disparar juntos na saída.
    if (Date.now() - lastExitAt < 1000) return;
    lastExitAt = Date.now();
    send("page_exit", state.outcome === "reading" ? "abandoned" : state.outcome);
  }

  document.addEventListener(
    "visibilitychange",
    safe(function () {
      if (document.visibilityState === "hidden") exit();
      else if (engaged) lastInteraction = Date.now();
    }),
  );
  window.addEventListener("pagehide", safe(exit));

  // Estado inicial (scroll/bloco na carga). O envio só acontece na 1ª interação.
  var prepare = safe(function () {
    state.maxScroll = scrollPercent();
    for (var i = 0; i < MILESTONES.length; i++) {
      if (state.maxScroll >= MILESTONES[i]) state.reached[MILESTONES[i]] = true;
    }
    seeBlock(currentBlock());
    var step = stepBlock();
    currentStep = step ? step.id : null;
  });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", prepare);
  else prepare();
})();
