/* DentaFlow i18n — one engine, two locales (ms-MY default, en).
 *
 *   await i18n.init();                       load dictionaries, apply to DOM
 *   i18n.t("settings.title", { name: "x" })  interpolate
 *   i18n.setLocale("en")                     switch, persist, re-render
 *   i18n.applyTranslations(root)             translate any subtree (after dynamic render)
 *   i18n.formatDate / formatTime / formatNumber / formatCurrency
 *
 * Markup hooks:
 *   data-i18n="key"  data-i18n-placeholder  data-i18n-title  data-i18n-aria-label  data-i18n-alt
 * Text is written with textContent — never innerHTML.
 */
(function (global) {
  "use strict";

  var STORAGE_KEY = "dentaflow.locale";
  var DEFAULT_LOCALE = "ms-MY";
  var SUPPORTED = { "ms": "ms-MY", "ms-MY": "ms-MY", "en": "en", "en-MY": "en" };
  var REGION = { "ms-MY": "ms-MY", "en": "en-MY" };   // Malaysian conventions in both
  var TIME_ZONE = "Asia/Kuala_Lumpur";
  var DICT_VERSION = "20261201a";   // bump when locales change, so no browser keeps an old copy
  var CURRENCY = "MYR";

  var dict = {};
  var locale = DEFAULT_LOCALE;
  var missing = [];
  var ready = null;

  function normalize(value) {
    var v = String(value || "").trim();
    if (!v) return DEFAULT_LOCALE;
    if (SUPPORTED[v]) return SUPPORTED[v];
    var base = v.split("-")[0].toLowerCase();
    if (SUPPORTED[base]) return SUPPORTED[base];
    return DEFAULT_LOCALE;                         // reject anything else safely
  }

  function get(obj, path) {
    var parts = String(path || "").split(".");
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null || typeof cur !== "object" || !(parts[i] in cur)) return undefined;
      cur = cur[parts[i]];
    }
    return typeof cur === "string" ? cur : undefined;
  }

  function interpolate(text, params) {
    if (!params) return text;
    return text.replace(/\{(\w+)\}/g, function (m, k) {
      return Object.prototype.hasOwnProperty.call(params, k) ? String(params[k]) : m;
    });
  }

  function t(key, params) {
    var value = get(dict[locale], key);
    if (value === undefined) {
      var fallback = get(dict[DEFAULT_LOCALE], key);
      if (fallback !== undefined) value = fallback;
      else {
        if (missing.indexOf(key) === -1) {
          missing.push(key);
          if (global.console && console.warn) console.warn("[i18n] missing key:", key);
        }
        return key;                                // visible, never blank
      }
    }
    return interpolate(value, params);
  }

  function translateAttributes(el) {
    var pairs = [
      ["data-i18n", function (v) { el.textContent = v; }],
      ["data-i18n-placeholder", function (v) { el.setAttribute("placeholder", v); }],
      ["data-i18n-title", function (v) { el.setAttribute("title", v); }],
      ["data-i18n-aria-label", function (v) { el.setAttribute("aria-label", v); }],
      ["data-i18n-alt", function (v) { el.setAttribute("alt", v); }]
    ];
    pairs.forEach(function (pair) {
      var key = el.getAttribute && el.getAttribute(pair[0]);
      if (key) pair[1](t(key));
    });
  }

  function applyTranslations(root) {
    var scope = root || global.document;
    if (!scope || !scope.querySelectorAll) return;
    if (scope.nodeType === 1 && scope.hasAttribute && scope.hasAttribute("data-i18n")) translateAttributes(scope);
    var nodes = scope.querySelectorAll("[data-i18n],[data-i18n-placeholder],[data-i18n-title],[data-i18n-aria-label],[data-i18n-alt]");
    for (var i = 0; i < nodes.length; i++) translateAttributes(nodes[i]);
    if (global.document && global.document.documentElement) {
      global.document.documentElement.setAttribute("lang", locale);
    }
  }

  function readStored() {
    try {
      var v = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      return v ? normalize(v) : DEFAULT_LOCALE;
    } catch (e) {
      return DEFAULT_LOCALE;                       // storage blocked: safe default
    }
  }

  function persist(value) {
    try {
      if (global.localStorage) global.localStorage.setItem(STORAGE_KEY, value);
    } catch (e) { /* ignore: private mode */ }
  }

  function load(loc) {
    if (dict[loc]) return Promise.resolve(dict[loc]);
    var url = basePath() + "locales/" + loc + ".json";
    return fetch(url + "?v=" + DICT_VERSION, { cache: "no-cache" })
      .then(function (r) {
        if (!r.ok) throw new Error("locale " + loc + " unavailable");
        return r.json();
      })
      .then(function (json) { dict[loc] = json; return json; })
      .catch(function () {
        dict[loc] = dict[loc] || {};
        return dict[loc];                          // never block the app
      });
  }

  function basePath() {
    var path = (global.location && global.location.pathname) || "/";
    if (/\/api\/|\/$/.test(path)) return "/";
    return path.replace(/[^/]*$/, "");
  }

  function setLocale(next, options) {
    var target = normalize(next);
    var previous = locale;
    locale = target;
    if (!(options && options.silentPersist)) persist(target);
    applyTranslations();
    if (previous !== target && global.document && global.CustomEvent) {
      global.document.dispatchEvent(new global.CustomEvent("dentaflow:localechange", { detail: { locale: target, previous: previous } }));
    }
    return load(target).then(function () { applyTranslations(); return target; });
  }

  function init(options) {
    if (ready) return ready;
    var wanted = normalize((options && options.locale) || readStored());
    locale = wanted;
    ready = Promise.all([load(DEFAULT_LOCALE), load(wanted)]).then(function () {
      applyTranslations();
      if (global.document && global.CustomEvent) {
        global.document.dispatchEvent(new global.CustomEvent("dentaflow:i18ndready", { detail: { locale: locale } }));
      }
      return locale;
    });
    return ready;
  }

  function fmt(kind, value, options) {
    var region = REGION[locale] || "ms-MY";
    try {
      if (kind === "date") return new Intl.DateTimeFormat(region, Object.assign({ timeZone: TIME_ZONE, dateStyle: "medium" }, options || {})).format(value);
      if (kind === "time") return new Intl.DateTimeFormat(region, Object.assign({ timeZone: TIME_ZONE, hour: "2-digit", minute: "2-digit" }, options || {})).format(value);
      if (kind === "number") return new Intl.NumberFormat(region, options || {}).format(value);
      if (kind === "currency") return new Intl.NumberFormat(region, Object.assign({ style: "currency", currency: CURRENCY }, options || {})).format(value);
    } catch (e) { /* fall through */ }
    return String(value);
  }

  global.i18n = {
    DEFAULT_LOCALE: DEFAULT_LOCALE,
    SUPPORTED_LOCALES: ["ms-MY", "en"],
    init: init,
    t: t,
    setLocale: setLocale,
    getLocale: function () { return locale; },
    normalize: normalize,
    applyTranslations: applyTranslations,
    formatDate: function (v, o) { return fmt("date", v, o); },
    formatTime: function (v, o) { return fmt("time", v, o); },
    formatNumber: function (v, o) { return fmt("number", v, o); },
    formatCurrency: function (v, o) { return fmt("currency", v, o); },
    missingKeys: function () { return missing.slice(); },
    isReady: function () { return !!ready; }
  };
})(typeof window !== "undefined" ? window : this);
