/* DentaFlow — staff mobile application (V8)
   Router + data binding for: dashboard, appointments, detail, calendar,
   dentists, chairs, services, analytics, settings.
   All reads/writes go through the existing n8n endpoints. */

(() => {
  const $ = (id) => document.getElementById(id);
  const TZ = "Asia/Kuala_Lumpur";
  let authed = false;
  const key = () => (authed ? "local-session" : "");

  const LABEL = {
    PENDING_CONFIRMATION: "Menunggu",
    CONFIRMED: "Disahkan",
    CHECKED_IN: "Daftar masuk",
    IN_PROGRESS: "Rawatan",
    COMPLETED: "Selesai",
    CANCELLED: "Batal",
    NO_SHOW: "Tidak hadir"
  };
  // status labels come from the locale dictionary; the object stays as the fallback
  const BASE_LABEL = Object.assign({}, LABEL);
  function localizeStatusLabels() {
    if (!window.i18n) return;
    Object.keys(BASE_LABEL).forEach((code) => {
      const translated = i18n.t("statuses." + code);
      LABEL[code] = translated && translated !== "statuses." + code ? translated : BASE_LABEL[code];
    });
  }
  function onLocaleChanged() {
    localizeStatusLabels();
    if (authed && state.route && state.route !== "login") {
      go(state.route, { silent: true });   // re-render the current screen from state, never reload
    }
  }
  document.addEventListener("dentaflow:localechange", onLocaleChanged);
  document.addEventListener("dentaflow:i18ndready", () => {
    localizeStatusLabels();
    if (authed && state.route && state.route !== "login") go(state.route, { silent: true });
  });
  if (window.i18n) {
    i18n.init().then(localizeStatusLabels).catch(localizeStatusLabels);
  }

  const CHIP = {
    PENDING_CONFIRMATION: "chip--pending",
    CONFIRMED: "chip--confirmed",
    CHECKED_IN: "chip--done",
    IN_PROGRESS: "chip--done",
    COMPLETED: "chip--done",
    CANCELLED: "chip--error",
    NO_SHOW: "chip--error"
  };

  const ROUTES = {
    "login":            { id: "screen-login",      title: "DentaFlow",        eyebrow: "Tempahan Mudah, Senyuman Indah" },
    "dashboard":           { id: "screen-dashboard",     title: "Papan Staf",       eyebrow: "Hari operasi" },
    "appointments":        { id: "screen-appointments",  title: "Temujanji",        eyebrow: "Pengurusan" },
    "appointments/detail": { id: "screen-detail",        title: "Butiran",          eyebrow: "Temujanji" },
    "calendar":            { id: "screen-calendar",      title: "Kalendar",         eyebrow: "Jadual klinik" },
    "more":                { id: "screen-more",          title: "Lagi",             eyebrow: "Modul" },
    "dentists":            { id: "screen-dentists",      title: "Doktor",           eyebrow: "Konfigurasi" },
    "chairs":              { id: "screen-chairs",        title: "Kerusi rawatan",   eyebrow: "Konfigurasi" },
    "services":            { id: "screen-services",      title: "Perkhidmatan",     eyebrow: "Konfigurasi" },
    "analytics":           { id: "screen-analytics",     title: "Analitik",         eyebrow: "Prestasi" },
    "settings":            { id: "screen-settings",      title: "Tetapan",          eyebrow: "Sistem" },
    "booking/patient":    { id: "screen-sb-patient",   title: "Tempahan baharu",  eyebrow: "Kaunter" },
    "booking/slot":       { id: "screen-sb-slot",      title: "Rawatan & masa",   eyebrow: "Kaunter" },
    "booking/confirm":    { id: "screen-sb-confirm",   title: "Semak tempahan",   eyebrow: "Kaunter" },
    "dentists/hours":     { id: "screen-hours",        title: "Waktu bekerja",    eyebrow: "Doktor" },
    "dentists/leave":     { id: "screen-blocks",       title: "Cuti doktor",      eyebrow: "Doktor" },
    "chairs/downtime":    { id: "screen-blocks",       title: "Penyelenggaraan kerusi", eyebrow: "Kerusi" },
    "patients":           { id: "screen-patients",     title: "Pesakit",          eyebrow: "Direktori" },
    "patients/profile":   { id: "screen-patient",      title: "Profil pesakit",   eyebrow: "Pesakit" },
  };

  const seq = { dash: 0, appt: 0, cal: 0, ana: 0, cat: 0, pat: 0 };

  const state = {
    route: null,
    day: null,
    filter: "",
    search: "",
    anaMode: "all",
    anaClass: "ALL",
    weekStart: null,
    calDay: null,
    dentistFilter: "",
    patQuery: "",
    patientId: "",
    sb: { mode: "existing", patient: null, query: "", service: null, dentistId: "", date: null, slot: null, rescheduleOf: null, result: null },
    list: [],
    selected: null,
    cat: { dentists: [], chairs: [], services: [] }
  };

  /* ------------------------------ helpers ------------------------------ */
  function isoToday() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  }
  function shiftDate(iso, delta) {
    const d = new Date(iso + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  }
  function mondayOf(iso) {
    const d = new Date(iso + "T00:00:00Z");
    return shiftDate(iso, -((d.getUTCDay() + 6) % 7));
  }
  function dayLabel(iso) {
    return new Intl.DateTimeFormat("ms-MY", { weekday: "short", day: "numeric", month: "short" })
      .format(new Date(iso + "T00:00:00Z"));
  }
  function timeOf(v) {
    const n = Date.parse(v);
    if (isNaN(n)) return "--:--";
    return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(n));
  }
  function esc(v) {
    return String(v === undefined || v === null ? "" : v)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function toast(msg, bad) {
    const m = $("sheetMsg");
    if (m) { m.textContent = msg; m.style.color = bad ? "var(--error)" : "var(--success)"; }
  }

  /* ------------------------------- router ------------------------------ */
  function go(route, opts = {}) {
    if (!ROUTES[route]) route = "dashboard";
    if (!authed && route !== "login") route = "login";
    if (authed && route === "login") route = "dashboard";

    const meta = ROUTES[route];
    const dir = opts.dir || (state.route && ROUTES[route] ? "fwd" : "fwd");
    $("screens").dataset.dir = dir;

    document.querySelectorAll(".screen").forEach((el) => {
      const on = el.id === meta.id;
      el.hidden = false;
      el.classList.toggle("is-active", on);
      el.setAttribute("aria-hidden", on ? "false" : "true");
    });

    $("hdrTitle").textContent = meta.title;
    $("hdrEyebrow").textContent = meta.eyebrow;
    $("hdrBack").hidden = ["dashboard", "login"].indexOf(route) !== -1;

    const navKey = ["dentists", "chairs", "services", "analytics", "settings", "patients", "patients/profile",
      "booking/patient", "booking/slot", "booking/confirm", "dentists/hours", "dentists/leave", "chairs/downtime"].indexOf(route) !== -1
      ? "more"
      : (route === "appointments/detail" ? "appointments" : route);

    document.querySelectorAll(".app-nav a[data-nav]").forEach((a) => {
      const active = a.dataset.nav === navKey;
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });

    state.route = route;
    if (location.hash !== "#/" + route) {
      if (opts.silent) history.replaceState({ route }, "", "#/" + route);
      else history.pushState({ route }, "", "#/" + route);
    }

    const screen = $(meta.id);
    if (screen) screen.scrollTop = 0;

    enter(route);
  }

  function enter(route) {
    if (route === "login") { const i = $("keyInput"); if (i) { i.value = ""; i.focus(); } prepareLoginScreen(); return; }
    if (route === "dashboard") loadDashboard();
    if (route === "appointments") loadAppointments();
    if (route === "appointments/detail") renderDetail();
    if (route === "calendar") loadCalendar();
    if (route === "more") loadMore();
    if (route === "dentists" || route === "chairs" || route === "services") loadCatalogue();
    if (route === "analytics") loadAnalytics();
    if (route === "dentists/hours") renderHours();
    if (route === "dentists/leave" || route === "chairs/downtime") renderBlocks(route);
    if (route === "booking/patient") renderSbPatients();
    if (route === "booking/slot") renderSbSlot();
    if (route === "booking/confirm") renderSbConfirm();
    if (route === "patients") loadPatients();
    if (route === "patients/profile") renderProfile();
    if (route === "settings") { loadSettings(); loadSettingsForm(); }
  }

  /* ------------------------------ rendering ---------------------------- */
  function apptRow(a) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "appt";
    btn.innerHTML =
      '<span class="t">' + timeOf(a.start_at) + "</span>" +
      '<span class="mid"><strong>' + esc(a.service_name) + " · " + esc(a.patient_reference) + "</strong>" +
      "<span>" + esc(a.dentist_name) + " · " + esc(a.resource_name) + "</span></span>" +
      '<span class="right"><span class="chip chip--status ' + (CHIP[a.status] || "chip--muted") + '">' +
      (LABEL[a.status] || a.status) + "</span></span>";
    btn.addEventListener("click", () => {
      state.selected = a;
      go("appointments/detail");
    });
    return btn;
  }

  function empty(text) {
    const p = document.createElement("p");
    p.className = "tiny muted";
    p.style.cssText = "text-align:center;margin:18px 0";
    p.textContent = text;
    return p;
  }

  /* ------------------------------ dashboard ---------------------------- */
  async function loadDashboard() {
    const mine = ++seq.dash;
    $("dashDate").textContent = dayLabel(state.day);
    const box = $("dashList");
    box.innerHTML = "";
    try {
      const res = await DentalAPI.staffDashboard(state.day);
      if (mine !== seq.dash) return;
      const d = res.data;
      $("kTotal").textContent = d.counts.total;
      $("kConfirmed").textContent = d.counts.confirmed;
      $("kActive").textContent = d.counts.in_progress + d.counts.checked_in;
      $("kDone").textContent = d.counts.completed;

      const pct = d.utilisation_percent === null ? 0 : d.utilisation_percent;
      $("utilPct").textContent = d.utilisation_percent === null ? "—" : pct + "%";
      $("utilNote").textContent = d.booked_minutes + " minit · " + d.chairs_active + " kerusi";
      $("utilFill").style.width = Math.max(0, Math.min(100, pct)) + "%";

      const list = (d.appointments || []).slice(0, 6);
      if (!list.length) box.appendChild(empty("Tiada temujanji pada tarikh ini."));
      list.forEach((a) => box.appendChild(apptRow(a)));
    } catch (e) {
      box.appendChild(empty("Ralat: " + e.message + " (" + e.code + ")"));
      if (e.code === "UNAUTHORIZED") { authed = false; DentalAPI.setLocalMode(false); go("login"); }
    }
  }

  /* ---------------------------- appointments --------------------------- */
  async function loadAppointments() {
    const mine = ++seq.appt;
    const box = $("apptList");
    box.innerHTML = "";
    $("apptCount").textContent = "…";
    try {
      const q = { date_from: state.day, date_to: state.day };
      if (state.filter) q.status = state.filter;
      const res = await DentalAPI.staffAppointments(q);
      if (mine !== seq.appt) return;
      box.innerHTML = "";
      let list = res.data.appointments || [];
      if (state.search) {
        const s = state.search.toLowerCase();
        list = list.filter((a) =>
          String(a.booking_reference).toLowerCase().includes(s) ||
          String(a.patient_reference).toLowerCase().includes(s));
      }
      state.list = list;
      $("apptCount").textContent = list.length + " rekod · " + dayLabel(state.day);
      if (!list.length) { box.appendChild(empty("Tiada temujanji sepadan.")); return; }
      list.forEach((a) => box.appendChild(apptRow(a)));

      document.querySelectorAll("#apptFilters .chip").forEach((c) => {
        c.classList.toggle("is-active", c.dataset.status === state.filter);
      });
    } catch (e) {
      $("apptCount").textContent = "—";
      box.appendChild(empty("Ralat: " + e.message + " (" + e.code + ")"));
    }
  }

  function renderDetail() {
    const a = state.selected;
    const box = $("detailBody");
    if (!a) { box.innerHTML = '<p class="tiny muted">Tiada rekod dipilih.</p>'; return; }

    box.innerHTML =
      '<article class="card glass detail-card">' +
        '<div class="eyebrow">Rujukan</div>' +
        '<div class="ref">' + esc(a.booking_reference) + "</div>" +
        '<div style="margin-top:6px"><span class="chip chip--status ' + (CHIP[a.status] || "chip--muted") + '">' +
          (LABEL[a.status] || a.status) + "</span></div>" +
        '<div class="mini-row"><span>Pesakit</span><strong id="detailPatient">' + esc(a.patient_reference) + "</strong></div>" +
        '<div class="mini-row" id="detailIcRow" hidden><span>No. KP</span><strong id="detailIc">—</strong></div>' +
        '<div class="mini-row"><span>Perkhidmatan</span><strong>' + esc(a.service_name) + "</strong></div>" +
        '<div class="mini-row"><span>Doktor</span><strong>' + esc(a.dentist_name) + "</strong></div>" +
        '<div class="mini-row"><span>Kerusi</span><strong>' + esc(a.resource_name) + "</strong></div>" +
        '<div class="mini-row"><span>Tarikh</span><strong>' + dayLabel(String(a.start_at).slice(0, 10)) + "</strong></div>" +
        '<div class="mini-row"><span>Masa</span><strong>' + timeOf(a.start_at) + " – " + timeOf(a.end_at) + "</strong></div>" +
      "</article>" +
      '<div class="card-actions" id="detailActions"></div>' +
      '<p class="tiny muted" id="detailMsg" style="text-align:center;margin-top:8px"></p>';

    const bar = $("detailActions");
    const add = (label, action, cls) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = cls || "btn-soft";
      b.textContent = label;
      b.addEventListener("click", () => doAction(a, action, b));
      bar.appendChild(b);
    };

    // enrich with the registered patient record when the reference is an internal id
    if (String(a.patient_reference || "").indexOf("PT-") === 0) {
      DentalAPI.patientProfile(a.patient_reference).then((res) => {
        const p = res.data.patient;
        const nameEl = $("detailPatient");
        const icRow = $("detailIcRow");
        const icEl = $("detailIc");
        if (nameEl && p.full_name) nameEl.textContent = p.full_name;
        if (icRow && icEl && p.ic_masked) { icEl.textContent = p.ic_masked; icRow.hidden = false; }
      }).catch(() => { /* keep the reference visible */ });
    }

    if (["CONFIRMED", "PENDING_CONFIRMATION", "CHECKED_IN"].indexOf(a.status) !== -1) {
      const rs = document.createElement("button");
      rs.type = "button";
      rs.className = "btn-soft";
      rs.textContent = "Jadual Semula";
      rs.addEventListener("click", () => {
        // preselect from the appointment itself, not from a catalogue that may still be loading
        const catSvc = (state.cat.services || []).filter((x) => x.service_name === a.service_name || x.service_code === a.service_code)[0] || null;
        const svc = catSvc || { service_code: a.service_code || "", service_name: a.service_name, duration_minutes: a.duration_minutes || 30 };
        const catDen = (state.cat.dentists || []).filter((x) => x.display_name === a.dentist_name)[0] || null;
        const denId = a.dentist_id || (catDen ? catDen.dentist_id : "");
        const klDay = new Date(Date.parse(a.start_at) + 8 * 3600000).toISOString().slice(0, 10);
        state.sb = { mode: "existing",
                     patient: { patient_id: a.patient_reference, full_name: a.patient_name || a.patient_reference },
                     query: "", service: svc, dentistId: denId, date: klDay, slot: null,
                     rescheduleOf: a, result: null, newName: "", newIc: "", newPhone: "" };
        go("booking/slot");
      });
      bar.appendChild(rs);
    }

    if (a.status === "PENDING_CONFIRMATION") add("Sahkan", "CONFIRM");
    if (a.status === "CONFIRMED") add("Daftar masuk", "CHECK_IN");
    if (a.status === "CHECKED_IN") add("Mula rawatan", "START");
    if (a.status === "IN_PROGRESS") add("Selesai", "COMPLETE");
    if (["CONFIRMED", "CHECKED_IN"].indexOf(a.status) !== -1) add("Tidak hadir", "NO_SHOW", "btn-danger");
    if (["PENDING_CONFIRMATION", "CONFIRMED", "CHECKED_IN"].indexOf(a.status) !== -1) add("Batal", "CANCEL", "btn-danger");
    if (!bar.children.length) bar.innerHTML = '<p class="tiny muted">Tiada tindakan untuk status ini.</p>';
  }

  async function doAction(a, action, btn) {
    if (action === "CANCEL" && !confirm("Batalkan temujanji " + a.booking_reference + "?")) return;
    btn.disabled = true;
    try {
      const res = await DentalAPI.action({ booking_reference: a.booking_reference, action: action, staff_key: key() });
      state.selected = Object.assign({}, a, res.data && res.data.status ? { status: res.data.status } : {});
      renderDetail();
      const m = $("detailMsg");
      if (m) { m.textContent = "Dikemas kini."; m.style.color = "var(--success)"; }
      loadDashboard();
    } catch (e) {
      const m = $("detailMsg");
      if (m) { m.textContent = e.message + " (" + e.code + ")"; m.style.color = "var(--error)"; }
    } finally {
      btn.disabled = false;
    }
  }

  /* ------------------------------ calendar ----------------------------- */
  async function loadCalendar() {
    const mine = ++seq.cal;
    const strip = $("weekStrip");
    strip.innerHTML = "";
    const days = [];
    for (let i = 0; i < 7; i++) days.push(shiftDate(state.weekStart, i));

    days.forEach((d) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = state.calDay === d ? "is-active" : "";
      const dt = new Date(d + "T00:00:00Z");
      b.innerHTML = "<span>" + new Intl.DateTimeFormat("ms-MY", { weekday: "short" }).format(dt) + "</span><b>" + dt.getUTCDate() + "</b>";
      b.addEventListener("click", () => { state.calDay = d; loadCalendar(); });
      strip.appendChild(b);
    });

    $("calRange").textContent = dayLabel(days[0]) + " – " + dayLabel(days[6]);

    try {
      const res = await DentalAPI.staffAppointments({ date_from: days[0], date_to: days[6] });
      if (mine !== seq.cal) return;
      let list = res.data.appointments || [];
      if (state.dentistFilter) list = list.filter((a) => a.dentist_id === state.dentistFilter);

      const sel = $("calDentist");
      if (sel.options.length <= 1) {
        const names = {};
        (res.data.appointments || []).forEach((a) => { names[a.dentist_id] = a.dentist_name; });
        Object.keys(names).forEach((id) => {
          const o = document.createElement("option");
          o.value = id; o.textContent = names[id];
          sel.appendChild(o);
        });
      }

      const box = $("calAgenda");
      box.innerHTML = "";
      const day = state.calDay || days[0];
      const today = list.filter((a) => String(a.start_at).slice(0, 10) === day)
        .sort((x, y) => Date.parse(x.start_at) - Date.parse(y.start_at));

      if (!today.length) { box.appendChild(empty("Tiada temujanji pada hari ini.")); return; }

      let lastHour = null;
      today.forEach((a) => {
        const h = timeOf(a.start_at).slice(0, 2);
        if (h !== lastHour) {
          const head = document.createElement("div");
          head.className = "agenda-day";
          head.textContent = h + ":00";
          box.appendChild(head);
          lastHour = h;
        }
        box.appendChild(apptRow(a));
      });
    } catch (e) {
      $("calAgenda").innerHTML = "";
      $("calAgenda").appendChild(empty("Ralat: " + e.message + " (" + e.code + ")"));
    }
  }

  /* ---------------------------- catalogue ------------------------------ */
  async function loadCatalogue() {
    const mine = ++seq.cat;
    try {
      const res = await DentalAPI.catalogue();
      if (mine !== seq.cat) return;
      state.cat = res.data;
      $("moreDentists").textContent = res.data.dentists.filter((x) => x.active).length + " aktif";
      $("moreChairs").textContent = res.data.chairs.filter((x) => x.active).length + " aktif";
      $("moreServices").textContent = res.data.services.filter((x) => x.active).length + " aktif";
      renderDentists();
      renderChairs();
      renderServices();
      renderSettings(res.data);
    } catch (e) {
      if (e.code === "UNAUTHORIZED") { authed = false; DentalAPI.setLocalMode(false); go("login"); }
    }
  }

  function entityCard(opts) {
    const el = document.createElement("article");
    el.className = "card glass entity";
    el.innerHTML =
      '<div class="entity-head">' +
        '<div class="grow"><strong>' + esc(opts.title) + "</strong><span>" + esc(opts.sub) + "</span></div>" +
      "</div>";
    const head = el.querySelector(".entity-head");

    const sw = document.createElement("button");
    sw.type = "button";
    sw.className = "switch" + (opts.active ? " is-on" : "");
    sw.setAttribute("aria-label", opts.active ? "Nyahaktifkan" : "Aktifkan");
    sw.setAttribute("aria-pressed", opts.active ? "true" : "false");
    sw.addEventListener("click", opts.onToggle);
    head.appendChild(sw);

    const acts = document.createElement("div");
    acts.className = "card-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "btn-soft";
    edit.textContent = "Sunting";
    edit.addEventListener("click", opts.onEdit);
    acts.appendChild(edit);
    el.appendChild(acts);
    return el;
  }

  function renderDentists() {
    const box = $("dentistCards");
    box.innerHTML = "";
    if (!state.cat.dentists.length) { box.appendChild(empty("Tiada doktor didaftarkan.")); return; }
    state.cat.dentists.forEach((d) => {
      box.appendChild(entityCard({
        title: d.display_name,
        sub: d.title + " · " + d.service_codes.length + " perkhidmatan" + (d.active ? "" : " · tidak aktif"),
        active: d.active,
        onToggle: () => save("dentist", "update", Object.assign({}, d, { active: !d.active })),
        onEdit: () => openDentist(d)
      }));
    });
  }

  function renderChairs() {
    const box = $("chairCards");
    box.innerHTML = "";
    if (!state.cat.chairs.length) { box.appendChild(empty("Tiada kerusi didaftarkan.")); return; }
    state.cat.chairs.forEach((c) => {
      box.appendChild(entityCard({
        title: c.resource_name,
        sub: c.resource_id + (c.active ? "" : " · tidak aktif"),
        active: c.active,
        onToggle: () => save("chair", "update", { resource_id: c.resource_id, resource_name: c.resource_name, resource_type: c.resource_type, active: !c.active }),
        onEdit: () => openChair(c)
      }));
    });
  }

  function renderServices() {
    const box = $("serviceCards");
    box.innerHTML = "";
    if (!state.cat.services.length) { box.appendChild(empty("Tiada perkhidmatan.")); return; }
    state.cat.services.forEach((s) => {
      box.appendChild(entityCard({
        title: s.service_name + " · " + s.duration_minutes + " min",
        sub: s.service_code + " · " + s.category + " · buffer " + s.clean_buffer_minutes + "m" + (s.active ? "" : " · tidak aktif"),
        active: s.active,
        onToggle: () => save("service", "update", Object.assign({}, s, { active: !s.active })),
        onEdit: () => openService(s)
      }));
    });
  }

  async function save(resource, mode, data) {
    try {
      await DentalAPI.saveCatalogue(resource, mode, data);
      await loadCatalogue();
      toast("");
      return true;
    } catch (e) {
      alert(e.message + " (" + e.code + ")");
      return false;
    }
  }

  /* ------------------------------- sheet ------------------------------- */
  let sheetHandler = null;

  function openSheet(title, fields, onSave) {
    $("sheetTitle").textContent = title;
    const body = $("sheetBody");
    body.innerHTML = "";
    fields.forEach((f) => {
      const wrap = document.createElement("div");
      wrap.className = "field" + (f.wide ? "" : "");
      const label = document.createElement("label");
      label.textContent = f.label;
      label.setAttribute("for", "f_" + f.name);
      wrap.appendChild(label);

      let input;
      if (f.type === "select") {
        input = document.createElement("select");
        (f.options || []).forEach((o) => {
          const opt = document.createElement("option");
          opt.value = o.value; opt.textContent = o.label;
          input.appendChild(opt);
        });
      } else if (f.type === "textarea") {
        input = document.createElement("textarea");
        input.rows = 2;
      } else {
        input = document.createElement("input");
        input.type = f.type || "text";
        if (f.min !== undefined) input.min = f.min;
        if (f.max !== undefined) input.max = f.max;
      }
      input.id = "f_" + f.name;
      input.value = f.value === undefined || f.value === null ? "" : f.value;
      wrap.appendChild(input);
      body.appendChild(wrap);
    });

    $("sheetMsg").textContent = "";
    $("sheet").hidden = false;
    sheetHandler = onSave;
  }

  function closeSheet() {
    $("sheet").hidden = true;
    sheetHandler = null;
  }

  function fieldValue(name) {
    const el = $("f_" + name);
    return el ? el.value : "";
  }

  function openDentist(d) {
    const existing = d || { display_name: "", title: "Doktor Pergigian", service_codes: [], working_hours: "[]", active: true };
    openSheet(d ? "Sunting doktor" : "Doktor baharu", [
      { name: "display_name", label: "Nama paparan", value: existing.display_name },
      { name: "title", label: "Gelaran", value: existing.title },
      { name: "service_codes", label: "Kod perkhidmatan (pisah koma)", value: (existing.service_codes || []).join(",") },
      { name: "active", label: "Status", type: "select", value: String(existing.active),
        options: [{ value: "true", label: "Aktif" }, { value: "false", label: "Tidak aktif" }] }
    ], async () => {
      const data = {
        display_name: fieldValue("display_name"),
        title: fieldValue("title"),
        service_codes: fieldValue("service_codes").split(",").map((s) => s.trim()).filter(Boolean),
        active: fieldValue("active") === "true"
      };
      if (existing.dentist_id) data.dentist_id = existing.dentist_id;
      const ok = await save("dentist", existing.dentist_id ? "update" : "insert", data);
      if (ok) closeSheet();
    });

    if (d) {
      const body = $("sheetBody");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn-soft btn-block";
      btn.style.marginTop = "10px";
      btn.textContent = "Waktu bekerja & rehat";
      btn.addEventListener("click", () => { closeSheet(); openHours(d); });
      body.appendChild(btn);

      const lv = document.createElement("button");
      lv.type = "button";
      lv.className = "btn-soft btn-block";
      lv.style.marginTop = "8px";
      lv.textContent = "Cuti & ketidakhadiran";
      lv.addEventListener("click", () => { closeSheet(); state.dentistEdit = d; go("dentists/leave"); });
      body.appendChild(lv);
    }
  }

  function openChair(c) {
    const existing = c || { resource_name: "", resource_type: "DENTAL_CHAIR", active: true };
    openSheet(c ? "Sunting kerusi" : "Kerusi baharu", [
      { name: "resource_name", label: "Nama kerusi", value: existing.resource_name },
      { name: "resource_type", label: "Jenis", value: existing.resource_type },
      { name: "active", label: "Status", type: "select", value: String(existing.active),
        options: [{ value: "true", label: "Aktif" }, { value: "false", label: "Tidak aktif" }] }
    ], async () => {
      const data = {
        resource_name: fieldValue("resource_name"),
        resource_type: fieldValue("resource_type") || "DENTAL_CHAIR",
        active: fieldValue("active") === "true"
      };
      if (existing.resource_id) data.resource_id = existing.resource_id;
      const ok = await save("chair", existing.resource_id ? "update" : "insert", data);
      if (ok) closeSheet();
    });

    if (c) {
      const body = $("sheetBody");
      const bt = document.createElement("button");
      bt.type = "button";
      bt.className = "btn-soft btn-block";
      bt.style.marginTop = "8px";
      bt.textContent = "Penyelenggaraan / downtime";
      bt.addEventListener("click", () => { closeSheet(); state.chairEdit = c; go("chairs/downtime"); });
      body.appendChild(bt);
    }
  }

  function openService(s) {
    const existing = s || { service_name: "", service_code: "", category: "Umum", duration_minutes: 30, prep_buffer_minutes: 5, clean_buffer_minutes: 5, active: true };
    openSheet(s ? "Sunting perkhidmatan" : "Perkhidmatan baharu", [
      { name: "service_name", label: "Nama", value: existing.service_name },
      { name: "service_code", label: "Kod (huruf besar)", value: existing.service_code },
      { name: "category", label: "Kategori", value: existing.category },
      { name: "duration_minutes", label: "Tempoh (minit)", type: "number", min: 5, max: 480, value: existing.duration_minutes },
      { name: "prep_buffer_minutes", label: "Buffer sebelum", type: "number", min: 0, max: 120, value: existing.prep_buffer_minutes },
      { name: "clean_buffer_minutes", label: "Buffer selepas", type: "number", min: 0, max: 120, value: existing.clean_buffer_minutes },
      { name: "active", label: "Status", type: "select", value: String(existing.active),
        options: [{ value: "true", label: "Aktif" }, { value: "false", label: "Tidak aktif" }] }
    ], async () => {
      const data = {
        service_name: fieldValue("service_name"),
        service_code: fieldValue("service_code"),
        category: fieldValue("category"),
        duration_minutes: Number(fieldValue("duration_minutes")),
        prep_buffer_minutes: Number(fieldValue("prep_buffer_minutes")),
        clean_buffer_minutes: Number(fieldValue("clean_buffer_minutes")),
        active: fieldValue("active") === "true"
      };
      if (existing.service_id) data.service_id = existing.service_id;
      const ok = await save("service", existing.service_id ? "update" : "insert", data);
      if (ok) closeSheet();
    });
  }

  /* ------------------------------- patients ---------------------------- */
  async function loadPatients() {
    const mine = ++seq.pat;
    const box = $("patList");
    box.innerHTML = "";
    $("patCount").textContent = "…";
    try {
      const res = await DentalAPI.staffPatients(state.patQuery || "");
      if (mine !== seq.pat) return;
      const list = res.data.patients || [];
      $("patCount").textContent = list.length + " pesakit";
      $("morePatients").textContent = list.length + " berdaftar";
      if (!list.length) {
        box.appendChild(empty("Tiada pesakit sepadan. Daftar melalui halaman pesakit."));
        return;
      }
      list.forEach((p) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "appt";
        el.innerHTML = '<span class="mid"><strong>' + esc(p.full_name || "(tanpa nama)") + "</strong>" +
          "<span>" + esc(p.patient_id) + " · " + esc(p.ic_masked) + "</span></span>" +
          '<span class="right"><span class="chip chip--status chip--done">' + (p.appointments || 0) + " temu</span></span>";
        el.addEventListener("click", () => { state.patientId = p.patient_id; go("patients/profile"); });
        box.appendChild(el);
      });
    } catch (e) {
      $("patCount").textContent = "—";
      box.appendChild(empty("Ralat: " + e.message + " (" + e.code + ")"));
    }
  }

  async function renderProfile() {
    const box = $("profileBody");
    if (!state.patientId) { box.innerHTML = '<p class="tiny muted">Tiada pesakit dipilih.</p>'; return; }
    box.innerHTML = '<p class="tiny muted">Memuatkan…</p>';
    try {
      const res = await DentalAPI.patientProfile(state.patientId);
      const d = res.data;
      const p = d.patient;
      const group = (title, rows) => {
        if (!rows.length) return "";
        return '<div class="section-head" style="margin:14px 0 6px"><h3>' + title + "</h3><span class=\"tiny muted\">" + rows.length + "</span></div>" +
          rows.map((a) => '<div class="appt" style="cursor:default">' +
            '<span class="t">' + timeOf(a.start_at) + '</span>' +
            '<span class="mid"><strong>' + esc(a.service_name) + "</strong><span>" +
            dayLabel(String(a.start_at).slice(0, 10)) + " · " + esc(a.dentist_name) + "</span></span>" +
            '<span class="right"><span class="chip chip--status ' + (CHIP[a.status] || "chip--muted") + '">' +
            (LABEL[a.status] || a.status) + "</span></span></div>").join("");
      };

      box.innerHTML =
        '<article class="card glass detail-card">' +
          '<div class="eyebrow">Pesakit</div>' +
          '<div class="ref">' + esc(p.patient_id) + "</div>" +
          '<div class="mini-row"><span>Nama</span><strong>' + esc(p.full_name || "(tanpa nama)") + "</strong></div>" +
          '<div class="mini-row"><span>No. KP</span><strong>' + esc(p.ic_masked) + "</strong></div>" +
          '<div class="mini-row"><span>Telefon</span><strong>' + esc(p.phone_masked) + "</strong></div>" +
          '<div class="mini-row"><span>Sumber</span><strong>' + esc(p.record_source || "—") + "</strong></div>" +
        "</article>" +
        group("Akan datang", d.upcoming) +
        group("Selesai", d.completed) +
        group("Batal / tidak hadir", d.cancelled);
    } catch (e) {
      box.innerHTML = '<p class="tiny" style="color:var(--error)">Ralat: ' + esc(e.message) + "</p>";
    }
  }


  /* ------------------------- staff-assisted booking -------------------- */
  const sbOk = () => {
    const f = state.sb;
    const digits = (v) => String(v || "").replace(/[^0-9]/g, "");
    return {
      name: (f.newName || "").replace(/\s+/g, " ").trim(),
      ic: digits(f.newIc),
      phone: digits(f.newPhone)
    };
  };

  function startBooking() {
    state.sb = { mode: "existing", patient: null, query: "", service: null, dentistId: "", date: isoToday(), slot: null, rescheduleOf: null, result: null,
                 newName: "", newIc: "", newPhone: "" };
    go("booking/patient");
  }

  async function renderSbPatients() {
    const box = $("sbPatientList");
    if (!box) return;
    box.innerHTML = '<p class="tiny muted">Memuatkan…</p>';
    try {
      const res = await DentalAPI.staffPatients(state.sb.query || "");
      const list = res.data.patients || [];
      box.innerHTML = "";
      if (!list.length) { box.appendChild(empty("Tiada pesakit. Guna tab Pesakit baharu.")); return; }
      list.forEach((p) => {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "appt";
        el.innerHTML = '<span class="mid"><strong>' + esc(p.full_name || "(tanpa nama)") + "</strong><span>" +
          esc(p.patient_id) + " · " + esc(p.ic_masked) + "</span></span>" +
          '<span class="right"><span class="chip chip--status chip--done">Pilih</span></span>';
        el.addEventListener("click", () => { state.sb.patient = p; go("booking/slot"); });
        box.appendChild(el);
      });
    } catch (e) {
      box.innerHTML = "";
      box.appendChild(empty("Ralat: " + e.message + " (" + e.code + ")"));
    }
  }

  async function registerSbPatient() {
    const v = sbOk();
    const msg = $("sbIcMsg");
    if (v.name.length < 2) { if (msg) { msg.textContent = "Nama penuh diperlukan."; msg.className = "tiny field-msg is-error"; } return; }
    if (v.ic.length !== 12) { if (msg) { msg.textContent = "No. kad pengenalan mesti 12 digit."; msg.className = "tiny field-msg is-error"; } return; }
    let phone = v.phone;
    if (phone.indexOf("60") === 0) phone = phone.slice(2);
    else if (phone.indexOf("0") === 0) phone = phone.slice(1);
    if (phone.length < 9 || phone.length > 10) {
      const pm = $("sbPhoneMsg");
      if (pm) { pm.textContent = "Nombor telefon tidak sah."; pm.className = "tiny field-msg is-error"; }
      return;
    }
    try {
      const res = await DentalAPI.registerPatient({ full_name: v.name, identification_number: v.ic, phone_number: v.phone });
      state.sb.patient = res.data;
      go("booking/slot");
    } catch (e) {
      const pm = $("sbPhoneMsg");
      if (pm) { pm.textContent = e.message; pm.className = "tiny field-msg is-error"; }
    }
  }

  async function renderSbSlot() {
    const line = $("sbPatientLine");
    if (line) line.textContent = state.sb.rescheduleOf
      ? "Jadual semula " + state.sb.rescheduleOf.booking_reference
      : (state.sb.patient ? state.sb.patient.full_name + " · " + state.sb.patient.patient_id : "—");

    if (!state.cat.services.length) { try { const c = await DentalAPI.catalogue(); state.cat = c.data; } catch (e) { /* chips stay empty */ } }
    if (state.sb.service && !state.sb.service.service_id) {
      const real = state.cat.services.filter((x) => x.service_code === state.sb.service.service_code ||
        x.service_name === state.sb.service.service_name)[0];
      if (real) state.sb.service = real;
    }

    const chips = $("sbServices");
    chips.innerHTML = "";
    state.cat.services.filter((x) => x.active).forEach((svc) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip" + (state.sb.service && state.sb.service.service_code === svc.service_code ? " is-active" : "");
      b.textContent = svc.service_name + " · " + svc.duration_minutes + "m";
      b.addEventListener("click", () => { state.sb.service = svc; state.sb.slot = null; renderSbSlot(); });
      chips.appendChild(b);
    });

    const sel = $("sbDentist");
    if (sel.options.length <= 1) {
      state.cat.dentists.filter((d) => d.active).forEach((d) => {
        const o = document.createElement("option");
        o.value = d.dentist_id; o.textContent = d.display_name;
        sel.appendChild(o);
      });
      sel.value = state.sb.dentistId || "";
    }

    const strip = $("sbDays");
    strip.innerHTML = "";
    if (!state.sb.date) state.sb.date = isoToday();
    for (let i = 0; i < 7; i++) {
      const d = shiftDate(isoToday(), i);
      const b = document.createElement("button");
      b.type = "button";
      b.className = state.sb.date === d ? "is-active" : "";
      const dt = new Date(d + "T00:00:00Z");
      b.innerHTML = "<span>" + new Intl.DateTimeFormat("ms-MY", { weekday: "short" }).format(dt) + "</span><b>" + dt.getUTCDate() + "</b>";
      b.addEventListener("click", () => { state.sb.date = d; state.sb.slot = null; renderSbSlot(); });
      strip.appendChild(b);
    }

    const grid = $("sbSlots");
    const note = $("sbSlotCount");
    grid.innerHTML = "";
    if (!state.sb.service) { if (note) note.textContent = "Pilih rawatan dahulu."; return; }
    if (note) note.textContent = "Menyemak slot…";
    try {
      const res = await DentalAPI.availability(state.sb.service.service_code, state.sb.date, state.sb.dentistId);
      const slots = res.data.slots || [];
      if (note) note.textContent = slots.length + " slot kosong · " + dayLabel(state.sb.date);
      if (!slots.length) { grid.innerHTML = '<p class="tiny muted">Tiada slot pada tarikh ini.</p>'; return; }
      slots.slice(0, 24).forEach((sl) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "slot";
        b.textContent = timeOf(sl.start_at);
        b.addEventListener("click", () => { state.sb.slot = sl; go("booking/confirm"); });
        grid.appendChild(b);
      });
    } catch (e) {
      if (note) note.textContent = "Ralat: " + e.message;
    }
  }

  function renderSbConfirm() {
    const box = $("sbSummary");
    const res = $("sbResult");
    if (res) res.innerHTML = "";
    const f = state.sb;
    if (!f.slot || !f.service) { box.innerHTML = '<p class="tiny muted">Pilih slot dahulu.</p>'; return; }
    const who = f.patient ? f.patient.full_name + " · " + f.patient.patient_id : "—";
    box.innerHTML =
      '<article class="card glass detail-card">' +
        '<div class="eyebrow">Ringkasan</div>' +
        '<div class="mini-row"><span>Pesakit</span><strong>' + esc(who) + "</strong></div>" +
        '<div class="mini-row"><span>Rawatan</span><strong>' + esc(f.service.service_name) + "</strong></div>" +
        '<div class="mini-row"><span>Doktor</span><strong>' + esc(f.slot.dentist_name) + "</strong></div>" +
        '<div class="mini-row"><span>Masa</span><strong>' + dayLabel(f.date) + " · " + timeOf(f.slot.start_at) + "</strong></div>" +
        '<div class="mini-row"><span>Tempoh</span><strong>' + f.service.duration_minutes + " minit</strong></div>" +
      "</article>" +
      '<button class="btn-primary btn-block" type="button" id="sbSubmit" style="margin-top:12px">' +
      (f.rescheduleOf ? "Sahkan jadual semula" : "Sahkan tempahan") + "</button>" +
      '<p class="tiny muted" id="sbMsg" style="text-align:center;margin-top:8px"></p>';
    $("sbSubmit").addEventListener("click", submitSb);
  }

  async function submitSb() {
    const f = state.sb;
    const btn = $("sbSubmit");
    const msg = $("sbMsg");
    btn.disabled = true;
    btn.textContent = "Menyimpan…";
    try {
      if (f.rescheduleOf) {
        const res = await DentalAPI.action({ booking_reference: f.rescheduleOf.booking_reference, action: "RESCHEDULE", start_at: f.slot.start_at });
        state.sb.result = { reference: res.data.new_booking_reference, slot: f.slot, service: f.service, rescheduled: true };
      } else {
        const res = await DentalAPI.book({
          service_code: f.service.service_code,
          start_at: f.slot.start_at,
          patient_reference: f.patient.patient_id,
          dentist_id: f.slot.dentist_id,
          resource_id: f.slot.resource_id,
          idempotency_key: "staff-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8)
        });
        state.sb.result = { reference: res.data.booking_reference, slot: res.data, service: f.service, rescheduled: false };
      }
      const r = state.sb.result;
      $("sbResult").innerHTML =
        '<div class="success-wrap" style="padding-top:10px"><div class="success-badge" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg></div>' +
        "<h2>" + (r.rescheduled ? "Jadual dikemas kini" : "Tempahan berjaya") + "</h2>" +
        '<p class="num" style="font-size:1.2rem;margin:6px 0">' + esc(r.reference) + "</p>" +
        '<p class="tiny muted">' + esc(r.slot.dentist_name) + " · " + esc(r.slot.resource_name) + " · " + timeOf(r.slot.start_at) + "</p>" +
        '<div class="success-actions" style="margin-top:12px">' +
        '<a class="btn btn-ghost btn-block" href="#/appointments">Lihat temujanji</a>' +
        '<button class="btn btn-primary btn-block" type="button" id="sbAgain">Tempahan baharu</button>' +
        "</div></div>";
      $("sbSummary").innerHTML = "";
      $("sbSubmit").remove();
      $("sbAgain").addEventListener("click", startBooking);
      loadDashboard();
    } catch (e) {
      msg.textContent = e.message + " (" + e.code + ")";
      msg.style.color = "var(--error)";
      btn.disabled = false;
      btn.textContent = "Cuba lagi";
      if (e.code === "SLOT_TAKEN") { go("booking/slot"); }
    }
  }


  /* --------------------------- working hours --------------------------- */
  const DAYS = ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"];

  function parseHours(raw) {
    let arr = [];
    try { arr = JSON.parse(raw || "[]"); } catch (e) { arr = []; }
    if (!Array.isArray(arr)) arr = [];
    return arr.filter((h) => h && h.start && h.end).map((h) => ({ dow: Number(h.dow), start: String(h.start), end: String(h.end) }));
  }

  function renderHours() {
    const d = state.dentistEdit;
    if (!d) { go("dentists", { dir: "back" }); return; }
    if (!state.hoursDraft) state.hoursDraft = parseHours(d.working_hours || d.working_hours_json);
    const who = $("hoursWho"); if (who) who.textContent = d.display_name || "";
    const grid = $("hoursGrid");
    grid.innerHTML = "";
    if (!state.hoursDraft.length && $("hoursMsg")) {
      $("hoursMsg").textContent = "Waktu bekerja belum ditetapkan.";
      $("hoursMsg").className = "tiny field-msg";
    }
    DAYS.forEach((label, dow) => {
      const rows = state.hoursDraft.filter((h) => h.dow === dow);
      const card = document.createElement("article");
      card.className = "card glass";
      card.style.padding = "12px";
      card.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px">' +
        "<strong>" + label + "</strong>" +
        '<label class="switch"><input type="checkbox" data-day="' + dow + '"' + (rows.length ? " checked" : "") + '><span>Tutup</span></label>' +
        "</div>" +
        '<div class="hours-rows" data-rows="' + dow + '"' + (rows.length ? "" : " hidden") + ' style="margin-top:8px"></div>';
      grid.appendChild(card);
      const holder = card.querySelector('[data-rows="' + dow + '"]');
      const periods = rows.length ? rows : [{ dow: dow, start: "09:00", end: "17:00" }];
      periods.forEach((per, i) => {
        const line = document.createElement("div");
        line.className = "hours-line";
        line.style.cssText = "display:flex;gap:8px;align-items:center;margin-bottom:6px";
        line.innerHTML =
          '<input type="time" data-dow="' + dow + '" data-idx="' + i + '" data-part="start" value="' + per.start + '">' +
          '<span class="tiny muted">hingga</span>' +
          '<input type="time" data-dow="' + dow + '" data-idx="' + i + '" data-part="end" value="' + per.end + '">';
        holder.appendChild(line);
      });
    });

    grid.querySelectorAll('input[type="checkbox"][data-day]').forEach((cb) => {
      cb.addEventListener("change", () => {
        const dow = Number(cb.dataset.day);
        const holder = grid.querySelector('[data-rows="' + dow + '"]');
        holder.hidden = !cb.checked;
        syncHoursDraft();
      });
    });
    grid.querySelectorAll('input[type="time"]').forEach((inp) => inp.addEventListener("change", syncHoursDraft));
  }

  function syncHoursDraft() {
    const out = [];
    document.querySelectorAll('#hoursGrid input[type="checkbox"][data-day]').forEach((cb) => {
      if (!cb.checked) { cb.parentElement.classList.remove("is-on"); return; }
      cb.parentElement.classList.add("is-on");
      const dow = Number(cb.dataset.day);
      document.querySelectorAll('#hoursGrid input[data-dow="' + dow + '"][data-part="start"]').forEach((st) => {
        const idx = st.dataset.idx;
        const en = document.querySelector('#hoursGrid input[data-dow="' + dow + '"][data-idx="' + idx + '"][data-part="end"]');
        if (st.value && en && en.value) out.push({ dow: dow, start: st.value, end: en.value });
      });
    });
    state.hoursDraft = out.sort((a, b) => a.dow - b.dow || a.start.localeCompare(b.start));
  }

  function validateHours(list) {
    for (const h of list) {
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(h.start) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(h.end)) return "Format masa tidak sah.";
      if (h.start >= h.end) return DAYS[h.dow] + ": waktu mula mesti sebelum waktu tamat.";
    }
    const byDay = {};
    for (const h of list) { (byDay[h.dow] = byDay[h.dow] || []).push(h); }
    for (const k in byDay) {
      const rows = byDay[k].sort((a, b) => a.start.localeCompare(b.start));
      for (let i = 1; i < rows.length; i++) {
        if (rows[i].start < rows[i - 1].end) return DAYS[k] + ": waktu bertindan.";
      }
    }
    return "";
  }

  async function saveHours() {
    syncHoursDraft();
    const msg = $("hoursMsg");
    const err = validateHours(state.hoursDraft);
    if (err) { msg.textContent = err; msg.className = "tiny field-msg is-error"; return; }
    const d = state.dentistEdit;
    try {
      await DentalAPI.saveCatalogue("dentist", "update", {
        dentist_id: d.dentist_id,
        display_name: d.display_name,
        service_codes: d.service_codes || [],
        active: d.active !== false,
        working_hours: JSON.stringify(state.hoursDraft)
      });
      d.working_hours = JSON.stringify(state.hoursDraft);
      d.working_hours_json = d.working_hours;
      state.hoursDraft = null;
      msg.textContent = "Jadual disimpan.";
      msg.className = "tiny field-msg";
      msg.style.color = "var(--success)";
    } catch (e) {
      msg.textContent = e.message + " (" + e.code + ")";
      msg.className = "tiny field-msg is-error";
    }
  }

  function openHours(d) {
    state.dentistEdit = d;
    state.hoursDraft = null;
    go("dentists/hours");
  }


  /* --------------------- blocks: leave & downtime ---------------------- */
  const blockCtx = () => (state.route === "chairs/downtime"
    ? { kind: "chair", target: state.chairEdit, idKey: "resource_id", nameKey: "resource_name" }
    : { kind: "dentist", target: state.dentistEdit, idKey: "dentist_id", nameKey: "display_name" });

  function ymd(d) { return d.toISOString().slice(0, 10); }

  async function renderBlocks() {
    const ctx = blockCtx();
    const t = ctx.target;
    if (!t) { go(ctx.kind === "chair" ? "chairs" : "dentists", { dir: "back" }); return; }
    const title = ctx.kind === "chair" ? "Penyelenggaraan kerusi" : "Cuti & ketidakhadiran";
    $("blkTitle").textContent = title;
    $("blkWho").textContent = t[ctx.nameKey] || "—";
    $("blkChip").textContent = ctx.kind === "chair" ? "Kerusi" : "Doktor";
    if (!$("blkStartDate").value) {
      const today = new Date();
      $("blkStartDate").value = ymd(today);
      $("blkEndDate").value = ymd(today);
    }
    await loadBlockList(ctx);
  }

  function blockWindow() {
    const full = $("blkFullDay").checked;
    const sd = $("blkStartDate").value, ed = $("blkEndDate").value;
    if (!sd || !ed) return null;
    if (full) {
      // a full day ends at 00:00 of the following day
      const s0 = new Date(sd + "T00:00:00Z");
      const e0 = new Date(ed + "T00:00:00Z");
      if (e0 <= s0) e0.setUTCDate(s0.getUTCDate() + 1);
      return { start: sd + "T00:00:00+08:00", end: e0.toISOString().slice(0, 10) + "T00:00:00+08:00" };
    }
    const st = $("blkStartTime").value, et = $("blkEndTime").value;
    if (!st || !et) return null;
    return { start: sd + "T" + st + ":00+08:00", end: ed + "T" + et + ":00+08:00" };
  }

  async function loadBlockList(ctx) {
    const box = $("blkList");
    box.innerHTML = '<p class="tiny muted">Memuatkan…</p>';
    try {
      const res = await DentalAPI.blocks({ active: "all", [ctx.idKey]: ctx.target[ctx.idKey] });
      const rows = (res.data.blocks || []).slice().sort((a, b) => String(b.start_at).localeCompare(String(a.start_at)));
      $("blkCount").textContent = rows.length + " rekod";
      box.innerHTML = "";
      if (!rows.length) { box.appendChild(empty("Tiada rekod lagi.")); return; }
      rows.forEach((b) => {
        const el = document.createElement("article");
        el.className = "card glass";
        el.style.padding = "12px";
        const when = dayLabel(String(b.start_at).slice(0, 10)) + " " + timeOf(b.start_at) + " → " + dayLabel(String(b.end_at).slice(0, 10)) + " " + timeOf(b.end_at);
        el.innerHTML =
          '<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">' +
          '<div><strong>' + esc(b.reason_category || "—") + "</strong><div class='tiny muted'>" + esc(when) + "</div></div>" +
          '<span class="chip chip--status ' + (b.active ? "chip--pending" : "chip--done") + '">' + (b.active ? "Aktif" : "Tidak aktif") + "</span>" +
          "</div>";
        if (b.active) {
          const btn = document.createElement("button");
          btn.type = "button"; btn.className = "btn-ghost btn-block"; btn.style.marginTop = "8px";
          btn.textContent = "Nyahaktif";
          btn.addEventListener("click", async () => {
            btn.disabled = true;
            try { await DentalAPI.deactivateBlock(b.block_id); await loadBlockList(ctx); }
            catch (e) { btn.disabled = false; $("blkMsg").textContent = e.message; }
          });
          el.appendChild(btn);
        }
        box.appendChild(el);
      });
    } catch (e) {
      box.innerHTML = "";
      box.appendChild(empty("Ralat: " + e.message));
    }
  }

  async function saveBlockForm(confirm) {
    const ctx = blockCtx();
    const w = blockWindow();
    const msg = $("blkMsg");
    if (!w) { msg.textContent = "Lengkapkan tarikh dan masa."; msg.className = "tiny field-msg is-error"; return; }
    if (new Date(w.end) <= new Date(w.start)) { msg.textContent = "Masa tamat mesti selepas masa mula."; msg.className = "tiny field-msg is-error"; return; }
    const payload = { start_at: w.start, end_at: w.end, reason_category: $("blkReason").value };
    payload[ctx.idKey] = ctx.target[ctx.idKey];
    if (confirm) payload.confirm = true;
    try {
      await DentalAPI.saveBlock(payload);
      msg.textContent = "Disimpan."; msg.className = "tiny field-msg"; msg.style.color = "var(--success)";
      $("blkConflict").innerHTML = "";
      await loadBlockList(ctx);
    } catch (e) {
      if (e.code === "CONFIRMATION_REQUIRED" && e.data && e.data.affected_appointments) {
        const refs = e.data.affected_appointments.map((a) => a.booking_reference).join(", ");
        $("blkConflict").innerHTML =
          '<article class="card glass" style="padding:12px;margin-top:10px;border-color:var(--warning)">' +
          "<strong>Perubahan ini menjejaskan temujanji sedia ada.</strong>" +
          '<p class="tiny muted" style="margin:6px 0">' + esc(refs) + "</p>" +
          '<button class="btn-soft btn-block" type="button" id="blkConfirm">Teruskan juga</button></article>';
        $("blkConfirm").addEventListener("click", () => saveBlockForm(true));
        msg.textContent = ""; msg.className = "tiny field-msg";
      } else {
        msg.textContent = e.message + " (" + e.code + ")";
        msg.className = "tiny field-msg is-error";
      }
    }
  }


  /* --------------------------- clinic settings ------------------------- */
  async function loadSettingsForm() {
    const msg = $("setMsg");
    if (!$("setOpen")) return;
    try {
      const res = await DentalAPI.settings();
      const v = res.data.settings || {};
      if (v.dental_open_time) $("setOpen").value = v.dental_open_time;
      if (v.dental_close_time) $("setClose").value = v.dental_close_time;
      if (v.dental_slot_increment) $("setInc").value = v.dental_slot_increment;
      if (v.dental_max_advance_days) $("setAdv").value = v.dental_max_advance_days;
      if (msg) { msg.textContent = ""; msg.className = "tiny field-msg"; }
    } catch (e) {
      if (msg) { msg.textContent = "Tetapan tidak dapat dimuatkan: " + e.message; msg.className = "tiny field-msg is-error"; }
    }
  }

  async function saveSettingsForm() {
    const msg = $("setMsg");
    const values = {
      dental_open_time: $("setOpen").value,
      dental_close_time: $("setClose").value,
      dental_slot_increment: $("setInc").value,
      dental_max_advance_days: $("setAdv").value
    };
    if (values.dental_open_time >= values.dental_close_time) {
      msg.textContent = "Waktu buka mesti sebelum waktu tutup.";
      msg.className = "tiny field-msg is-error";
      return;
    }
    try {
      await DentalAPI.saveSettings(values);
      msg.textContent = "Tetapan disimpan. Slot baharu akan mengikut waktu ini.";
      msg.className = "tiny field-msg";
      msg.style.color = "var(--success)";
      loadSettings();
    } catch (e) {
      msg.textContent = e.message + " (" + e.code + ")";
      msg.className = "tiny field-msg is-error";
    }
  }

  /* ------------------------------ analytics ---------------------------- */
  async function loadAnalytics() {
    const mine = ++seq.ana;
    const today = isoToday();
    let from = today;
    let to = today;

    if (state.anaMode === "all") {
      from = shiftDate(today, -365);
      to = shiftDate(today, 365);
    } else if (state.anaMode === "month") {
      from = today.slice(0, 7) + "-01";
      const d = new Date(from + "T00:00:00Z");
      d.setUTCMonth(d.getUTCMonth() + 1);
      d.setUTCDate(0);
      to = d.toISOString().slice(0, 10);
    } else {
      to = today;
      from = shiftDate(today, -(Number(state.anaMode) - 1));
    }

    const labelY = (iso) => new Intl.DateTimeFormat("ms-MY", { day: "numeric", month: "short", year: "numeric" })
      .format(new Date(iso + "T00:00:00Z"));
    $("anaRange").textContent = labelY(from) + " – " + labelY(to);
    document.querySelectorAll("#anaFilters .chip").forEach((c) => {
      c.classList.toggle("is-active", c.dataset.mode === state.anaMode);
    });
    try {
      const params = { date_from: from, date_to: to };
      if (state.anaClass && state.anaClass !== "ALL") params.class = state.anaClass;
      const res = await DentalAPI.staffAnalytics(params);
      const cls = (res.data && res.data.classification) || null;
      const note = $("anaClassNote");
      if (note) {
        note.textContent = cls
          ? "Kelas: TEST " + cls.by_class.TEST + " · Operasi " + cls.by_class.OPERATIONAL +
            " · Tidak diketahui " + cls.by_class.UNKNOWN + " (rekod tanpa kelas dianggap tidak diketahui)"
          : "";
      }
      const classChips = $("anaClassFilters");
      if (classChips) [].forEach.call(classChips.querySelectorAll(".chip"), (c) => {
        c.classList.toggle("is-active", c.dataset.class === state.anaClass);
      });
      if (mine !== seq.ana) return;
      const d = res.data;
      $("aTotal").textContent = d.totals.total;
      $("aDone").textContent = d.totals.completed;
      $("aCancel").textContent = d.totals.cancelled;
      $("aNoShow").textContent = d.totals.no_show;
      bars("anaServices", d.by_service.map((x) => ({ label: x.name, value: x.count })));
      bars("anaDentists", d.by_dentist.map((x) => ({ label: x.name, value: x.count })));
      bars("anaHours", d.by_hour.map((x) => ({ label: x.hour, value: x.count })));
      $("anaNote").textContent = "Kadar tidak hadir: " +
        (d.no_show_rate_percent === null ? "N/A (penyebut kosong)" : d.no_show_rate_percent + "%") +
        " — dikira sebagai no_show ÷ (completed + no_show).";
    } catch (e) {
      $("anaNote").textContent = "Ralat: " + e.message + " (" + e.code + ")";
    }
  }

  function bars(id, rows) {
    const box = $(id);
    box.innerHTML = "";
    if (!rows.length) { box.innerHTML = '<p class="tiny muted">Tiada data.</p>'; return; }
    const max = rows.reduce((m, r) => Math.max(m, r.value), 1);
    rows.forEach((r) => {
      const el = document.createElement("div");
      el.className = "bar-row";
      el.innerHTML = "<span>" + esc(r.label) + "</span><b>" + r.value + "</b>" +
        '<span class="track"><span style="width:' + Math.round((r.value / max) * 100) + '%"></span></span>';
      box.appendChild(el);
    });
  }

  /* ------------------------------- settings ---------------------------- */
  async function loadSettings() {
    if (!state.cat.dentists.length) { await loadCatalogue(); }
    renderSettings(state.cat);
  }

  function renderSettings(cat) {
    const card = $("settingsCard");
    if (!card) return;
    const activeD = cat.dentists.filter((x) => x.active).length;
    const activeC = cat.chairs.filter((x) => x.active).length;
    const activeS = cat.services.filter((x) => x.active).length;
    card.innerHTML =
      '<div class="mini-row"><span>Sesi</span><strong>Kunci staf aktif</strong></div>' +
      '<div class="mini-row"><span>Doktor aktif</span><strong>' + activeD + " / " + cat.dentists.length + "</strong></div>" +
      '<div class="mini-row"><span>Kerusi aktif</span><strong>' + activeC + " / " + cat.chairs.length + "</strong></div>" +
      '<div class="mini-row"><span>Perkhidmatan aktif</span><strong>' + activeS + " / " + cat.services.length + "</strong></div>" +
      '<div class="mini-row"><span>Zon masa</span><strong>Asia/Kuala_Lumpur</strong></div>' +
      '<div class="mini-row"><span>API</span><strong>n8n · dental.v1</strong></div>';
  }

  async function loadMore() {
    if (state.cat.dentists.length) {
      $("moreDentists").textContent = state.cat.dentists.filter((x) => x.active).length + " aktif";
      $("moreChairs").textContent = state.cat.chairs.filter((x) => x.active).length + " aktif";
      $("moreServices").textContent = state.cat.services.filter((x) => x.active).length + " aktif";
      return;
    }
    try {
      const res = await DentalAPI.catalogue();
      if (mine !== seq.cat) return;
      state.cat = res.data;
      $("moreDentists").textContent = res.data.dentists.filter((x) => x.active).length + " aktif";
      $("moreChairs").textContent = res.data.chairs.filter((x) => x.active).length + " aktif";
      $("moreServices").textContent = res.data.services.filter((x) => x.active).length + " aktif";
      renderSettings(res.data);
    } catch (e) { /* cards stay with a dash */ }
  }

  /* ------------------------------- wiring ------------------------------ */
  async function prepareLoginScreen() {
    const form = $("loginForm");
    if (!form) return;
    try {
      const res = await DentalAPI.me();
      const d = (res && res.data) || {};
      const keyless = d.keyless_allowed !== false;
      form.hidden = keyless;
      $("loginBtn").hidden = !keyless;
      if (!keyless) {
        $("loginMsg").textContent = "MOD PRODUKSI · log masuk staf diperlukan";
      }
      if (d.authenticated) {
        DentalAPI.setLocalMode(true);
        authed = true;
        go("dashboard");
      }
    } catch (e) { /* keep the local button as a fallback */ }
  }

  function wire() {
    const userInput = $("loginUser");
    const passInput = $("loginPass");
    const toggle = $("loginPassToggle");
    if (toggle && passInput) {
      toggle.addEventListener("click", () => {
        const show = passInput.type === "password";
        passInput.type = show ? "text" : "password";
        toggle.textContent = show ? "Sembunyi" : "Lihat";
        toggle.setAttribute("aria-label", show ? "Sembunyi kata laluan" : "Tunjuk kata laluan");
      });
    }

    const form = $("loginForm");
    if (form) {
      form.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        const err = $("loginErr");
        const btn = $("loginSubmit");
        err.textContent = ""; err.className = "tiny field-msg";
        btn.disabled = true; btn.textContent = "Mengesahkan…";
        try {
          await DentalAPI.login(passInput.value ? userInput.value.trim() : userInput.value.trim(), passInput.value);
          DentalAPI.setLocalMode(true);
          authed = true;
          state.day = isoToday();
          go("dashboard");
        } catch (e) {
          err.textContent = e.message;
          err.className = "tiny field-msg is-error";
          btn.disabled = false; btn.textContent = "Log masuk";
        }
      });
    }

    $("loginBtn").addEventListener("click", async () => {
      const msg = $("loginMsg");
      msg.textContent = "Membuka sesi lokal…";
      msg.className = "tiny login-msg";
      try {
        await DentalAPI.startSession();
        DentalAPI.setLocalMode(true);
        await DentalAPI.catalogue();
        authed = true;
        msg.textContent = "Sesi lokal aktif.";
        state.day = isoToday();
        go("dashboard");
      } catch (e) {
        authed = false;
        DentalAPI.setLocalMode(false);
        msg.textContent = e.code === "NOT_CONFIGURED"
          ? "Kunci staf belum diset pada pelayan lokal."
          : "Gagal membuka sesi: " + e.message;
        msg.className = "tiny login-msg is-error";
      }
    });

    $("keyInput").addEventListener("keydown", (e) => { if (e.key === "Enter") $("loginBtn").click(); });

    const logout = () => {
      DentalAPI.logout().then(() => DentalAPI.endSession()).catch(() => {});
      DentalAPI.setLocalMode(false);
      DentalAPI.setStaffKey("");
      authed = false;
      state.list = [];
      state.cat = { dentists: [], chairs: [], services: [] };
      go("login");
    };
    $("logoutBtn").addEventListener("click", logout);
    $("logoutBtn2").addEventListener("click", logout);

    $("hdrBack").addEventListener("click", () => {
      if (state.route === "dentists/hours" || state.route === "dentists/leave") go("dentists", { dir: "back" });
      else if (state.route === "chairs/downtime") go("chairs", { dir: "back" });
      else if (state.route === "booking/slot") go("booking/patient", { dir: "back" });
      else if (state.route === "booking/confirm") go("booking/slot", { dir: "back" });
      else if (state.route === "booking/patient") go("dashboard", { dir: "back" });
      else if (state.route === "appointments/detail") go("appointments", { dir: "back" });
      else if (state.route === "patients/profile") go("patients", { dir: "back" });
      else go("dashboard", { dir: "back" });
    });

    const patSearch = $("patSearch");
    if (patSearch) patSearch.addEventListener("input", (e) => {
      state.patQuery = e.target.value.trim();
      loadPatients();
    });

    const step = (sel, delta) => {
      state.day = delta === 0 ? isoToday() : shiftDate(state.day, delta);
      if (state.route === "dashboard") loadDashboard();
      else loadAppointments();
    };
    document.querySelectorAll("#dashNav button, #apptNav button").forEach((b) => {
      b.addEventListener("click", () => step(null, Number(b.dataset.step)));
    });

    document.querySelectorAll("#apptFilters .chip").forEach((c) => {
      c.addEventListener("click", () => { state.filter = c.dataset.status; loadAppointments(); });
    });

    $("apptSearch").addEventListener("input", (e) => { state.search = e.target.value.trim(); loadAppointments(); });

    const setSave = $("setSave");
    if (setSave) setSave.addEventListener("click", saveSettingsForm);

    const blkSave = $("blkSave");
    if (blkSave) blkSave.addEventListener("click", () => saveBlockForm(false));
    const blkFull = $("blkFullDay");
    if (blkFull) blkFull.addEventListener("change", () => {
      $("blkStartTimeWrap").hidden = blkFull.checked;
      $("blkEndTimeWrap").hidden = blkFull.checked;
    });

    const hSave = $("hoursSave");
    if (hSave) hSave.addEventListener("click", saveHours);
    const hReset = $("hoursReset");
    if (hReset) hReset.addEventListener("click", () => { state.hoursDraft = null; renderHours(); });

    document.querySelectorAll("[data-start-booking]").forEach((b) => b.addEventListener("click", startBooking));

    const profBook = $("profBook");
    if (profBook) profBook.addEventListener("click", async () => {
      const id = state.patientId;
      startBooking();
      if (!id) return;
      try {
        const res = await DentalAPI.staffPatients(id);
        const p = (res.data.patients || []).filter((x) => x.patient_id === id)[0];
        state.sb.patient = p ? { patient_id: p.patient_id, full_name: p.full_name } : { patient_id: id, full_name: id };
      } catch (e) {
        state.sb.patient = { patient_id: id, full_name: id };
      }
      go("booking/slot");
    });

    const sbStart = $("sbStart");
    if (sbStart) sbStart.addEventListener("click", startBooking);

    const sbReg = $("sbRegister");
    if (sbReg) sbReg.addEventListener("click", registerSbPatient);

    const sbSearch = $("sbPatientSearch");
    if (sbSearch) sbSearch.addEventListener("input", (e) => { state.sb.query = e.target.value.trim(); renderSbPatients(); });

    document.querySelectorAll("#sbMode .chip").forEach((c) => {
      c.addEventListener("click", () => {
        state.sb.mode = c.dataset.mode;
        document.querySelectorAll("#sbMode .chip").forEach((x) => x.classList.toggle("is-active", x === c));
        $("sbExisting").hidden = c.dataset.mode !== "existing";
        $("sbNew").hidden = c.dataset.mode !== "new";
      });
    });

    ["sbName", "sbIc", "sbPhone"].forEach((id) => {
      const el = $(id);
      if (el) el.addEventListener("input", () => {
        state.sb.newName = $("sbName") ? $("sbName").value : "";
        state.sb.newIc = $("sbIc") ? $("sbIc").value : "";
        state.sb.newPhone = $("sbPhone") ? $("sbPhone").value : "";
      });
    });

    const sbDentist = $("sbDentist");
    if (sbDentist) sbDentist.addEventListener("change", (e) => {
      state.sb.dentistId = e.target.value; state.sb.slot = null; renderSbSlot();
    });

    $("addDentist").addEventListener("click", () => openDentist(null));
    $("addChair").addEventListener("click", () => openChair(null));
    $("addService").addEventListener("click", () => openService(null));

    document.querySelectorAll("#anaFilters .chip").forEach((c) => {
      c.addEventListener("click", () => { state.anaMode = c.dataset.mode; loadAnalytics(); });
    });

    document.querySelectorAll("#anaClassFilters .chip").forEach((c) => {
      c.addEventListener("click", () => { state.anaClass = c.dataset.class; loadAnalytics(); });
    });

    $("sheetClose").addEventListener("click", closeSheet);
    $("sheet").addEventListener("click", (e) => { if (e.target.id === "sheet") closeSheet(); });
    $("sheetSave").addEventListener("click", () => { if (sheetHandler) sheetHandler(); });

    $("calPrevWeek").addEventListener("click", () => { state.weekStart = shiftDate(state.weekStart, -7); state.calDay = state.weekStart; loadCalendar(); });
    $("calNextWeek").addEventListener("click", () => { state.weekStart = shiftDate(state.weekStart, 7); state.calDay = state.weekStart; loadCalendar(); });
    $("calDentist").addEventListener("change", (e) => { state.dentistFilter = e.target.value; loadCalendar(); });

    window.addEventListener("hashchange", () => {
      const r = (location.hash.replace(/^#\/?/, "") || "dashboard");
      go(r, { silent: true });
    });
    window.addEventListener("popstate", () => {
      const r = (location.hash.replace(/^#\/?/, "") || "dashboard");
      go(r, { silent: true, dir: "back" });
    });
  }

  /* -------------------------------- boot ------------------------------- */
  async function boot() {
    state.day = isoToday();
    state.weekStart = mondayOf(state.day);
    state.calDay = state.day;
    wire();

    try {
      const s = await DentalAPI.session();
      if (s.data && s.data.authenticated) {
        DentalAPI.setLocalMode(true);
        authed = true;
        const target = (location.hash.replace(/^#\/?/, "") || "dashboard");
        go(target, { silent: true });
        return;
      }
    } catch (e) { /* gateway down: fall through to the login screen */ }

    DentalAPI.setLocalMode(false);
    go("login", { silent: true });
  }

  if (document.readyState === "complete") setTimeout(boot, 0);
  else window.addEventListener("load", () => setTimeout(boot, 0));
})();
