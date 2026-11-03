(function () {
  "use strict";

  var script = document.currentScript || document.querySelector("script[data-blueprint-tracker]");
  if (!script) return;

  var site = (script.getAttribute("data-site") || "").toLowerCase().trim();
  if (!/^[a-z0-9][a-z0-9-]{1,100}$/.test(site)) return;

  var endpoint = script.getAttribute("data-endpoint") || new URL("/api/analytics/event", script.src || window.location.href).href;
  var mode = (script.getAttribute("data-consent") || "banner").toLowerCase();
  var consentVersion = script.getAttribute("data-consent-version") || "v2";
  var legacyOwnConsentKey = "bp_analytics_consent_" + site;
  var ownConsentKey = "bp_analytics_consent_" + consentVersion + "_" + site;
  var consentKey = script.getAttribute("data-consent-key") || ownConsentKey;
  var acceptedValues = (script.getAttribute("data-consent-accepted") || "accepted,all,true")
    .split(",")
    .map(function (value) { return value.trim().toLowerCase(); })
    .filter(Boolean);
  var declinedValues = (script.getAttribute("data-consent-declined") || "declined,essential,false")
    .split(",")
    .map(function (value) { return value.trim().toLowerCase(); })
    .filter(Boolean);
  var jsonField = script.getAttribute("data-consent-json-field") || "";
  var privacyUrl = script.getAttribute("data-privacy-url") || "";
  var ignorePaths = (script.getAttribute("data-ignore-paths") || "")
    .split(",")
    .map(function (value) { return value.trim(); })
    .filter(Boolean);
  var started = false;
  var routePatched = false;
  var lastPageKey = "";
  var pageStartedAt = Date.now();
  var sessionTimeoutMs = 30 * 60 * 1000;
  var memorySession = null;
  var scrollThresholds = [25, 50, 75, 100];
  var scrollMarksByPage = {};
  var scrollTimer = null;
  var formStates = typeof WeakMap !== "undefined" ? new WeakMap() : null;
  var performanceState = null;
  var performanceObservers = [];
  var performanceSent = false;
  var errorCount = 0;
  var maxErrorsPerPage = 8;
  var eventTypes = [
    "pageview",
    "cta_click",
    "form_submit",
    "engagement",
    "conversion",
    "scroll_depth",
    "form_start",
    "form_progress",
    "form_abandon",
    "outbound_click",
    "performance",
    "js_error",
    "consent",
  ];

  function readStorage(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function writeStorage(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (_) {
      /* ignored */
    }
  }

  function removeStorage(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (_) {
      /* ignored */
    }
  }

  function randomId(prefix) {
    var bytes = new Uint8Array(16);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return prefix + Array.prototype.map.call(bytes, function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }

  function getOrCreateId(key, prefix) {
    var existing = readStorage(key);
    if (existing) return existing;
    var next = randomId(prefix);
    writeStorage(key, next);
    return next;
  }

  function readSessionItem(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function writeSessionItem(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch (_) {
      /* ignored */
    }
  }

  function parseSession(raw) {
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      if (parsed && typeof parsed.id === "string") return parsed;
    } catch (_) {
      if (/^s_[a-f0-9]{32}$/i.test(raw)) return { id: raw, updated_at: Date.now() };
    }
    return null;
  }

  function getSessionId() {
    var key = "bp_analytics_session_" + site;
    var now = Date.now();
    var state = parseSession(readSessionItem(key)) || memorySession;

    if (state && state.id && now - Number(state.updated_at || 0) <= sessionTimeoutMs) {
      state.updated_at = now;
      memorySession = state;
      writeSessionItem(key, JSON.stringify(state));
      return state.id;
    }

    state = { id: randomId("s_"), updated_at: now };
    memorySession = state;
    writeSessionItem(key, JSON.stringify(state));
    return state.id;
  }

  function getJsonField(value, field) {
    if (!field) return null;
    try {
      var parsed = JSON.parse(value);
      var current = parsed;
      field.split(".").forEach(function (part) {
        if (current && Object.prototype.hasOwnProperty.call(current, part)) {
          current = current[part];
        } else {
          current = undefined;
        }
      });
      if (typeof current === "boolean") return current ? "true" : "false";
      if (current === undefined || current === null) return null;
      return String(current);
    } catch (_) {
      return null;
    }
  }

  function getConsentState() {
    var raw = readStorage(consentKey);
    if (!raw) return "unknown";

    var value = getJsonField(raw, jsonField) || raw;
    value = String(value).trim().toLowerCase();

    if (acceptedValues.indexOf(value) >= 0) return "accepted";
    if (declinedValues.indexOf(value) >= 0) return "declined";
    return "unknown";
  }

  function cssVar(name) {
    return window.getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }

  function normalizeColor(value) {
    value = String(value || "").trim();
    if (!value) return null;
    if (value.indexOf("var(") === 0) return null;
    if (/^#|^rgb|^hsl|^oklch|^color-mix/i.test(value)) return value;
    if (/^-?\d+(\.\d+)?\s+[-\d.]+%\s+[-\d.]+%/.test(value)) return "hsl(" + value.replace(/\s*\/\s*/, " / ") + ")";
    return null;
  }

  function resolveColor(value) {
    var normalized = normalizeColor(value);
    if (!normalized || !document.body) return null;
    var probe = document.createElement("span");
    probe.style.position = "absolute";
    probe.style.visibility = "hidden";
    probe.style.color = normalized;
    document.body.appendChild(probe);
    var color = window.getComputedStyle(probe).color;
    probe.remove();
    return color && color !== "rgba(0, 0, 0, 0)" ? color : normalized;
  }

  function rgb(color) {
    var resolved = resolveColor(color);
    if (!resolved) return null;
    var match = resolved.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
    if (!match) return null;
    return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]) };
  }

  function luminance(color) {
    var parsed = rgb(color);
    if (!parsed) return 0.5;
    function channel(value) {
      value = value / 255;
      return value <= 0.03928 ? value / 12.92 : Math.pow((value + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * channel(parsed.r) + 0.7152 * channel(parsed.g) + 0.0722 * channel(parsed.b);
  }

  function alpha(color, value) {
    var parsed = rgb(color);
    if (!parsed) return color;
    return "rgba(" + parsed.r + ", " + parsed.g + ", " + parsed.b + ", " + value + ")";
  }

  function isTransparent(color) {
    return !color || color === "transparent" || color === "rgba(0, 0, 0, 0)";
  }

  function usefulAccent(color) {
    var parsed = rgb(color);
    if (!parsed) return false;
    var max = Math.max(parsed.r, parsed.g, parsed.b);
    var min = Math.min(parsed.r, parsed.g, parsed.b);
    var light = (parsed.r + parsed.g + parsed.b) / 3;
    return max - min > 12 || light < 45 || light > 210;
  }

  function firstColor(names) {
    for (var i = 0; i < names.length; i += 1) {
      var value = normalizeColor(cssVar(names[i]));
      if (value && usefulAccent(value)) return value;
    }
    return null;
  }

  function findButtonColor() {
    var elements = document.querySelectorAll("button, a, [class*='btn'], [class*='button']");
    for (var i = 0; i < elements.length && i < 50; i += 1) {
      var styles = window.getComputedStyle(elements[i]);
      var bg = styles.backgroundColor;
      if (!isTransparent(bg) && usefulAccent(bg)) return bg;
      var color = styles.color;
      if (!isTransparent(color) && usefulAccent(color)) return color;
    }
    return null;
  }

  function themeMetaColor() {
    var preferredDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    var meta = document.querySelector(preferredDark ? 'meta[name="theme-color"][media*="dark"]' : 'meta[name="theme-color"][media*="light"]');
    meta = meta || document.querySelector('meta[name="theme-color"]');
    return meta ? normalizeColor(meta.getAttribute("content")) : null;
  }

  function readableOn(color) {
    return luminance(color) > 0.54 ? "#111827" : "#ffffff";
  }

  function pageBackground() {
    var candidates = [
      normalizeColor(cssVar("--background")),
      normalizeColor(cssVar("--card")),
      window.getComputedStyle(document.body).backgroundColor,
      window.getComputedStyle(document.documentElement).backgroundColor,
    ];
    for (var i = 0; i < candidates.length; i += 1) {
      if (candidates[i] && !isTransparent(candidates[i])) return candidates[i];
    }
    return "#ffffff";
  }

  function pageRadius() {
    var candidates = document.querySelectorAll(".card, [class*='card'], button, a");
    for (var i = 0; i < candidates.length && i < 30; i += 1) {
      var radius = window.getComputedStyle(candidates[i]).borderTopLeftRadius;
      var n = parseFloat(radius);
      if (Number.isFinite(n) && n > 0) return Math.min(Math.max(n, 8), 22) + "px";
    }
    return "14px";
  }

  function detectTheme() {
    var accentColor = normalizeColor(script.getAttribute("data-accent")) ||
      firstColor(["--primary", "--color-primary", "--brand-primary", "--accent", "--color-accent", "--brand", "--selectrik-gold", "--selectrik-blue"]) ||
      findButtonColor() ||
      themeMetaColor() ||
      "#2563eb";
    var bg = pageBackground();
    var dark = luminance(bg) < 0.36 || document.documentElement.classList.contains("dark") || document.body.classList.contains("dark");
    var surface = normalizeColor(cssVar("--card")) || normalizeColor(cssVar("--popover")) || (dark ? "rgba(15, 23, 42, 0.94)" : "rgba(255, 255, 255, 0.94)");
    var text = normalizeColor(cssVar("--card-foreground")) || normalizeColor(cssVar("--foreground")) || (dark ? "#f8fafc" : "#111827");
    var muted = dark ? "rgba(248, 250, 252, 0.72)" : "rgba(55, 65, 81, 0.74)";
    var border = normalizeColor(cssVar("--border")) || alpha(accentColor, dark ? 0.34 : 0.26);

    return {
      accent: resolveColor(accentColor) || accentColor,
      onAccent: normalizeColor(cssVar("--primary-foreground")) || readableOn(accentColor),
      surface: resolveColor(surface) || surface,
      text: resolveColor(text) || text,
      muted: muted,
      border: resolveColor(border) || border,
      radius: pageRadius(),
      shadow: dark ? "0 18px 48px rgba(0,0,0,.42)" : "0 18px 48px rgba(15,23,42,.18)",
    };
  }

  function fallbackTheme() {
    return {
      accent: "#c7a46b",
      onAccent: "#111111",
      surface: "rgba(11, 10, 8, 0.96)",
      text: "#f8f1df",
      muted: "rgba(248, 241, 223, 0.76)",
      border: "rgba(199, 164, 107, 0.36)",
      radius: "14px",
      shadow: "0 18px 48px rgba(0,0,0,.42)",
    };
  }

  function safeTheme() {
    try {
      return detectTheme();
    } catch (_) {
      return fallbackTheme();
    }
  }

  function customBannerConfig() {
    var banners = {
      "alorabright": {
        key: "alora",
        title: "Lumina discreta. Date clare.",
        text: "Folosim analytics pentru a rafina experienta si pentru a intelege ce servicii sunt cautate.",
        accept: "Accept",
        decline: "Doar esentiale",
        justify: "center",
        width: "620px",
        font: "Inter, system-ui, sans-serif",
        titleFont: "'Playfair Display', Georgia, serif",
        bg: "linear-gradient(135deg, rgba(10,10,10,.96), rgba(26,18,7,.94))",
        textColor: "#fff8dc",
        muted: "rgba(255,248,220,.72)",
        border: "rgba(212,175,55,.42)",
        accent: "#d4af37",
        accentText: "#0a0a0a",
        ghostBg: "rgba(255,255,255,.04)",
        ghostText: "#fff8dc",
        shadow: "0 22px 70px rgba(0,0,0,.48), 0 0 40px rgba(212,175,55,.16)",
        radius: "24px",
        extra: "#bp-analytics-consent.bpac-alora .bpac-card:before{content:'';position:absolute;inset:1px;border-radius:calc(var(--bpac-radius) - 1px);background:linear-gradient(90deg,transparent,rgba(212,175,55,.18),transparent);pointer-events:none}#bp-analytics-consent.bpac-alora .bpac-mark{border-radius:50%;font-family:'Great Vibes','Playfair Display',serif;font-size:18px;box-shadow:0 0 28px rgba(212,175,55,.35)}",
      },
      "alphapixels": {
        key: "alpha",
        title: "Clean signal for every click.",
        text: "We use anonymous analytics to improve speed, flow, and conversion paths.",
        accept: "Allow",
        decline: "Decline",
        justify: "flex-start",
        width: "560px",
        font: "'Space Mono','JetBrains Mono','Courier New',monospace",
        titleFont: "'Space Mono','JetBrains Mono','Courier New',monospace",
        bg: "linear-gradient(135deg,#0b0f19,#101828)",
        textColor: "#f8fafc",
        muted: "rgba(226,232,240,.72)",
        border: "rgba(148,163,184,.32)",
        accent: "#7c3aed",
        accentText: "#ffffff",
        ghostBg: "rgba(148,163,184,.08)",
        ghostText: "#e2e8f0",
        shadow: "0 18px 56px rgba(2,6,23,.5)",
        radius: "8px",
        extra: "#bp-analytics-consent.bpac-alpha .bpac-card{clip-path:polygon(0 0,calc(100% - 14px) 0,100% 14px,100% 100%,14px 100%,0 calc(100% - 14px))}#bp-analytics-consent.bpac-alpha .bpac-card:before{content:'';position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.06) 1px,transparent 1px);background-size:14px 14px;opacity:.28;pointer-events:none}#bp-analytics-consent.bpac-alpha .bpac-mark{border-radius:4px;box-shadow:8px 8px 0 rgba(124,58,237,.22);font-size:13px}",
      },
      "calulalb": {
        key: "calulalb",
        title: "Ospitalitate si discretie.",
        text: "Folosim statistici anonime pentru a intelege rezervarile, meniurile si paginile vizitate.",
        accept: "Accept",
        decline: "Refuz",
        justify: "center",
        width: "600px",
        font: "Manrope, system-ui, sans-serif",
        titleFont: "Marcellus, 'Cormorant Garamond', Georgia, serif",
        bg: "linear-gradient(135deg,#f3eee4,#e5dccd)",
        textColor: "#241d16",
        muted: "rgba(54,44,34,.72)",
        border: "rgba(105,82,52,.28)",
        accent: "#3a2b1f",
        accentText: "#f6efe4",
        ghostBg: "rgba(58,43,31,.06)",
        ghostText: "#3a2b1f",
        shadow: "0 18px 55px rgba(35,24,14,.22)",
        radius: "18px",
        extra: "#bp-analytics-consent.bpac-calulalb .bpac-card{border-top:3px solid rgba(58,43,31,.82)}#bp-analytics-consent.bpac-calulalb .bpac-mark{border-radius:999px;background:#3a2b1f;color:#f6efe4;font-family:Marcellus,serif;letter-spacing:.1em}#bp-analytics-consent.bpac-calulalb .bpac-title{font-weight:400}",
      },
      "carmina-estela": {
        key: "carmina",
        title: "Discipline in privacy.",
        text: "Anonymous analytics only, used to understand the journey through collections and atelier.",
        accept: "Accept",
        decline: "Decline",
        justify: "flex-end",
        width: "590px",
        font: "Inter, system-ui, sans-serif",
        titleFont: "'Cormorant Garamond', Georgia, serif",
        bg: "linear-gradient(135deg,rgba(6,5,3,.97),rgba(20,16,9,.94))",
        textColor: "#d9bd87",
        muted: "rgba(217,189,135,.7)",
        border: "rgba(217,189,135,.34)",
        accent: "#d9bd87",
        accentText: "#090704",
        ghostBg: "rgba(217,189,135,.06)",
        ghostText: "#d9bd87",
        shadow: "0 22px 72px rgba(0,0,0,.56)",
        radius: "2px",
        extra: "#bp-analytics-consent.bpac-carmina .bpac-card{letter-spacing:.02em;border-left:1px solid rgba(217,189,135,.55);border-right:1px solid rgba(217,189,135,.55)}#bp-analytics-consent.bpac-carmina .bpac-card:before,#bp-analytics-consent.bpac-carmina .bpac-card:after{content:'';position:absolute;left:24px;right:24px;height:1px;background:linear-gradient(90deg,transparent,rgba(217,189,135,.5),transparent)}#bp-analytics-consent.bpac-carmina .bpac-card:before{top:10px}#bp-analytics-consent.bpac-carmina .bpac-card:after{bottom:10px}#bp-analytics-consent.bpac-carmina .bpac-mark{border-radius:1px;background:transparent;border:1px solid rgba(217,189,135,.5);font-family:'Cormorant Garamond',serif;font-size:17px;color:#d9bd87}#bp-analytics-consent.bpac-carmina .bpac-title{font-size:24px;font-weight:400}",
      },
      "garmendi": {
        key: "garmendi",
        title: "Shopping mai bun, fara zgomot.",
        text: "Statistici anonime pentru cautari, categorii si pasi de cumparare mai fluizi.",
        accept: "Accept",
        decline: "Refuz",
        justify: "flex-end",
        width: "560px",
        font: "Inter, system-ui, sans-serif",
        titleFont: "Inter, system-ui, sans-serif",
        bg: "#ffffff",
        textColor: "#1a1a2e",
        muted: "#6b7280",
        border: "rgba(250,124,31,.22)",
        accent: "#fa7c1f",
        accentText: "#ffffff",
        ghostBg: "#fff3e6",
        ghostText: "#d45e00",
        shadow: "0 18px 50px rgba(250,124,31,.16), 0 8px 26px rgba(17,24,39,.08)",
        radius: "18px",
        extra: "#bp-analytics-consent.bpac-garmendi .bpac-card{border-left:5px solid #fa7c1f}#bp-analytics-consent.bpac-garmendi .bpac-mark{border-radius:14px;background:linear-gradient(135deg,#fa7c1f,#ff9705);font-size:18px;box-shadow:0 10px 25px rgba(250,124,31,.28)}#bp-analytics-consent.bpac-garmendi .bpac-accept{box-shadow:0 10px 22px rgba(250,124,31,.24)}",
      },
      "ihoptm": {
        key: "ihop",
        title: "Date simple. Impact mai clar.",
        text: "Folosim analytics anonim pentru a imbunatati paginile de donatii, evenimente si contact.",
        accept: "Accept",
        decline: "Refuz",
        justify: "flex-start",
        width: "570px",
        font: "Inter, system-ui, sans-serif",
        titleFont: "'Space Grotesk', Inter, sans-serif",
        bg: "linear-gradient(135deg,rgba(8,8,8,.96),rgba(69,10,10,.95))",
        textColor: "#fff7f7",
        muted: "rgba(254,226,226,.76)",
        border: "rgba(220,38,38,.38)",
        accent: "#dc2626",
        accentText: "#ffffff",
        ghostBg: "rgba(255,255,255,.06)",
        ghostText: "#fee2e2",
        shadow: "0 20px 65px rgba(127,29,29,.35), 0 16px 40px rgba(0,0,0,.45)",
        radius: "16px",
        extra: "#bp-analytics-consent.bpac-ihop .bpac-card:before{content:'';position:absolute;inset:-1px;border-radius:inherit;background:linear-gradient(120deg,rgba(220,38,38,.55),transparent 45%,rgba(239,68,68,.3));z-index:-1}#bp-analytics-consent.bpac-ihop .bpac-mark{border-radius:16px;background:linear-gradient(135deg,#dc2626,#7f1d1d);font-family:'Space Grotesk',Inter,sans-serif;box-shadow:0 0 32px rgba(220,38,38,.38)}",
      },
      "imbromania": {
        key: "imb",
        title: "Statistici pentru cursuri mai clare.",
        text: "Masuram anonim navigarea ca sa facem inscrierea si paginile de curs mai usor de folosit.",
        accept: "Accept",
        decline: "Refuz",
        justify: "center",
        width: "620px",
        font: "Montserrat, system-ui, sans-serif",
        titleFont: "'Space Grotesk', Montserrat, sans-serif",
        bg: "linear-gradient(135deg,rgba(10,4,5,.97),rgba(42,15,28,.95) 55%,rgba(18,24,38,.95))",
        textColor: "#fdf5f2",
        muted: "rgba(253,245,242,.72)",
        border: "rgba(244,63,94,.34)",
        accent: "#e11d48",
        accentText: "#ffffff",
        ghostBg: "rgba(255,255,255,.06)",
        ghostText: "#ffe4e6",
        shadow: "0 22px 70px rgba(18,6,12,.55)",
        radius: "22px",
        extra: "#bp-analytics-consent.bpac-imb .bpac-card:before{content:'';position:absolute;inset:0;border-radius:inherit;background:radial-gradient(circle at top left,rgba(244,63,94,.26),transparent 36%),radial-gradient(circle at bottom right,rgba(59,130,246,.18),transparent 38%);pointer-events:none}#bp-analytics-consent.bpac-imb .bpac-mark{border-radius:18px;background:linear-gradient(135deg,#e11d48,#7c3aed);font-size:12px;box-shadow:0 10px 32px rgba(225,29,72,.3)}",
      },
      "phoneshopb2b": {
        key: "phoneshop",
        title: "Analytics for commercial flows.",
        text: "Anonymous data for a faster catalog, accounts, and B2B orders.",
        accept: "Accept",
        decline: "Decline",
        justify: "center",
        width: "620px",
        font: "Arial, Helvetica, sans-serif",
        titleFont: "Arial, Helvetica, sans-serif",
        bg: "#ffffff",
        textColor: "#111111",
        muted: "#555555",
        border: "#111111",
        accent: "#111111",
        accentText: "#ffffff",
        ghostBg: "#f5f5f5",
        ghostText: "#111111",
        shadow: "0 14px 34px rgba(0,0,0,.16)",
        radius: "0px",
        extra: "#bp-analytics-consent.bpac-phoneshop .bpac-card{border-width:2px;text-transform:none}#bp-analytics-consent.bpac-phoneshop .bpac-mark{border-radius:0;background:#111;color:#fff;font-weight:900;letter-spacing:.04em}#bp-analytics-consent.bpac-phoneshop .bpac-title{font-size:18px;font-weight:900;text-transform:uppercase;letter-spacing:.02em}#bp-analytics-consent.bpac-phoneshop button{border-radius:0;text-transform:uppercase;font-weight:900}",
      },
      "termotaltm": {
        key: "termotal",
        title: "Analiza pentru proiecte eficiente.",
        text: "Folosim statistici anonime pentru servicii, portofoliu si cereri de contact mai clare.",
        accept: "Accept",
        decline: "Refuz",
        justify: "flex-end",
        width: "590px",
        font: "Montserrat, system-ui, sans-serif",
        titleFont: "'Space Grotesk', Montserrat, sans-serif",
        bg: "linear-gradient(135deg,#ffffff,#f0fdfa)",
        textColor: "#0f172a",
        muted: "#475569",
        border: "rgba(13,148,136,.28)",
        accent: "#0d9488",
        accentText: "#ffffff",
        ghostBg: "#ccfbf1",
        ghostText: "#0A4046",
        shadow: "0 20px 55px rgba(15,94,89,.18)",
        radius: "22px",
        extra: "#bp-analytics-consent.bpac-termotal .bpac-card{border-top:4px solid #0d9488}#bp-analytics-consent.bpac-termotal .bpac-card:after{content:'';position:absolute;right:18px;top:18px;width:62px;height:62px;border-radius:999px;background:rgba(249,115,22,.12);pointer-events:none}#bp-analytics-consent.bpac-termotal .bpac-mark{border-radius:18px;background:linear-gradient(135deg,#0d9488,#0A4046);box-shadow:0 10px 25px rgba(13,148,136,.22)}#bp-analytics-consent.bpac-termotal .bpac-accept{background:linear-gradient(135deg,#0d9488,#0A4046)}",
      },
    };

    return banners[site] || null;
  }

  function scrubLabel(value) {
    return String(value || "")
      .replace(/\s+/g, " ")
      .replace(/[+()\d\s.-]{7,}/g, "[number]")
      .trim()
      .slice(0, 120);
  }

  function getHttpDestination(href) {
    try {
      var url = new URL(href, window.location.href);
      if (url.protocol !== "http:" && url.protocol !== "https:") return null;
      return {
        path: (url.pathname || "/") + (url.search || "") + (url.hash || ""),
        host: url.hostname.replace(/^www\./i, "").slice(0, 255),
      };
    } catch (_) {
      return null;
    }
  }

  function classifyOutbound(element) {
    var href = element.getAttribute("href") || "";
    var text = scrubLabel(element.textContent || element.getAttribute("aria-label") || "");
    var lower = href.toLowerCase();
    var destination = getHttpDestination(href);
    var type = "";
    var host = "";
    var path = "";

    if (href.indexOf("tel:") === 0) {
      type = "phone";
    } else if (href.indexOf("mailto:") === 0) {
      type = "email";
    } else if (lower.indexOf("whatsapp") >= 0 || lower.indexOf("wa.me") >= 0) {
      type = "whatsapp";
    } else if (destination) {
      host = destination.host;
      path = destination.path.slice(0, 300);
      if (host === window.location.hostname.replace(/^www\./i, "")) return null;
      if (/google\.[^/]+\/maps|maps\.google\.|goo\.gl\/maps/i.test(href)) type = "maps";
      else if (/\.(pdf|doc|docx|xls|xlsx|zip)([#?].*)?$/i.test(path)) type = "download";
      else if (/(facebook|instagram|linkedin|tiktok|youtube|x\.com|twitter|pinterest)\./i.test(host)) type = "social";
      else type = "external";
    }

    if (!type) return null;
    return {
      destination_type: type,
      destination_host: host,
      destination_path: path,
      label: text || type,
    };
  }

  function classifyLink(element) {
    var href = element.getAttribute("href") || "";
    var text = scrubLabel(element.textContent || element.getAttribute("aria-label") || "");
    var lower = (href + " " + text).toLowerCase();
    var destination = getHttpDestination(href);
    var isContact = /(^|[#/?&=-])contact([/#?&=-]|$)/i.test((destination && destination.path) || href) ||
      /(contact|contacteaza|contactează)/i.test(text);
    var base = {};

    if (destination) {
      base.destination_path = destination.path.slice(0, 300);
      base.destination_host = destination.host;
    }
    if (isContact) base.is_contact = true;

    if (isContact) return Object.assign({ target_type: "contact", label: text || "Contact" }, base);
    if (href.indexOf("tel:") === 0) return Object.assign({ target_type: "phone", label: text || "Phone link" }, base);
    if (href.indexOf("mailto:") === 0) return Object.assign({ target_type: "email", label: text || "Email link" }, base);
    if (lower.indexOf("whatsapp") >= 0 || lower.indexOf("wa.me") >= 0) return Object.assign({ target_type: "whatsapp", label: text || "WhatsApp" }, base);
    if (/(contact|oferta|quote|program|rezerva|booking|comanda|cumpara|checkout|solicita|apeleaza|suna)/i.test(lower)) {
      return Object.assign({ target_type: "cta", label: text || "CTA" }, base);
    }
    return null;
  }

  function extractSearchContext(includeReferrer) {
    var result = {};
    try {
      var params = new URLSearchParams(window.location.search);
      var utmTerm = params.get("utm_term");
      var utmSource = params.get("utm_source");
      var utmMedium = params.get("utm_medium");
      var utmCampaign = params.get("utm_campaign");
      var utmContent = params.get("utm_content");
      if (utmTerm) result.utm_term = utmTerm.slice(0, 120);
      if (utmSource) result.utm_source = utmSource.slice(0, 80);
      if (utmMedium) result.utm_medium = utmMedium.slice(0, 80);
      if (utmCampaign) result.utm_campaign = utmCampaign.slice(0, 120);
      if (utmContent) result.utm_content = utmContent.slice(0, 120);

      var landingQuery = params.get("q") || params.get("query") || params.get("search") || params.get("keyword");
      if (landingQuery) result.search_query = landingQuery.slice(0, 120);

      var ref = includeReferrer ? document.referrer : "";
      if (ref) {
        var refUrl = new URL(ref);
        var host = refUrl.hostname.replace(/^www\./i, "").toLowerCase();
        if (/google\.|bing\.|yahoo\.|duckduckgo\.|baidu\.|yandex\.|ecosia\.|qwant\./.test(host)) {
          var refQuery = refUrl.searchParams.get("q") || refUrl.searchParams.get("p") || refUrl.searchParams.get("text") || refUrl.searchParams.get("query");
          if (refQuery) result.search_query = refQuery.slice(0, 120);
          result.search_engine = host.split(".")[0].slice(0, 40);
        }
      }
    } catch (_) {
      /* ignored */
    }
    return result;
  }

  function payload(type, eventData) {
    return {
      site: site,
      type: type,
      page_url: window.location.href,
      page_path: window.location.pathname + window.location.search,
      page_title: document.title,
      referrer: document.referrer || null,
      language: navigator.language || null,
      viewport_width: window.innerWidth,
      viewport_height: window.innerHeight,
      screen_width: window.screen ? window.screen.width : null,
      screen_height: window.screen ? window.screen.height : null,
      visitor_id: getOrCreateId("bp_analytics_visitor_" + site, "v_"),
      session_id: getSessionId(),
      event_data: eventData || {},
    };
  }

  function isIgnoredPath() {
    var path = window.location.pathname || "/";
    for (var i = 0; i < ignorePaths.length; i += 1) {
      var prefix = ignorePaths[i];
      if (!prefix) continue;
      if (path === prefix || path.indexOf(prefix + "/") === 0) return true;
    }
    return false;
  }

  function send(type, eventData, useBeacon) {
    if (isIgnoredPath()) return;
    var body = JSON.stringify(payload(type, eventData));
    if (useBeacon && navigator.sendBeacon) {
      var blob = new Blob([body], { type: "application/json" });
      navigator.sendBeacon(endpoint, blob);
      return;
    }

    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body,
      keepalive: !!useBeacon,
      credentials: "omit",
    }).catch(function () {
      /* ignored */
    });
  }

  function sendConsent(state) {
    var body = JSON.stringify({
      site: site,
      type: "consent",
      page_url: window.location.href,
      page_path: window.location.pathname + window.location.search,
      page_title: document.title,
      referrer: null,
      language: navigator.language || null,
      viewport_width: window.innerWidth,
      viewport_height: window.innerHeight,
      screen_width: window.screen ? window.screen.width : null,
      screen_height: window.screen ? window.screen.height : null,
      event_data: { state: state, mode: mode },
    });

    if (navigator.sendBeacon) {
      navigator.sendBeacon(endpoint, new Blob([body], { type: "application/json" }));
      return;
    }

    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: body,
      keepalive: true,
      credentials: "omit",
    }).catch(function () {
      /* ignored */
    });
  }

  function sendEngagement(useBeacon) {
    var seconds = Math.round((Date.now() - pageStartedAt) / 1000);
    if (seconds >= 5) send("engagement", { duration_seconds: seconds }, useBeacon);
    pageStartedAt = Date.now();
  }

  function trackPageView() {
    var key = window.location.href;
    if (key === lastPageKey) return;
    var isLandingPage = !lastPageKey;
    if (lastPageKey) sendEngagement(false);
    lastPageKey = key;
    pageStartedAt = Date.now();
    errorCount = 0;
    send("pageview", extractSearchContext(isLandingPage), false);
    window.setTimeout(checkScrollDepth, 800);
  }

  function patchHistory() {
    if (routePatched || !window.history) return;
    routePatched = true;
    ["pushState", "replaceState"].forEach(function (method) {
      var original = window.history[method];
      if (typeof original !== "function") return;
      window.history[method] = function () {
        var result = original.apply(this, arguments);
        window.setTimeout(trackPageView, 0);
        return result;
      };
    });
    window.addEventListener("popstate", function () { window.setTimeout(trackPageView, 0); });
    window.addEventListener("hashchange", function () { window.setTimeout(trackPageView, 0); });
  }

  function formControls(form) {
    return Array.prototype.slice.call(form.querySelectorAll("input, textarea, select")).filter(function (field) {
      var type = String(field.getAttribute("type") || "").toLowerCase();
      return ["hidden", "submit", "button", "reset", "image", "file", "password"].indexOf(type) < 0 && !field.disabled;
    });
  }

  function formMeta(form) {
    var controls = formControls(form);
    var filled = controls.filter(function (field) {
      var type = String(field.getAttribute("type") || "").toLowerCase();
      if (type === "checkbox" || type === "radio") return !!field.checked;
      return String(field.value || "").trim().length > 0;
    }).length;

    return {
      form_id: scrubLabel(form.getAttribute("id") || ""),
      form_name: scrubLabel(form.getAttribute("name") || form.getAttribute("aria-label") || ""),
      field_count: controls.length,
      filled_fields: filled,
    };
  }

  function getFormState(form) {
    if (!formStates) return null;
    var state = formStates.get(form);
    if (!state) {
      state = {
        started: false,
        submitted: false,
        startedAt: 0,
        lastProgressBucket: 0,
      };
      formStates.set(form, state);
    }
    return state;
  }

  function trackFormStart(form) {
    var state = getFormState(form);
    if (!state || state.started) return;
    state.started = true;
    state.startedAt = Date.now();
    send("form_start", formMeta(form), false);
  }

  function trackFormProgress(form) {
    var state = getFormState(form);
    if (!state || !state.started || state.submitted) return;
    var meta = formMeta(form);
    if (!meta.field_count || !meta.filled_fields) return;
    var bucket = Math.floor((meta.filled_fields / meta.field_count) * 4);
    if (bucket <= state.lastProgressBucket) return;
    state.lastProgressBucket = bucket;
    send("form_progress", meta, false);
  }

  function trackFormAbandons(useBeacon) {
    if (!formStates) return;
    Array.prototype.slice.call(document.querySelectorAll("form")).forEach(function (form) {
      var state = formStates.get(form);
      if (!state || !state.started || state.submitted) return;
      var meta = formMeta(form);
      if (!meta.filled_fields) return;
      meta.duration_seconds = Math.round((Date.now() - state.startedAt) / 1000);
      state.submitted = true;
      send("form_abandon", meta, useBeacon);
    });
  }

  function currentScrollPercent() {
    var doc = document.documentElement;
    var body = document.body;
    var scrollTop = window.scrollY || doc.scrollTop || body.scrollTop || 0;
    var viewport = window.innerHeight || doc.clientHeight || 0;
    var height = Math.max(
      body ? body.scrollHeight : 0,
      doc ? doc.scrollHeight : 0,
      body ? body.offsetHeight : 0,
      doc ? doc.offsetHeight : 0
    );
    if (!height || height <= viewport) return 100;
    return Math.min(100, Math.max(1, Math.round(((scrollTop + viewport) / height) * 100)));
  }

  function checkScrollDepth() {
    var key = window.location.href;
    var marks = scrollMarksByPage[key] || {};
    var percent = currentScrollPercent();
    var pageHeight = Math.max(document.body ? document.body.scrollHeight : 0, document.documentElement ? document.documentElement.scrollHeight : 0);

    scrollThresholds.forEach(function (threshold) {
      if (percent >= threshold && !marks[threshold]) {
        marks[threshold] = true;
        send("scroll_depth", {
          threshold: threshold,
          max_depth_percent: percent,
          page_height: pageHeight,
        }, false);
      }
    });

    scrollMarksByPage[key] = marks;
  }

  function scheduleScrollCheck() {
    if (scrollTimer) return;
    scrollTimer = window.setTimeout(function () {
      scrollTimer = null;
      checkScrollDepth();
    }, 250);
  }

  function resetPerformanceState() {
    performanceSent = false;
    errorCount = 0;
    performanceState = {
      lcp_ms: null,
      cls: 0,
      inp_ms: null,
      fcp_ms: null,
      ttfb_ms: null,
      load_time_ms: null,
      dom_content_loaded_ms: null,
    };
  }

  function readNavigationPerformance() {
    if (!performanceState || !window.performance) return;
    try {
      var nav = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
      if (nav) {
        performanceState.ttfb_ms = Math.round(nav.responseStart);
        performanceState.load_time_ms = Math.round(nav.loadEventEnd || nav.duration || 0);
        performanceState.dom_content_loaded_ms = Math.round(nav.domContentLoadedEventEnd || 0);
      } else if (performance.timing) {
        var timing = performance.timing;
        performanceState.ttfb_ms = Math.max(0, timing.responseStart - timing.navigationStart);
        performanceState.load_time_ms = Math.max(0, timing.loadEventEnd - timing.navigationStart);
        performanceState.dom_content_loaded_ms = Math.max(0, timing.domContentLoadedEventEnd - timing.navigationStart);
      }

      var paint = performance.getEntriesByName && performance.getEntriesByName("first-contentful-paint")[0];
      if (paint) performanceState.fcp_ms = Math.round(paint.startTime);
    } catch (_) {
      /* ignored */
    }
  }

  function setupPerformanceObservers() {
    resetPerformanceState();
    if (!window.PerformanceObserver) return;

    function observe(type, callback) {
      try {
        var observer = new PerformanceObserver(callback);
        observer.observe({ type: type, buffered: true });
        performanceObservers.push(observer);
      } catch (_) {
        /* ignored */
      }
    }

    observe("largest-contentful-paint", function (list) {
      var entries = list.getEntries();
      var last = entries[entries.length - 1];
      if (last && performanceState) performanceState.lcp_ms = Math.round(last.startTime);
    });

    observe("layout-shift", function (list) {
      if (!performanceState) return;
      list.getEntries().forEach(function (entry) {
        if (!entry.hadRecentInput) performanceState.cls += entry.value || 0;
      });
      performanceState.cls = Math.round(performanceState.cls * 10000) / 10000;
    });

    observe("event", function (list) {
      if (!performanceState) return;
      list.getEntries().forEach(function (entry) {
        var duration = Math.round(entry.duration || 0);
        if (!performanceState.inp_ms || duration > performanceState.inp_ms) performanceState.inp_ms = duration;
      });
    });

    observe("paint", function (list) {
      if (!performanceState) return;
      list.getEntries().forEach(function (entry) {
        if (entry.name === "first-contentful-paint") performanceState.fcp_ms = Math.round(entry.startTime);
      });
    });
  }

  function sendPerformance(useBeacon) {
    if (performanceSent || !performanceState) return;
    readNavigationPerformance();
    performanceSent = true;
    send("performance", performanceState, useBeacon);
  }

  function safeErrorSource(value) {
    try {
      var url = new URL(String(value || ""), window.location.href);
      return (url.hostname.replace(/^www\./i, "") + url.pathname).slice(0, 300);
    } catch (_) {
      return scrubLabel(value).slice(0, 180);
    }
  }

  function sendJsError(data) {
    if (errorCount >= maxErrorsPerPage) return;
    errorCount += 1;
    send("js_error", {
      message: scrubLabel(data.message || "Script error"),
      source: safeErrorSource(data.source || ""),
      line: data.line || 0,
      column: data.column || 0,
      error_type: scrubLabel(data.error_type || ""),
    }, true);
  }

  function bindEvents() {
    document.addEventListener("click", function (event) {
      var target = event.target && event.target.closest ? event.target.closest("a,button") : null;
      if (!target) return;

      var data = target.tagName === "A" ? classifyLink(target) : null;
      var outbound = target.tagName === "A" ? classifyOutbound(target) : null;
      if (!data && target.tagName === "BUTTON") {
        var label = scrubLabel(target.textContent || target.getAttribute("aria-label") || "");
        if (/(contact|oferta|quote|program|rezerva|booking|comanda|cumpara|checkout|solicita|apeleaza|suna|trimite)/i.test(label)) {
          data = { target_type: "button", label: label || "Button" };
          if (/(contact|contacteaza|contactează)/i.test(label)) {
            data.target_type = "contact";
            data.is_contact = true;
          }
        }
      }
      if (data) send("cta_click", data, false);
      if (outbound) send("outbound_click", outbound, false);
    }, true);

    document.addEventListener("submit", function (event) {
      var form = event.target;
      if (!form || !form.tagName || form.tagName !== "FORM") return;
      var state = getFormState(form);
      if (state) {
        state.started = true;
        state.submitted = true;
      }
      send("form_submit", formMeta(form), false);
    }, true);

    document.addEventListener("focusin", function (event) {
      var form = event.target && event.target.closest ? event.target.closest("form") : null;
      if (!form) return;
      trackFormStart(form);
    }, true);

    document.addEventListener("input", function (event) {
      var form = event.target && event.target.closest ? event.target.closest("form") : null;
      if (!form) return;
      trackFormStart(form);
      trackFormProgress(form);
    }, true);

    document.addEventListener("change", function (event) {
      var form = event.target && event.target.closest ? event.target.closest("form") : null;
      if (!form) return;
      trackFormStart(form);
      trackFormProgress(form);
    }, true);

    window.addEventListener("scroll", scheduleScrollCheck, { passive: true });
    window.addEventListener("resize", scheduleScrollCheck);
    window.addEventListener("load", function () {
      window.setTimeout(function () { sendPerformance(false); }, 3500);
    }, { once: true });
    window.setTimeout(function () { sendPerformance(false); }, 8000);

    window.addEventListener("error", function (event) {
      sendJsError({
        message: event.message,
        source: event.filename,
        line: event.lineno,
        column: event.colno,
        error_type: event.error && event.error.name,
      });
    });

    window.addEventListener("unhandledrejection", function (event) {
      var reason = event.reason || {};
      sendJsError({
        message: reason.message || String(reason || "Unhandled promise rejection"),
        source: reason.fileName || "",
        line: reason.lineNumber || 0,
        column: reason.columnNumber || 0,
        error_type: reason.name || "unhandledrejection",
      });
    });

    window.addEventListener("pagehide", function () {
      trackFormAbandons(true);
      sendPerformance(true);
      sendEngagement(true);
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden") {
        trackFormAbandons(true);
        sendPerformance(true);
        sendEngagement(true);
      }
    });
  }

  function start() {
    if (started) return;
    started = true;
    setupPerformanceObservers();
    trackPageView();
    patchHistory();
    bindEvents();
  }

  function grantConsent() {
    writeStorage(ownConsentKey, "accepted");
    if (consentKey !== ownConsentKey && mode !== "storage") writeStorage(consentKey, "accepted");
    sendConsent("accepted");
    removeBanner();
    start();
  }

  function denyConsent() {
    writeStorage(ownConsentKey, "declined");
    sendConsent("declined");
    removeBanner();
  }

  function resetConsent() {
    removeStorage(ownConsentKey);
    removeStorage(legacyOwnConsentKey);
    if (consentKey !== ownConsentKey) removeStorage(consentKey);
    removeBanner();
    showBannerWhenReady();
  }

  function removeBanner() {
    var banner = document.getElementById("bp-analytics-consent");
    if (banner) banner.remove();
  }

  function showBannerWhenReady() {
    if (document.body) {
      showBanner();
      return;
    }

    document.addEventListener("DOMContentLoaded", showBanner, { once: true });
    window.setTimeout(showBanner, 1200);
  }

  function showBanner() {
    if (document.getElementById("bp-analytics-consent")) return;
    if (!document.body) return;
    var custom = customBannerConfig();
    var theme = safeTheme();

    var wrapper = document.createElement("div");
    wrapper.id = "bp-analytics-consent";
    wrapper.className = custom ? "bpac-custom bpac-" + custom.key : "bpac-generic";
    wrapper.setAttribute("role", "dialog");
    wrapper.setAttribute("aria-label", "Cookie analytics");
    wrapper.innerHTML =
      '<div class="bpac-card">' +
        '<div class="bpac-text">' +
          '<strong class="bpac-title">' + (custom ? custom.title : 'Cookie-uri si analytics') + '</strong>' +
          '<span>' + (custom ? custom.text : 'Folosim date anonimizate pentru statistici si imbunatatirea site-ului.') + '</span>' +
          (privacyUrl ? '<a href="' + privacyUrl + '">Politica de confidentialitate</a>' : '') +
        '</div>' +
        '<div class="bpac-actions">' +
          '<button type="button" class="bpac-decline">' + (custom ? custom.decline : 'Refuz') + '</button>' +
          '<button type="button" class="bpac-accept">' + (custom ? custom.accept : 'Accept') + '</button>' +
        '</div>' +
      '</div>';

    var style = document.createElement("style");
    style.textContent = custom ? (
      "#bp-analytics-consent{--bpac-bg:" + custom.bg + ";--bpac-text:" + custom.textColor + ";--bpac-muted:" + custom.muted + ";--bpac-border:" + custom.border + ";--bpac-accent:" + custom.accent + ";--bpac-on-accent:" + custom.accentText + ";--bpac-ghost-bg:" + custom.ghostBg + ";--bpac-ghost-text:" + custom.ghostText + ";--bpac-shadow:" + custom.shadow + ";--bpac-radius:" + custom.radius + ";--bpac-width:" + custom.width + ";--bpac-justify:" + custom.justify + ";--bpac-font:" + custom.font + ";--bpac-title-font:" + custom.titleFont + "}" +
      "#bp-analytics-consent,#bp-analytics-consent *{box-sizing:border-box}" +
      "#bp-analytics-consent.bpac-custom{position:fixed;left:18px;right:18px;bottom:calc(18px + env(safe-area-inset-bottom,0px));z-index:2147483000;display:flex;justify-content:var(--bpac-justify);font-family:var(--bpac-font);pointer-events:none}" +
      "#bp-analytics-consent.bpac-custom .bpac-card{position:relative;isolation:isolate;pointer-events:auto;width:min(100%,var(--bpac-width));display:grid;grid-template-columns:minmax(0,1fr) auto;gap:18px;align-items:center;overflow:hidden;border:1px solid var(--bpac-border);border-radius:var(--bpac-radius);background:var(--bpac-bg);color:var(--bpac-text);box-shadow:var(--bpac-shadow);backdrop-filter:blur(16px);padding:18px 18px 18px 22px}" +
      "#bp-analytics-consent.bpac-custom .bpac-text{position:relative;z-index:1;display:flex;min-width:0;flex-direction:column;gap:3px;font:500 13px/1.38 var(--bpac-font);color:var(--bpac-muted)}" +
      "#bp-analytics-consent.bpac-custom .bpac-title{font:700 20px/1.08 var(--bpac-title-font);letter-spacing:0;color:var(--bpac-text)}" +
      "#bp-analytics-consent.bpac-custom a{color:var(--bpac-accent);font-weight:700;text-decoration:none;border-bottom:1px solid color-mix(in srgb,var(--bpac-accent) 55%,transparent);width:max-content}" +
      "#bp-analytics-consent.bpac-custom .bpac-actions{position:relative;z-index:1;display:flex;gap:9px;flex-shrink:0}" +
      "#bp-analytics-consent.bpac-custom button{appearance:none;min-height:40px;border-radius:var(--bpac-radius);border:1px solid var(--bpac-border);padding:0 15px;font:800 13px/1 var(--bpac-font);cursor:pointer;transition:transform .16s ease,opacity .16s ease,background .16s ease,box-shadow .16s ease}" +
      "#bp-analytics-consent.bpac-custom button:hover{transform:translateY(-1px)}" +
      "#bp-analytics-consent.bpac-custom .bpac-decline{background:var(--bpac-ghost-bg);color:var(--bpac-ghost-text)}" +
      "#bp-analytics-consent.bpac-custom .bpac-accept{background:var(--bpac-accent);border-color:var(--bpac-accent);color:var(--bpac-on-accent)}" +
      custom.extra +
      "@media(max-width:680px){#bp-analytics-consent.bpac-custom{left:12px;right:12px;bottom:12px;justify-content:center}#bp-analytics-consent.bpac-custom .bpac-card{grid-template-columns:minmax(0,1fr);gap:12px;padding:15px}#bp-analytics-consent.bpac-custom .bpac-title{font-size:18px}#bp-analytics-consent.bpac-custom .bpac-actions{width:100%}#bp-analytics-consent.bpac-custom .bpac-actions button{flex:1;min-width:0}}"
    ) : (
      "#bp-analytics-consent{--bpac-accent:" + theme.accent + ";--bpac-on-accent:" + theme.onAccent + ";--bpac-surface:" + theme.surface + ";--bpac-text:" + theme.text + ";--bpac-muted:" + theme.muted + ";--bpac-border:" + theme.border + ";--bpac-radius:" + theme.radius + ";--bpac-shadow:" + theme.shadow + "}" +
      "#bp-analytics-consent{position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:2147483000;display:flex;justify-content:flex-end;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;pointer-events:none}" +
      "#bp-analytics-consent .bpac-card{pointer-events:auto;width:min(100%,460px);display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;border:1px solid var(--bpac-border);border-radius:var(--bpac-radius);background:var(--bpac-surface);color:var(--bpac-text);box-shadow:var(--bpac-shadow);backdrop-filter:blur(14px);padding:14px}" +
      "#bp-analytics-consent .bpac-mark{width:32px;height:32px;border-radius:calc(var(--bpac-radius) - 4px);background:linear-gradient(135deg,var(--bpac-accent),color-mix(in srgb,var(--bpac-accent) 64%,transparent));box-shadow:0 8px 24px color-mix(in srgb,var(--bpac-accent) 28%,transparent)}" +
      "#bp-analytics-consent .bpac-text{display:flex;min-width:0;flex-direction:column;gap:3px;font-size:13px;line-height:1.35;color:var(--bpac-muted)}" +
      "#bp-analytics-consent strong{font-size:14px;color:var(--bpac-text)}" +
      "#bp-analytics-consent a{color:var(--bpac-accent);font-weight:600;text-decoration:underline;text-underline-offset:2px}" +
      "#bp-analytics-consent .bpac-actions{display:flex;gap:8px;flex-shrink:0}" +
      "#bp-analytics-consent button{min-height:36px;border-radius:calc(var(--bpac-radius) - 4px);border:1px solid var(--bpac-border);padding:0 14px;font:600 13px/1 Inter,system-ui,sans-serif;cursor:pointer;transition:transform .16s ease,opacity .16s ease,background .16s ease}" +
      "#bp-analytics-consent button:hover{transform:translateY(-1px)}" +
      "#bp-analytics-consent .bpac-decline{background:transparent;color:var(--bpac-text)}" +
      "#bp-analytics-consent .bpac-accept{background:var(--bpac-accent);border-color:var(--bpac-accent);color:var(--bpac-on-accent)}" +
      "@media(max-width:560px){#bp-analytics-consent{justify-content:center}#bp-analytics-consent .bpac-card{grid-template-columns:minmax(0,1fr);align-items:start}.bpac-actions{width:100%}.bpac-actions button{flex:1}}"
    );

    document.head.appendChild(style);
    document.body.appendChild(wrapper);
    wrapper.querySelector(".bpac-accept").addEventListener("click", grantConsent);
    wrapper.querySelector(".bpac-decline").addEventListener("click", denyConsent);
  }

  window.BlueprintAnalytics = window.BlueprintAnalytics || {};
  window.BlueprintAnalytics.grantConsent = grantConsent;
  window.BlueprintAnalytics.denyConsent = denyConsent;
  window.BlueprintAnalytics.resetConsent = resetConsent;
  window.BlueprintAnalytics.showConsentBanner = showBannerWhenReady;
  window.BlueprintAnalytics.trackEvent = function (type, data) {
    if (started && eventTypes.indexOf(type) >= 0) send(type, data || {}, false);
  };

  document.dispatchEvent(new CustomEvent("blueprint-analytics:ready", { detail: window.BlueprintAnalytics }));

  if (/(^|[?&])bp_consent=reset(&|$)/.test(window.location.search)) {
    removeStorage(ownConsentKey);
    removeStorage(legacyOwnConsentKey);
    if (consentKey !== ownConsentKey) removeStorage(consentKey);
  }

  var state = getConsentState();
  if (state === "accepted") {
    start();
  } else if (state === "unknown" && mode === "banner") {
    showBannerWhenReady();
  } else if (state === "unknown" && mode === "storage") {
    var checks = 0;
    var timer = window.setInterval(function () {
      checks += 1;
      var nextState = getConsentState();
      if (nextState === "accepted") {
        window.clearInterval(timer);
        start();
      } else if (nextState === "declined" || checks > 240) {
        window.clearInterval(timer);
      }
    }, 500);
  }
})();
