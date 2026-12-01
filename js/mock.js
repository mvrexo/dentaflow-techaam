/* DentaFlow — PRE-VIEW mock interactions.
   Semua nilai di sini ialah contoh statik untuk kelulusan reka bentuk.
   Tiada panggilan API. Setelah diluluskan, fail ini diganti dengan booking.js. */

(() => {
  const TZ = "Asia/Kuala_Lumpur";
  const state = {
    service: { code: "SCALING", name: "Scaling", dur: 30 },
    dentist: { id: "DEN-A", name: "Dr. Aisyah" },
    date: null,
    time: null,
    month: null
  };

  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, "0");

  /* ---------- header date ---------- */
  const today = new Date();
  const todayStr = new Intl.DateTimeFormat("ms-MY", {
    timeZone: TZ, weekday: "long", day: "numeric", month: "long", year: "numeric"
  }).format(today);
  $("todayLine").textContent = todayStr + " · Klinik Pergigian DentaFlow (contoh)";

  /* ---------- calendar ---------- */
  function klParts(d) {
    const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
    const [y, m, day] = f.format(d).split("-").map(Number);
    return { y, m, day };
  }

  const nowKL = klParts(new Date());
  state.month = { y: nowKL.y, m: nowKL.m };

  function monthLabel(y, m) {
    return new Intl.DateTimeFormat("ms-MY", { month: "long", year: "numeric" })
      .format(new Date(Date.UTC(y, m - 1, 1)));
  }

  function renderCalendar() {
    const { y, m } = state.month;
    $("calMonth").textContent = monthLabel(y, m);

    const grid = $("calGrid");
    grid.innerHTML = "";

    ["Is", "Se", "Ra", "Ka", "Ju", "Sa", "Ah"].forEach((d) => {
      const el = document.createElement("div");
      el.className = "cal-dow";
      el.textContent = d;
      grid.appendChild(el);
    });

    const first = new Date(Date.UTC(y, m - 1, 1));
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const startCol = (first.getUTCDay() + 6) % 7; // Monday-first

    for (let i = 0; i < startCol; i++) {
      const filler = document.createElement("div");
      filler.className = "day is-empty";
      grid.appendChild(filler);
    }

    const isSameMonthAsToday = y === nowKL.y && m === nowKL.m;

    for (let d = 1; d <= daysInMonth; d++) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "day";
      btn.textContent = d;

      const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sunday
      const isPast = isSameMonthAsToday && d < nowKL.day;
      const isToday = isSameMonthAsToday && d === nowKL.day;
      if (isToday) btn.classList.add("is-today");
      if (isPast || dow === 0) btn.disabled = true;

      if (state.date && state.date.d === d && state.date.m === m && state.date.y === y) {
        btn.classList.add("is-selected");
      }

      btn.addEventListener("click", () => {
        state.date = { y, m, d };
        state.time = null;
        renderCalendar();
        renderSlots();
      });

      grid.appendChild(btn);
    }
  }

  $("calPrev").addEventListener("click", () => {
    let { y, m } = state.month;
    m -= 1; if (m === 0) { m = 12; y -= 1; }
    state.month = { y, m };
    renderCalendar();
  });

  $("calNext").addEventListener("click", () => {
    let { y, m } = state.month;
    m += 1; if (m === 13) { m = 1; y += 1; }
    state.month = { y, m };
    renderCalendar();
  });

  /* ---------- slots (deterministic per date + dentist) ---------- */
  function hash(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 100000;
    return h;
  }

  function timeLabel(minutes) {
    const h = Math.floor(minutes / 60);
    const mm = minutes % 60;
    const suffix = h < 12 ? "am" : "pm";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${pad(h12)}:${pad(mm)} ${suffix}`;
  }

  function renderSlots() {
    const grid = $("slotGrid");
    const countEl = $("slotCount");
    grid.innerHTML = "";

    if (!state.date) {
      countEl.textContent = "Pilih tarikh dahulu";
      const hint = document.createElement("p");
      hint.className = "tiny muted";
      hint.style.margin = "0";
      hint.textContent = "Waktu tersedia akan dipaparkan selepas tarikh dipilih.";
      grid.appendChild(hint);
      updateSummary();
      return;
    }

    const dateKey = `${state.date.y}-${pad(state.date.m)}-${pad(state.date.d)}`;
    const seed = hash(dateKey + state.dentist.id);

    const slots = [];
    for (let t = 9 * 60; t <= 16 * 60 + 30; t += 30) {
      const busy = (hash(dateKey + state.dentist.id + t) % 7) === 0;
      slots.push({ minutes: t, busy });
    }

    const free = slots.filter((s) => !s.busy).length;
    countEl.textContent = `${free} slot kosong · ${state.dentist.name}`;
    const hintEl = $("slotHint");
    if (hintEl) hintEl.textContent = state.service.name + " · " + state.dentist.name;

    slots.forEach((s) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "slot";
      b.textContent = timeLabel(s.minutes);

      if (s.busy) {
        b.disabled = true;
        b.title = "Telah ditempah";
      } else {
        b.addEventListener("click", () => {
          state.time = s.minutes;
          renderSlots();
        });
      }
      if (state.time === s.minutes) b.classList.add("is-active");
      grid.appendChild(b);
    });

    // seed pilihan pertama sekali sahaja
    if (!state.time && seed % 3 !== 0) {
      const firstFree = slots.find((s) => !s.busy);
      if (firstFree) state.time = firstFree.minutes;
      renderSlots();
      return;
    }

    updateSummary();
  }

  /* ---------- summary ---------- */
  function dateLabel() {
    if (!state.date) return "—";
    return new Intl.DateTimeFormat("ms-MY", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
      .format(new Date(Date.UTC(state.date.y, state.date.m - 1, state.date.d)));
  }

  function updateSummary() {
    $("sumService").textContent = state.service.name;
    $("sumDentist").textContent = state.dentist.name;
    $("sumDate").textContent = dateLabel();
    $("sumTime").textContent = state.time === null ? "—" : timeLabel(state.time);
    $("sumDur").textContent = state.service.dur + " minit";
    $("sumChair").textContent = state.dentist.id === "DEN-A" ? "Kerusi 1" : "Kerusi 2";

    const ready = Boolean(state.date && state.time !== null && $("refInput").value.trim());
    const btn = $("confirmBtn");
    btn.disabled = !ready;
    $("confirmNote").textContent = ready
      ? "Butang ini akan menghantar tempahan sebenar selepas backend disambungkan."
      : "Pilih tarikh dan waktu untuk meneruskan.";
  }

  /* ---------- services ---------- */
  $("serviceList").addEventListener("click", (e) => {
    const card = e.target.closest(".svc");
    if (!card) return;
    document.querySelectorAll(".svc").forEach((c) => c.classList.remove("is-selected"));
    card.classList.add("is-selected");
    state.service = { code: card.dataset.code, name: card.dataset.name, dur: Number(card.dataset.dur) };
    state.time = null;
    renderSlots();
  });

  /* ---------- dentists ---------- */
  $("dentistList").addEventListener("click", (e) => {
    const card = e.target.closest(".dentist");
    if (!card) return;
    document.querySelectorAll(".dentist").forEach((c) => c.classList.remove("is-selected"));
    card.classList.add("is-selected");
    state.dentist = { id: card.dataset.id, name: card.dataset.name };
    state.time = null;
    renderSlots();
  });

  $("refInput").addEventListener("input", updateSummary);

  $("confirmBtn").addEventListener("click", () => {
    $("confirmNote").textContent =
      "PRE-VIEW sahaja — tiada tempahan dihantar. Selepas kelulusan, butang ini memanggil n8n dan memaparkan booking reference sebenar.";
  });

  /* ---------- boot ---------- */
  // default: hari esok (jika dalam bulan yang sama), jika tidak hari pertama bulan hadapan
  const tomorrow = new Date(Date.UTC(nowKL.y, nowKL.m - 1, nowKL.day + 1));
  const tParts = klParts(tomorrow);
  if (tParts.m === nowKL.m && tParts.y === nowKL.y) {
    state.date = { y: tParts.y, m: tParts.m, d: tParts.day };
  } else {
    state.month = { y: tParts.y, m: tParts.m };
    state.date = { y: tParts.y, m: tParts.m, d: 1 };
  }

  renderCalendar();
  renderSlots();
  updateSummary();
})();
