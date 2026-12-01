/* DentaFlow — patient appointment self-service (confirm / reschedule / cancel). */

(() => {
  const TZ = "Asia/Kuala_Lumpur";
  const $ = (id) => document.getElementById(id);
  const params = new URLSearchParams(location.search);
  let current = { ref: "", token: "" };

  const STATUS_MS = {
    PENDING_CONFIRMATION: "Menunggu pengesahan",
    CONFIRMED: "Disahkan",
    CHECKED_IN: "Telah daftar masuk",
    IN_PROGRESS: "Sedang dirawat",
    COMPLETED: "Selesai",
    CANCELLED: "Dibatalkan",
    NO_SHOW: "Tidak hadir"
  };

  function when(iso) {
    return new Intl.DateTimeFormat("ms-MY", {
      timeZone: TZ, weekday: "short", day: "numeric", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit", hour12: false
    }).format(new Date(iso));
  }

  function note(text, kind) {
    const el = $("lookupNote");
    el.textContent = text;
    el.style.color = kind === "error" ? "var(--error)" : kind === "ok" ? "var(--success)" : "";
  }

  function render(d) {
    const terminal = ["COMPLETED", "CANCELLED", "NO_SHOW"].indexOf(d.status) !== -1;
    const area = $("detailArea");
    area.innerHTML =
      '<article class="card glass detail-hero">' +
        '<div class="eyebrow">Rujukan tempahan</div>' +
        '<div class="ref">' + d.booking_reference + "</div>" +
        '<div class="small" style="margin-top:6px"><span class="chip chip--status ' +
          (d.status === "CANCELLED" || d.status === "NO_SHOW" ? "chip--error" : "chip--confirmed") + '">' +
          (STATUS_MS[d.status] || d.status) + "</span></div>" +
        '<dl class="detail-grid">' +
          "<dt>Servis</dt><dd>" + d.service_name + "</dd>" +
          "<dt>Doktor</dt><dd>" + d.dentist_name + "</dd>" +
          "<dt>Kerusi</dt><dd>" + d.resource_name + "</dd>" +
          "<dt>Masa</dt><dd>" + when(d.start_at) + "</dd>" +
          "<dt>Tempoh</dt><dd>" + d.duration_minutes + " minit</dd>" +
          "<dt>Rujukan pesakit</dt><dd>" + d.patient_reference + "</dd>" +
        "</dl>" +
        (terminal ? "" :
          '<hr class="divider" />' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            (d.status === "PENDING_CONFIRMATION" ? '<button class="btn-primary" id="btnConfirm">Sahkan kehadiran</button>' : "") +
            '<button class="btn-ghost" id="btnResched">Jadual semula</button>' +
            '<button class="btn btn-ghost" id="btnCancel" style="color:var(--error);border-color:rgba(201,76,76,.3)">Batal</button>' +
          "</div>" +
          '<div id="reschedBox" hidden style="margin-top:12px">' +
            '<label class="tiny muted" for="newTime" style="display:block;margin-bottom:6px;font-weight:700">Masa baharu</label>' +
            '<input id="newTime" type="datetime-local" style="padding:10px 12px;border-radius:12px;border:1px solid var(--line);font-family:var(--font)" />' +
            '<button class="btn-soft" id="btnDoResched" style="margin-left:8px">Hantar</button>' +
          "</div>") +
      "</article>";

    if ($("btnConfirm")) $("btnConfirm").addEventListener("click", () => act("CONFIRM", "Kehadiran disahkan."));
    if ($("btnCancel")) $("btnCancel").addEventListener("click", () => {
      if (confirm("Batalkan tempahan ini? Slot akan dilepaskan untuk pesakit lain.")) act("CANCEL", "Tempahan dibatalkan.");
    });
    if ($("btnResched")) $("btnResched").addEventListener("click", () => {
      $("reschedBox").hidden = !$("reschedBox").hidden;
    });
    if ($("btnDoResched")) $("btnDoResched").addEventListener("click", async () => {
      const value = $("newTime").value;
      if (!value) { note("Pilih tarikh dan masa baharu.", "error"); return; }
      const iso = new Date(value).toISOString();
      await act("RESCHEDULE", "Tempahan dijadual semula.", { start_at: iso });
    });
  }

  async function act(action, okMessage, extra) {
    try {
      const payload = Object.assign({
        booking_reference: current.ref,
        access_token: current.token,
        action: action
      }, extra || {});
      const res = await DentalAPI.action(payload);
      note(okMessage, "ok");
      if (action === "RESCHEDULE" && res.data && res.data.new_booking_reference) {
        current.ref = res.data.new_booking_reference;
        // token changes on reschedule, so ask the user to look it up again
        note("Dijadual semula ke " + new Date(res.data.start_at).toLocaleString("ms-MY", { timeZone: TZ }) + ". Sila simpan token baharu yang diberikan melalui pengesahan.", "ok");
        await load(current.ref, current.token);
        return;
      }
      await load(current.ref, current.token);
    } catch (e) {
      note(e.message + " (" + e.code + ")", "error");
    }
  }

  async function load(ref, token) {
    if (!ref || !token) { note("Rujukan dan token diperlukan.", "error"); return; }
    try {
      const res = await DentalAPI.getAppointment(ref, token);
      current = { ref, token };
      render(res.data);
      note("Dimuatkan daripada pangkalan data.", "ok");
    } catch (e) {
      $("detailArea").innerHTML = "";
      note(e.code === "FORBIDDEN" ? "Token tidak sah untuk tempahan ini." : e.message, "error");
    }
  }

  $("lookupForm").addEventListener("submit", (e) => {
    e.preventDefault();
    load($("refInput").value.trim().toUpperCase(), $("tokenInput").value.trim());
  });

  const ref = params.get("ref");
  const token = params.get("token");
  if (ref) $("refInput").value = ref;
  if (token) $("tokenInput").value = token;
  if (ref && token) load(ref, token);
})();
