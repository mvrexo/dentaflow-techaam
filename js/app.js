/* ==========================================================================
   DentaFlow — presentation-layer screen router (V7)
   Hash routes, guarded navigation, header/progress, transitions.
   No booking rules and no API calls live here: it only decides which screen
   is on top and which button is allowed to advance.
   ========================================================================== */

(() => {
  const ROUTES = {
    "home":             { id: "screen-home",     title: "DentaFlow",           eyebrow: "Klinik Pergigian",   step: 0 },
    "booking/service":  { id: "screen-service",  title: "Pilih rawatan",       eyebrow: "Langkah 1 daripada 5", step: 1 },
    "booking/dentist":  { id: "screen-dentist",  title: "Pilih doktor",        eyebrow: "Langkah 2 daripada 5", step: 2 },
    "booking/datetime": { id: "screen-datetime", title: "Tarikh & masa",       eyebrow: "Langkah 3 daripada 5", step: 3 },
    "booking/details":  { id: "screen-details",  title: "Maklumat pesakit",    eyebrow: "Langkah 4 daripada 5", step: 4 },
    "booking/review":   { id: "screen-review",   title: "Semak tempahan",      eyebrow: "Langkah 5 daripada 5", step: 5 },
    "booking/success":  { id: "screen-success",  title: "Tempahan berjaya",    eyebrow: "Selesai",              step: 6 },
    "settings":         { id: "screen-settings", title: "Tetapan",             eyebrow: "Akaun pesakit",        step: 0 }
  };

  const ORDER = Object.keys(ROUTES);
  const $ = (id) => document.getElementById(id);

  const state = () => (window.TechaamBooking && window.TechaamBooking.state) || {};
  const formOk = () => Boolean(window.TechaamBooking && window.TechaamBooking.canProceed &&
    window.TechaamBooking.canProceed().ok);

  let current = null;
  let lastStep = 0;

  /* ---------------------------------------------------------------- guard */
  function guard(route) {
    const s = state();
    if (route === "booking/dentist" && !s.service) return "booking/service";
    if (route === "booking/datetime" && !s.service) return "booking/service";
    if (route === "booking/details" && !s.slot) return "booking/datetime";
    if (route === "booking/review" && (!s.slot || !formOk())) return "booking/details";
    if (route === "booking/success" && !s.lastBooking) return "booking/review";
    return null;
  }

  /* --------------------------------------------------------------- render */
  function paint(route) {
    const meta = ROUTES[route];

    document.querySelectorAll(".screen").forEach((el) => {
      const on = el.id === meta.id;
      el.hidden = false; // visibility is owned by CSS; the attribute would force display:none
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-hidden", on ? "false" : "true");
    });

    // header
    const title = $("hdrTitle");
    const eyebrow = $("hdrEyebrow");
    const back = $("hdrBack");
    const steps = $("hdrSteps");
    if (title) title.textContent = meta.title;
    if (eyebrow) eyebrow.textContent = meta.eyebrow;
    if (back) back.hidden = route === "home";
    if (steps) {
      steps.hidden = meta.step === 0;
      [...steps.children].forEach((dot, i) => dot.classList.toggle("on", i < Math.min(meta.step, 5)));
    }

    // bottom nav
    document.querySelectorAll(".app-nav a[data-nav]").forEach((a) => {
      const isBooking = meta.step > 0;
      const active = (a.dataset.nav === "home" && route === "home") ||
                     (a.dataset.nav === "booking" && isBooking) ||
                     (a.dataset.nav === "settings" && route === "settings");
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    paintAction();

    // the address bar always names the screen that is actually showing
    const target = "#/" + route;
    if (location.hash !== target) history.replaceState({ route }, "", target);

    // scroll + focus
    const screen = $(meta.id);
    if (screen) {
      screen.scrollTop = 0;
      const heading = screen.querySelector("h1, h2");
      if (heading) {
        heading.setAttribute("tabindex", "-1");
        heading.focus({ preventScroll: true });
      }
    }
  }

  /* ------------------------------------------------------------------ go */
  function go(route, opts = {}) {
    if (!ROUTES[route]) route = "home";

    // resolve the guard chain until a step is actually satisfiable
    let redirect = guard(route);
    let hops = 0;
    while (redirect && hops++ < 5) {
      route = redirect;
      redirect = guard(route);
    }

    if (route === current) {
      paint(route);
      return;
    }

    const dir = opts.dir || (ROUTES[route].step < lastStep ? "back" : "fwd");
    const screens = $("screens");
    if (screens) screens.dataset.dir = dir;

    if (current) {
      const prev = $(ROUTES[current].id);
      if (prev) prev.classList.add("is-leaving");
      setTimeout(() => { if (prev) prev.classList.remove("is-leaving"); }, 260);
    }

    lastStep = ROUTES[route].step;
    current = route;
    paint(route);

    const hash = "#/" + route;
    if (location.hash !== hash) {
      if (opts.silent) history.replaceState({ route }, "", hash);
      else history.pushState({ route }, "", hash);
    }
  }

  function back() {
    const s = ROUTES[current] ? ROUTES[current].step : 0;
    if (s <= 1) { go("home"); return; }
    const prevRoute = Object.keys(ROUTES).find((r) => ROUTES[r].step === s - 1);
    go(prevRoute || "home", { dir: "back" });
  }

  /* ----------------------------------------------------- action bar */
  const ACTIONS = {
    "booking/service":  { label: "Seterusnya · Pilih doktor", to: "booking/dentist",  ready: (s) => !!s.service },
    "booking/dentist":  { label: "Seterusnya · Pilih masa",   to: "booking/datetime", ready: (s) => !!s.service },
    "booking/datetime": { label: "Seterusnya · Maklumat",     to: "booking/details",  ready: (s) => !!s.slot },
    "booking/details":  { label: "Seterusnya · Semak",        to: "booking/review",   ready: (s) => !!(s.slot && formOk()) },
    "booking/review":   { label: "", to: null, ready: () => false }
  };

  function paintAction() {
    const bar = $("appAction");
    const next = $("actionNext");
    const confirm = $("confirmBtn");
    const note = $("confirmNote");
    if (!bar) return;

    const a = ACTIONS[current];
    if (!a) { bar.hidden = true; return; }

    bar.hidden = false;
    const isReview = current === "booking/review";
    if (next) next.hidden = isReview;
    if (confirm) confirm.hidden = !isReview;
    if (note) note.hidden = !isReview;

    if (!isReview && next) {
      next.textContent = a.label;
      next.disabled = !a.ready(state());
    }
  }

  /* --------------------------------------------------------- contextual */
  function syncChrome() {
    const s = state();

    const ctxTreatment = $("ctxTreatment");
    if (ctxTreatment) ctxTreatment.textContent = s.service ? s.service.service_name : "—";

    const ctxService = $("ctxService");
    if (ctxService) ctxService.textContent = s.service ? s.service.service_name : "—";

    const shown = s.slot || (s.lastBooking && s.lastBooking.slot) || null;
    const ctxDentist = $("ctxDentist");
    if (ctxDentist) ctxDentist.textContent = shown ? shown.dentist_name : "—";

    const ctxWhen = $("ctxWhen");
    if (ctxWhen) {
      ctxWhen.textContent = shown
        ? new Intl.DateTimeFormat("ms-MY", { timeZone: "Asia/Kuala_Lumpur", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })
            .format(new Date(shown.start_at))
        : "—";
    }

    paintAction();
  }

  /* ------------------------------------------------------------- wiring */
  function wire() {
    const on = (id, fn) => { const el = $(id); if (el) el.addEventListener("click", fn); };

    on("startBooking", () => go("booking/service"));
    on("actionNext", () => {
      const a = ACTIONS[current];
      if (!a || !a.to) return;
      if ($("actionNext") && $("actionNext").disabled) return;
      go(a.to);
    });
    on("backHome", () => go("home", { dir: "back" }));
    // deterministic: one step back in the booking flow, never a history overshoot
    on("hdrBack", () => back());

    const fullName = $("fullName");
    if (fullName) fullName.addEventListener("input", syncChrome);

    window.addEventListener("booking:change", syncChrome);
    window.addEventListener("booking:booked", () => go("booking/success"));

    window.addEventListener("hashchange", () => {
      const route = (location.hash.replace(/^#\/?/, "") || "home").replace(/\/$/, "");
      go(route || "home", { silent: true });
    });

    window.addEventListener("popstate", () => {
      const route = (location.hash.replace(/^#\/?/, "") || "home").replace(/\/$/, "");
      go(route || "home", { silent: true, dir: "back" });
    });

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && current !== "home") back();
    });
  }

  /* --------------------------------------------------------------- boot */
  window.Nav = {
    go,
    back,
    sync: syncChrome,
    get route() { return current; }
  };

  function boot() {
    wire();
    syncChrome();
    const initial = (location.hash.replace(/^#\/?/, "") || "home").replace(/\/$/, "");
    // guards apply on a cold load too: a deep link without the earlier answers
    // lands on the earliest legitimate step instead of an empty screen
    go(initial || "home", { silent: true });
  }

  if (document.readyState === "complete") setTimeout(boot, 0);
  else window.addEventListener("load", () => setTimeout(boot, 0));
})();

/* ---------------- patient settings: language + log out ---------------- */
(function initPatientSettings() {
  const ms = document.getElementById("setLangMs");
  const en = document.getElementById("setLangEn");
  const out = document.getElementById("patientLogout");
  if (!ms || !en || !out) return;

  function paintLang() {
    const cur = window.i18n ? i18n.getLocale() : "ms-MY";
    [[ms, "ms-MY"], [en, "en"]].forEach(function (pair) {
      const on = pair[1] === cur || (pair[1] === "ms-MY" && String(cur).indexOf("ms") === 0);
      pair[0].classList.toggle("is-selected", on);
      pair[0].setAttribute("aria-pressed", on ? "true" : "false");
    });
  }
  function setLang(code) {
    if (!window.i18n) return;
    const r = i18n.setLocale(code);
    if (r && r.then) r.then(paintLang).catch(paintLang); else setTimeout(paintLang, 250);
  }
  ms.addEventListener("click", () => setLang("ms-MY"));
  en.addEventListener("click", () => setLang("en"));
  document.addEventListener("dentaflow:localechange", paintLang);
  paintLang();

  out.addEventListener("click", async function () {
    out.disabled = true;
    out.textContent = "…";
    try {
      await fetch("/local/patient-logout", { method: "POST", credentials: "same-origin" });
    } catch (e) { /* offline: still send the patient home */ }
    // hard navigate: a reload would restore the previous hash and leave the patient on Settings
    window.location.replace("index.html#/home");
  });
})();
