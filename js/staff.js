/* DentaFlow — staff dashboard wired to DENTAL_05_Staff. */

(() => {
  const TZ = "Asia/Kuala_Lumpur";
  const $ = (id) => document.getElementById(id);

  let day = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
  let rows = [];

  const STATUS_LABEL = {
    PENDING_CONFIRMATION: "Menunggu",
    CONFIRMED: "Disahkan",
    CHECKED_IN: "Daftar masuk",
    IN_PROGRESS: "Sedang dirawat",
    COMPLETED: "Selesai",
    CANCELLED: "Batal",
    NO_SHOW: "Tidak hadir"
  };
  const STATUS_CLASS = {
    PENDING_CONFIRMATION: "chip--pending",
    CONFIRMED: "chip--confirmed",
    CHECKED_IN: "chip--done",
    IN_PROGRESS: "chip--done",
    COMPLETED: "chip--done",
    CANCELLED: "chip--error",
    NO_SHOW: "chip--error"
  };

  function time(iso) {
    return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false })
      .format(new Date(iso));
  }
  function setText(id, v) { const el = $(id); if (el) el.textContent = v; }
  function setAuth(message, ok) {
    $("authText").textContent = message;
    $("keyBtn").hidden = !!ok;
  }

  function askKey() {
    const value = prompt("Staff key (X-TECHAAM-KEY):");
    if (!value) return;
    DentalAPI.setStaffKey(value.trim());
    load();
  }

  function renderKpis(d) {
    setText("kpiTotal", d.counts.total);
    setText("kpiConfirmed", d.counts.confirmed);
    setText("kpiPending", d.counts.pending + d.counts.checked_in + d.counts.in_progress);
    setText("kpiLost", d.counts.cancelled + d.counts.no_show);

    const ring = document.querySelector(".ring .bar");
    const pct = d.utilisation_percent === null ? 0 : Math.max(0, Math.min(100, d.utilisation_percent));
    if (ring) ring.setAttribute("stroke-dashoffset", String(314 * (1 - pct / 100)));
    const mid = document.querySelector(".ring .mid b");
    if (mid) mid.textContent = (d.utilisation_percent === null ? "—" : pct) + (d.utilisation_percent === null ? "" : "%");
    const sub = document.querySelector(".ring-wrap .small");
    if (sub) sub.textContent = d.booked_minutes + " minit ditempah · " + d.chairs_active + " kerusi aktif";
  }

  function actionsFor(row) {
    const wrap = document.createElement("div");
    wrap.className = "acts";
    const add = (label, action, cls) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      if (cls) b.className = cls;
      b.addEventListener("click", () => act(row.booking_reference, action, b));
      wrap.appendChild(b);
    };
    if (row.status === "PENDING_CONFIRMATION") add("Sahkan", "CONFIRM", "btn-soft");
    if (row.status === "CONFIRMED") add("Daftar masuk", "CHECK_IN", "btn-soft");
    if (row.status === "CHECKED_IN") add("Mula", "START", "btn-soft");
    if (row.status === "IN_PROGRESS") add("Selesai", "COMPLETE", "btn-soft");
    if (["CONFIRMED", "CHECKED_IN"].indexOf(row.status) !== -1) {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "Tidak hadir";
      b.addEventListener("click", () => act(row.booking_reference, "NO_SHOW", b));
      wrap.appendChild(b);
    }
    return wrap;
  }

  function renderRows(list) {
    const wrap = $("apptRows");
    wrap.innerHTML = "";
    if (!list.length) {
      wrap.innerHTML = '<div class="empty" style="padding:18px;text-align:center;color:var(--ink-3);font-size:.82rem">Tiada temujanji pada tarikh ini.</div>';
      return;
    }
    list.forEach((row) => {
      const el = document.createElement("div");
      el.className = "row";
      el.innerHTML =
        '<div class="when"><b>' + time(row.start_at) + "</b><span>" + row.status.toLowerCase().replace("_", " ") + "</span></div>" +
        '<div class="who"><strong>' + row.service_name + " — " + row.patient_reference + "</strong>" +
        "<span>" + row.dentist_name + " · " + row.resource_name + "</span></div>" +
        '<div><span class="chip chip--status ' + (STATUS_CLASS[row.status] || "chip--muted") + '">' +
        (STATUS_LABEL[row.status] || row.status) + "</span></div>";
      el.appendChild(actionsFor(row));
      wrap.appendChild(el);
    });
  }

  async function act(reference, action, button) {
    button.disabled = true;
    try {
      await DentalAPI.action({ booking_reference: reference, action: action, staff_key: DentalAPI.getStaffKey() });
      await load();
    } catch (e) {
      alert(e.message + " (" + e.code + ")");
    } finally {
      button.disabled = false;
    }
  }

  async function renderWeek() {
    const card = document.getElementById("week");
    if (!card) return;
    const grid = card.querySelector(".week");
    if (!grid) return;

    const base = new Date(day + "T00:00:00Z");
    const dow = (base.getUTCDay() + 6) % 7; // Monday = 0
    const monday = new Date(base);
    monday.setUTCDate(base.getUTCDate() - dow);
    const days = [];
    for (let i = 0; i < 5; i++) {
      const d = new Date(monday);
      d.setUTCDate(monday.getUTCDate() + i);
      days.push(d.toISOString().slice(0, 10));
    }

    try {
      const res = await DentalAPI.staffAppointments({ date_from: days[0], date_to: days[4] });
      const all = res.data.appointments || [];
      const counts = days.map((d) => all.filter((a) =>
        new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(a.start_at)) === d).length);
      const active = days.map((d) => all.filter((a) =>
        new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(a.start_at)) === d &&
        ["CANCELLED", "NO_SHOW"].indexOf(a.status) === -1).length);

      grid.innerHTML = "";
      const head = document.createElement("div");
      head.textContent = "";
      grid.appendChild(head);
      ["Isn", "Sel", "Rab", "Kha", "Jum"].forEach((label, i) => {
        const h = document.createElement("div");
        h.className = "hd";
        h.textContent = label;
        grid.appendChild(h);
      });
      const rowLabel = document.createElement("div");
      rowLabel.className = "hr";
      rowLabel.textContent = "aktif";
      grid.appendChild(rowLabel);
      counts.forEach((c, i) => {
        const cell = document.createElement("div");
        cell.className = "cell" + (active[i] ? " has" : "");
        cell.style.cssText = "display:grid;place-items:center;font-size:.8rem;font-weight:700";
        cell.textContent = active[i] ? String(active[i]) : "–";
        cell.title = c + " temujanji";
        grid.appendChild(cell);
      });
    } catch (e) {
      grid.innerHTML = '<p class="tiny muted" style="margin:0">Tidak dapat memuatkan minggu ini (' + e.code + ').</p>';
    }
  }

  async function load() {
    const key = DentalAPI.getStaffKey();
    if (!key) { setAuth("Masukkan staff key untuk melihat jadual sebenar.", false); return; }
    try {
      const res = await DentalAPI.staffDashboard(day);
      const d = res.data;
      setAuth("Dimuatkan daripada pangkalan data · " + d.date, true);
      renderKpis(d);
      rows = d.appointments || [];
      renderRows(rows);
      renderWeek();
    } catch (e) {
      if (e.code === "UNAUTHORIZED") {
        setAuth("Staff key tidak sah — cuba lagi.", false);
      } else {
        setAuth("Ralat: " + e.message + " (" + e.code + ")", false);
      }
    }
  }

  $("keyBtn").addEventListener("click", askKey);

  /* date stepper injected next to the section heading */
  const head = document.querySelector("#today .section-head");
  if (head) {
    const nav = document.createElement("div");
    nav.style.cssText = "display:flex;gap:6px;align-items:center";
    nav.innerHTML =
      '<button type="button" id="dPrev" aria-label="Hari sebelum" style="padding:4px 10px">‹</button>' +
      '<span class="tiny muted" id="dLabel" style="min-width:96px;text-align:center">' + day + "</span>" +
      '<button type="button" id="dNext" aria-label="Hari seterusnya" style="padding:4px 10px">›</button>';
    head.appendChild(nav);
    nav.querySelector("#dPrev").addEventListener("click", () => shift(-1));
    nav.querySelector("#dNext").addEventListener("click", () => shift(1));
  }

  function shift(delta) {
    const d = new Date(day + "T00:00:00Z");
    d.setUTCDate(d.getUTCDate() + delta);
    day = d.toISOString().slice(0, 10);
    const label = $("dLabel");
    if (label) label.textContent = day;
    load();
  }

  /* wipe any static placeholder rows before the first fetch */
  const wrap = $("apptRows");
  if (wrap) wrap.innerHTML = '<div class="empty" style="padding:18px;text-align:center;color:var(--ink-3);font-size:.82rem">Memuatkan…</div>';
  ["kpiTotal", "kpiConfirmed", "kpiPending", "kpiLost"].forEach((id) => setText(id, "—"));

  load();
})();
