/* DentaFlow — booking flow wired to n8n. Data comes from DENTAL_* tables. */

(() => {
  const TZ = "Asia/Kuala_Lumpur";
  const tr = (key, fallback, params) => (window.i18n ? i18n.t(key, params) : fallback);
  const reg = () => (window.i18n && i18n.getLocale() === "en" ? "en-MY" : "ms-MY");

  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, "0");

  window.TechaamBooking = window.TechaamBooking || {};
  window.TechaamBooking.canProceed = null;

  /* ---------------- patient form rules (mirror of the backend) ---------------- */
  function digits(v) { return String(v || "").replace(/[^0-9]/g, ""); }

  function checkForm() {
    const f = state.form;
    const name = (f.full_name || "").replace(/\s+/g, " ").trim();
    const ic = digits(f.identification_number);
    let phone = digits(f.phone_number);
    if (phone.indexOf("60") === 0) phone = phone.slice(2);
    else if (phone.indexOf("0") === 0) phone = phone.slice(1);

    const nameOk = name.length >= 2 && name.length <= 120 && /[A-Za-z\u00C0-\u024F]/.test(name);
    const icOk = ic.length === 12;
    const phoneOk = phone.length >= 9 && phone.length <= 10;
    return {
      nameOk, icOk, phoneOk,
      ok: nameOk && icOk && phoneOk,
      phone: "+60" + phone
    };
  }

  const state = {
    services: [],
    dentists: [],
    service: null,
    dentistId: "",
    date: null,
    slot: null,
    month: null,
    loading: false,
    error: null,
    lastBooking: null,
    patient: null,
    form: { full_name: "", identification_number: "", phone_number: "" }
  };

  // exposed for the presentation-layer router (js/app.js) — same object, no copy
  window.TechaamBooking = { state };

  // a language switch must re-render from state, never reset and never re-submit
  function rerenderCurrent() {
    var route = String(location.hash || "").replace(/^#\/?/, "");
    try {
      if (route === "booking/service") renderServices();
      else if (route === "booking/dentist") renderDentists();
      else if (route === "booking/datetime") { renderCalendar(); refreshAvailability(); }
      else if (route === "booking/details") paintFormMessages();
      else if (route === "booking/review") updateSummary();
    } catch (e) { /* keep the screen usable even if a renderer fails */ }
  }
  window.TechaamBooking.rerender = rerenderCurrent;
  document.addEventListener("dentaflow:localechange", rerenderCurrent);


  /* ---------------- header ---------------- */
  const todayLine = $("todayLine");
  if (todayLine) {
    todayLine.textContent =
      new Intl.DateTimeFormat("ms-MY", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric" })
        .format(new Date()) + " · Klinik Pergigian DentaFlow";
  }

  /* ---------------- helpers ---------------- */
  function klParts(d) {
    const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
    const [y, m, day] = f.format(d).split("-").map(Number);
    return { y, m, day };
  }
  function isoDate(parts) { return parts.y + "-" + pad(parts.m) + "-" + pad(parts.day); }
  function timeLabel(minutes) {
    const h = Math.floor(minutes / 60), mm = minutes % 60;
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return pad(h12) + ":" + pad(mm) + " " + (h < 12 ? "am" : "pm");
  }
  function slotLabel(iso) {
    const d = new Date(iso);
    if (!iso || isNaN(d.getTime())) return "—";          // never throw: a bad field must not fail the booking
    const f = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false });
    return f.format(d);
  }
  function dateLabel(parts) {
    if (!parts) return "—";
    return new Intl.DateTimeFormat("ms-MY", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
      .format(new Date(Date.UTC(parts.y, parts.m - 1, parts.day)));
  }
  function setNote(text, kind) {
    const el = $("confirmNote");
    if (!el) return;
    el.textContent = text;
    el.style.color = kind === "error" ? "var(--error)" : kind === "ok" ? "var(--success)" : "";
  }
  function setBusy(busy, label) {
    const btn = $("confirmBtn");
    if (!btn) return;
    btn.disabled = busy;
    btn.textContent = busy ? (label || tr("booking.processing", "Memproses…")) : tr("booking.confirmAppointment", "Sahkan temujanji");
  }

  /* ---------------- services ---------------- */
  const ICONS = {
    SCALING: '<path d="M4 14c0-3 1.6-6 4-6 2 0 2.6 2 4 2s2-2 4-2c2.4 0 4 3 4 6 0 4-2 6-4 6-1.6 0-2-2-4-2s-2.4 2-4 2c-2 0-4-2-4-6Z"/>',
    FILLING: '<path d="M12 3c3 0 5 2 5 5 0 3-1 4-2 7-.6 1.8-.8 4-2 4s-1-2-1-4-1-2-1 0 0 4-1 4-1.4-2.2-2-4C7 12 7 11 7 8c0-3 2-5 5-5Z"/>',
    EXTRACTION: '<path d="M9 3h6l-1 7 3 4v6l-5-2-5 2v-6l3-4Z"/>',
    BRACES_REVIEW: '<path d="M3 12h18"/><rect x="6" y="9" width="4" height="6" rx="1"/><rect x="14" y="9" width="4" height="6" rx="1"/>',
    DEFAULT: '<path d="M12 4.6c-1.6-1.2-4.2-1.4-5.4.6-1 1.7-.4 3.6 0 5.3.5 2.2.8 4.6 1.4 6.9.3 1.2 1.8 1.3 2.2.1l.9-2.8c.4-1.2 1.4-1.2 1.8 0l.9 2.8c.4 1.2 1.9 1.1 2.2-.1.6-2.3.9-4.7 1.4-6.9.4-1.7 1-3.6 0-5.3-1.2-2-3.8-1.8-5.4-.6Z"/>'
  };

  function renderServices() {
    const wrap = $("serviceList");
    wrap.innerHTML = "";
    state.services.forEach((s) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "svc" + (state.service && state.service.service_code === s.service_code ? " is-selected" : "");
      btn.dataset.code = s.service_code;
      btn.innerHTML =
        '<span class="svc-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">' +
        (ICONS[s.service_code] || ICONS.DEFAULT) + "</svg></span>" +
        "<h3>" + s.service_name + "</h3>" +
        '<div class="dur">' + tr("bookingScreens.durationLine", s.duration_minutes + " minit · " + (s.category || "Umum"), { minutes: s.duration_minutes, category: s.category || tr("bookingScreens.general", "Umum") }) + "</div>" +
        '<span class="pick">' + tr("bookingScreens.pick", "Pilih →") + '</span>';
      btn.addEventListener("click", () => selectService(s));
      wrap.appendChild(btn);
    });
  }

  function selectService(s) {
    state.service = s;
    state.slot = null;
    state.error = null;
    renderServices();
    updateSummary();
    refreshAvailability();
  }

  /* ---------------- dentists ---------------- */
  function renderDentists() {
    const wrap = $("dentistList");
    wrap.innerHTML = "";

    const any = document.createElement("button");
    any.type = "button";
    any.className = "dentist" + (state.dentistId === "" ? " is-selected" : "");
    any.innerHTML = '<span class="face">◎</span><span class="who"><strong>' + tr("booking.anyDentist", "Mana-mana") + '</strong><span>' + tr("booking.availableDentists", "Doktor tersedia") + '</span></span>';
    any.addEventListener("click", () => { state.dentistId = ""; state.slot = null; renderDentists(); refreshAvailability(); });
    wrap.appendChild(any);

    state.dentists.forEach((d) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "dentist" + (state.dentistId === d.dentist_id ? " is-selected" : "");
      const initials = d.display_name.replace(/^Dr\.?\s*/, "").split(" ").map((w) => w[0]).join("").slice(0, 2).toUpperCase();
      btn.innerHTML = '<span class="face">' + initials + '</span><span class="who"><strong>' + d.display_name +
        "</strong><span>" + (d.title || tr("roles.dentist", "Doktor Pergigian")) + "</span></span>";
      btn.addEventListener("click", () => { state.dentistId = d.dentist_id; state.slot = null; renderDentists(); refreshAvailability(); });
      wrap.appendChild(btn);
    });
  }

  /* ---------------- calendar ---------------- */
  const nowKL = klParts(new Date());
  state.month = { y: nowKL.y, m: nowKL.m };

  function renderCalendar() {
    const { y, m } = state.month;
    $("calMonth").textContent = new Intl.DateTimeFormat(reg(), { month: "long", year: "numeric" })
      .format(new Date(Date.UTC(y, m - 1, 1)));

    const grid = $("calGrid");
    grid.innerHTML = "";
    ["Is", "Se", "Ra", "Ka", "Ju", "Sa", "Ah"].forEach((d) => {
      const el = document.createElement("div");
      el.className = "cal-dow";
      el.textContent = d;
      grid.appendChild(el);
    });

    const first = new Date(Date.UTC(y, m - 1, 1));
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const startCol = (first.getUTCDay() + 6) % 7;

    for (let i = 0; i < startCol; i++) {
      const filler = document.createElement("div");
      filler.className = "day is-empty";
      grid.appendChild(filler);
    }

    const sameMonth = y === nowKL.y && m === nowKL.m;
    for (let d = 1; d <= days; d++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "day";
      btn.textContent = d;
      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
      if (sameMonth && d === nowKL.day) btn.classList.add("is-today");
      if ((sameMonth && d < nowKL.day) || dow === 0) btn.disabled = true;
      if (state.date && state.date.y === y && state.date.m === m && state.date.day === d) btn.classList.add("is-selected");

      btn.addEventListener("click", () => {
        state.date = { y, m, day: d };
        state.slot = null;
        renderCalendar();
        updateSummary();
        refreshAvailability();
      });
      grid.appendChild(btn);
    }
  }

  $("calPrev").addEventListener("click", () => {
    let { y, m } = state.month; m -= 1; if (m === 0) { m = 12; y -= 1; }
    state.month = { y, m }; renderCalendar();
  });
  $("calNext").addEventListener("click", () => {
    let { y, m } = state.month; m += 1; if (m === 13) { m = 1; y += 1; }
    state.month = { y, m }; renderCalendar();
  });

  /* ---------------- availability ---------------- */
  async function refreshAvailability() {
    const grid = $("slotGrid");
    const count = $("slotCount");
    const hint = $("slotHint");

    if (!state.service || !state.date) {
      grid.innerHTML = '<p class="tiny muted" style="margin:0">' + tr("booking.pickServiceFirst", "Pilih servis dan tarikh dahulu.") + '</p>';
      if (count) count.textContent = "—";
      updateSummary();
      return;
    }

    if (hint) hint.textContent = state.service.service_name + " · " + (state.dentistId ? tr("booking.dentistChosen", "doktor dipilih") : tr("booking.anyDentistLower", "mana-mana doktor"));
    grid.innerHTML = '<p class="tiny muted" style="margin:0">' + tr("booking.checking", "Menyemak ketersediaan…") + '</p>';
    if (count) count.textContent = "…";

    try {
      const res = await DentalAPI.availability(state.service.service_code, isoDate(state.date), state.dentistId);
      const data = res.data;
      if (!data.slots.length) {
        grid.innerHTML = '<p class="tiny muted" style="margin:0">' + tr("booking.noSlotsDay", "Tiada slot kosong pada tarikh ini. Cuba tarikh lain.") + '</p>';
        if (count) count.textContent = "0 slot";
        return;
      }
      if (count) count.textContent = tr("booking.slotsFree", data.count + " slot kosong", { count: data.count });
      const tile = $("liveSlots");
      if (tile) tile.textContent = data.count;
      grid.innerHTML = "";
      data.slots.slice(0, 24).forEach((slot) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "slot" + (state.slot && state.slot.start_at === slot.start_at ? " is-active" : "");
        b.textContent = slotLabel(slot.start_at);
        b.addEventListener("click", () => {
          state.slot = slot;
          state.error = null;
          refreshSlotSelection();
        });
        grid.appendChild(b);
      });
    } catch (e) {
      grid.innerHTML = '<p class="tiny muted" style="margin:0">' + tr("booking.availabilityError", "Tidak dapat mengambil ketersediaan (" + e.code + ").", { code: e.code }) + "</p>";
      if (count) count.textContent = "—";
    }
    updateSummary();
  }

  function refreshSlotSelection() {
    document.querySelectorAll("#slotGrid .slot").forEach((b) => {
      b.classList.toggle("is-active", state.slot && b.textContent === slotLabel(state.slot.start_at));
    });
    updateSummary();
  }

  /* ---------------- summary ---------------- */
  function updateSummary() {
    const s = state.service;
    const shown = state.slot || (state.lastBooking ? state.lastBooking.slot : null);
    $("sumService").textContent = s ? s.service_name : "—";
    $("sumDentist").textContent = shown ? shown.dentist_name : "—";
    $("sumDate").textContent = dateLabel(state.date);
    $("sumTime").textContent = shown ? slotLabel(shown.start_at) : "—";
    $("sumDur").textContent = s ? tr("booking.minutes", s.duration_minutes + " minit", { count: s.duration_minutes }) : "—";
    $("sumChair").textContent = shown ? shown.resource_name : "—";

    const form = checkForm();
    const ready = Boolean(s && state.slot && form.ok);
    const pat = state.patient || null;
    if ($("sumPatient")) $("sumPatient").textContent = pat ? pat.full_name : (state.form.full_name || "—");
    if ($("sumIc")) $("sumIc").textContent = pat ? pat.ic_masked : (digits(state.form.identification_number).length === 12 ? "******-**-" + digits(state.form.identification_number).slice(-4) : "—");
    const btn = $("confirmBtn");
    btn.disabled = !ready || state.loading;
    if (!state.loading) btn.textContent = tr("booking.confirmAppointment", "Sahkan temujanji");

    if (state.error) {
      setNote(state.error, "error");
      window.dispatchEvent(new Event("booking:change"));
      return;
    }

    if (state.lastBooking && !state.slot) {
      setNote("Tempahan disimpan · rujukan " + state.lastBooking.ref, "ok");
      window.dispatchEvent(new Event("booking:change"));
      return;
    }
    if (!state.slot) setNote(tr("booking.pickSlot", "Pilih slot masa untuk meneruskan."));
    else if (!ready) setNote(tr("booking.completeDetails", "Lengkapkan maklumat pesakit pada langkah sebelumnya."));
    else setNote("Tekan butang untuk menyimpan temujanji ke pangkalan data.", "ok");

    window.dispatchEvent(new Event("booking:change"));
  }

  /* ---------------- booking ---------------- */
  $("confirmBtn").addEventListener("click", async () => {
    if (state.loading) return;
    if (!state.slot || !state.service) return;
    if (!checkForm().ok) { setNote("Lengkapkan maklumat pesakit.", "error"); return; }

    state.loading = true;
    setBusy(true, tr("booking.saving", "Menyimpan…"));
    try {
      if (!state.patient) {
        const reg = await DentalAPI.registerPatient({
          full_name: state.form.full_name,
          identification_number: state.form.identification_number,
          phone_number: state.form.phone_number
        });
        state.patient = reg.data;
      }

      const res = await DentalAPI.book({
        service_code: state.service.service_code,
        start_at: state.slot.start_at,
        patient_reference: state.patient.patient_id,
        dentist_id: state.slot.dentist_id,
        resource_id: state.slot.resource_id,
        idempotency_key: "ui-" + Date.now() + "-" + Math.random().toString(36).slice(2, 8)
      });
      try {
        renderTicket(res.data);
      } catch (renderErr) {
        // the appointment is already stored; never turn a display bug into a failed booking
        if (window.console) console.warn("ticket render failed", renderErr);
      }
      state.lastBooking = { ref: res.data.booking_reference, slot: res.data };
      setNote("Tempahan disimpan. Rujukan: " + res.data.booking_reference, "ok");
      state.slot = null;
      await refreshAvailability();
      window.dispatchEvent(new Event("booking:booked"));
    } catch (e) {
      if (e.code === "SLOT_TAKEN" || e.code === "CHAIR_UNAVAILABLE") {
        state.error = tr("booking.slotTaken", "Slot itu baru sahaja diambil. Sila pilih masa lain.");
        setNote(state.error, "error");
        await refreshAvailability();
        window.Nav && window.Nav.go("booking/datetime", { dir: "back" });
      } else {
        // patient-facing codes: show the sentence, not the machine code
        const friendly = ["IDENTIFICATION_IN_USE", "REGISTRATION_REFUSED", "SLOT_TAKEN",
                          "CHAIR_UNAVAILABLE", "OUTSIDE_OPENING_HOURS", "VALIDATION_ERROR"];
        state.error = friendly.indexOf(e.code) !== -1 ? e.message : e.message + " (" + e.code + ")";
        setNote(state.error, "error");
      }
    } finally {
      state.loading = false;
      setBusy(false);
      updateSummary();
    }
  });

  function waNote(d) {
    const n = d.notification || {};
    const el = document.getElementById("waNote");
    if (!el) return;
    if (!n.queued) {
      el.hidden = true;
      return;
    }
    const to = n.to_display || "";
    const demo = n.mode === "demo";
    el.hidden = false;
    el.innerHTML =
      '<span class="wa-ico" aria-hidden="true">' +
        '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm5.5 14.1c-.2.7-1.3 1.3-1.8 1.4-.5.1-1 .1-1.6-.1a11 11 0 0 1-5.6-4.9c-.4-.7-.6-1.4-.3-2 .2-.5.6-.9.9-1 .2-.1.5-.1.7 0l.4.6.6 1.2c.1.2 0 .4-.1.6l-.4.5c-.1.2-.2.3 0 .6a8 8 0 0 0 3 2.6c.3.1.5.1.6 0l.7-.8c.2-.2.4-.2.6-.1l1.6.8c.2.1.3.3.2.6Z"/></svg>' +
      "</span>" +
      "<div><strong>" + tr("booking.whatsappSent", "Maklumat tempahan telah dihantar ke WhatsApp " + to, { to: to }) + "</strong>" +
      (demo ? '<span class="tiny muted">' + tr("booking.whatsappDemo", "Mod demo — mesej direkodkan, tiada penghantaran sebenar.") + "</span>" : "") +
      "</div>";
  }

  function renderTicket(d) {
    const link = "appointments.html";   // the device cookie identifies the booking; no ref/token in the URL
    const view = $("viewAppt");
    if (view) view.setAttribute("href", link);

    $("ticketArea").innerHTML =
      '<div class="card glass" style="text-align:left;padding:14px 16px;margin:2px 0 14px">' +
        '<div class="eyebrow">Rujukan tempahan</div>' +
        '<div class="num" style="font-size:1.3rem;margin:2px 0 8px">' + d.booking_reference + "</div>" +
        '<div class="mini-row"><span>Pesakit</span><strong>' + ((state.patient && state.patient.full_name) || "—") + "</strong></div>" +
        '<div class="mini-row"><span>Rawatan</span><strong>' + d.service_name + "</strong></div>" +
        '<div class="mini-row"><span>Doktor</span><strong>' + d.dentist_name + "</strong></div>" +
        '<div class="mini-row"><span>Kerusi</span><strong>' + d.resource_name + "</strong></div>" +
        '<div class="mini-row"><span>Masa</span><strong>' + slotLabel(d.start_at) + " – " + slotLabel(d.end_at) + "</strong></div>" +
        '<div class="mini-row"><span>' + tr("bookingScreens.duration", "Tempoh") + '</span><strong>' + tr("booking.minutes", (d.duration_minutes || "—") + " minit", { count: d.duration_minutes || 0 }) + "</strong></div>" +
      "</div>";
    waNote(d);
    // the review screen's note can still hold an earlier error; replace it on success
    setNote(tr("booking.saved", "Tempahan disimpan · rujukan " + (d.booking_reference || ""),
               { ref: d.booking_reference }), "ok");
  }

  window.TechaamBooking.canProceed = checkForm;

  /* ---------------- patient fields ---------------- */
  function paintFormMessages() {
    const f = checkForm();
    const nameMsg = $("nameMsg");
    const icMsg = $("icMsg");
    const phoneMsg = $("phoneMsg");
    const raw = state.form;

    if (nameMsg) {
      const touched = (raw.full_name || "").trim().length > 0;
      nameMsg.textContent = !touched ? "" : (f.nameOk ? "" : tr("validation.fullName", "Masukkan nama penuh (sekurang-kurangnya 2 aksara)."));
      nameMsg.className = "tiny field-msg" + (touched && !f.nameOk ? " is-error" : "");
    }
    if (icMsg) {
      const d = digits(raw.identification_number);
      icMsg.textContent = d.length === 0 ? tr("validation.icFormatHint", "Format: XXXXXX-XX-XXXX") :
        (f.icOk ? tr("validation.icOk", "Format betul") : tr("validation.icDigits", "Perlu 12 digit (XXXXXX-XX-XXXX)."));
      icMsg.className = "tiny field-msg" + (d.length > 0 && !f.icOk ? " is-error" : "");
    }
    if (phoneMsg) {
      const d = digits(raw.phone_number);
      phoneMsg.textContent = d.length === 0 ? tr("validation.phoneHint", "Kod negara +60 digunakan secara automatik.") :
        (f.phoneOk ? tr("validation.phoneSaved", "Akan disimpan sebagai " + f.phone, { phone: f.phone }) : tr("validation.phoneInvalid", "Nombor tidak sah. Contoh: 012-345 6789."));
      phoneMsg.className = "tiny field-msg" + (d.length > 0 && !f.phoneOk ? " is-error" : "");
    }
  }

  function bindPatientField(id, key, msgId) {
    const el = $(id);
    if (!el) return;
    el.addEventListener("input", () => {
      state.form[key] = el.value;
      state.patient = null;            // any edit invalidates a previous registration
      paintFormMessages();
      updateSummary();
    });
    el.addEventListener("blur", () => { if (msgId) paintFormMessages(); });
  }

  bindPatientField("fullName", "full_name");
  bindPatientField("idNumber", "identification_number");
  bindPatientField("phoneNumber", "phone_number");
  paintFormMessages();

  /* ---------------- boot ---------------- */
  (async function init() {
    renderCalendar();
    updateSummary();

    try {
      const [svc, den] = await Promise.all([DentalAPI.services(), DentalAPI.dentists()]);
      state.services = svc.data.services;
      state.dentists = den.data.dentists;
      $("liveServices").textContent = state.services.length;
      $("liveDentists").textContent = state.dentists.length;
      const sc = $("serviceCount");
      if (sc) sc.textContent = state.services.length + " servis aktif";
      const shortest = state.services.reduce((min, s) => Math.min(min, s.duration_minutes), 999);
      if (isFinite(shortest)) $("liveShortest").innerHTML = shortest + "<small>" + (window.i18n ? i18n.t("bookingScreens.shortestUnit") : "minit") + "</small>";
      renderServices();
      renderDentists();

      // no auto-selection: the patient picks the service, so the router guard means something
      window.dispatchEvent(new Event("booking:change"));
    } catch (e) {
      $("serviceList").innerHTML =
        '<p class="tiny" style="margin:0;color:var(--error)">Tidak dapat memuatkan katalog servis (' + e.code + '). Pastikan backend n8n aktif.</p>';
    }

    const tomorrow = new Date(Date.now() + 86400000);
    const t = klParts(tomorrow);
    state.date = (t.m === nowKL.m && t.y === nowKL.y) ? { y: t.y, m: t.m, day: t.day } : { y: t.y, m: t.m, day: 1 };
    state.month = { y: t.y, m: t.m };
    renderCalendar();
    updateSummary();
    refreshAvailability();

    // home tile only: show how many slots the clinic actually has on the default
    // date, without pre-selecting a service (the patient still has to choose)
    if (!state.service && state.services.length && state.date) {
      DentalAPI.availability(state.services[0].service_code, isoDate(state.date), "")
        .then((r) => {
          const tile = $("liveSlots");
          if (tile) tile.textContent = r.data.count;
        })
        .catch(() => { /* the tile keeps its dash; the booking flow reports its own errors */ });
    }
  })();
})();
