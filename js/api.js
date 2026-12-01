/* DentaFlow API client — satu tempat untuk URL, auth, timeout dan ralat. */

const DentalAPI = (() => {
  const BASE = "https://n8n.demoappchat.com/webhook/dental";
  const TIMEOUT_MS = 20000;
  const KEY_STORAGE = "dentaflow_staff_key";
  let localMode = false;
  let csrfToken = "";

  async function localJson(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    if (options.body) headers["Content-Type"] = "application/json";
    if (csrfToken) headers["X-CSRF-Token"] = csrfToken;

    let res;
    try {
      res = await fetch("/local/" + path, {
        ...options, headers, signal: controller.signal, credentials: "same-origin"
      });
    } catch (err) {
      clearTimeout(timer);
      if (err.name === "AbortError") throw new ApiError("TIMEOUT", "Pelayan lokal tidak menjawab.", 0);
      throw new ApiError("LOCAL_GATEWAY", "Gateway lokal tidak berjalan. Jalankan: python serve.py", 0);
    }
    clearTimeout(timer);

    let payload;
    try { payload = await res.json(); } catch (e) {
      throw new ApiError("BAD_RESPONSE", "Jawapan gateway tidak sah.", res.status);
    }
    if (payload && payload.data && payload.data.csrf) csrfToken = payload.data.csrf;
    if (!res.ok || payload.success === false) {
      const err = payload.error || {};
      throw new ApiError(err.code || "HTTP_" + res.status, err.message || "Ralat tidak dijangka.", res.status, payload.data || null);
    }
    return payload;
  }

  class ApiError extends Error {
    constructor(code, message, status, data) {
      super(message);
      this.code = code;
      this.status = status;
      this.data = data || null;
    }
  }

  function staffKey() {
    try { return sessionStorage.getItem(KEY_STORAGE) || ""; } catch (e) { return ""; }
  }

  function setStaffKey(key) {
    try {
      if (key) sessionStorage.setItem(KEY_STORAGE, key);
      else sessionStorage.removeItem(KEY_STORAGE);
    } catch (e) { /* storage disabled */ }
  }

  async function request(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    const headers = { Accept: "application/json", ...(options.headers || {}) };
    if (options.body) headers["Content-Type"] = "application/json";

    if (location.protocol === "file:") {
      clearTimeout(timer);
      throw new ApiError("FILE_PROTOCOL",
        "Aplikasi dibuka sebagai fail (file://). Buka melalui http://localhost:8789", 0);
    }

    let res;
    try {
      res = await fetch(BASE + path, { ...options, headers, signal: controller.signal });
    } catch (err) {
      clearTimeout(timer);
      if (err.name === "AbortError") throw new ApiError("TIMEOUT", "Pelayan mengambil masa terlalu lama.", 0);
      throw new ApiError("NETWORK", "Tidak dapat menghubungi pelayan n8n.", 0);
    }
    clearTimeout(timer);

    let payload;
    try { payload = await res.json(); } catch (e) {
      throw new ApiError("BAD_RESPONSE", "Jawapan pelayan tidak sah.", res.status);
    }

    if (!res.ok || payload.success === false) {
      const err = payload.error || {};
      throw new ApiError(err.code || "HTTP_" + res.status, err.message || "Ralat tidak dijangka.", res.status, payload.data || null);
    }
    return payload;
  }

  return {
    ApiError,
    getStaffKey: staffKey,
    setStaffKey,

    health() { return request("/health"); },
    services() { return request("/services"); },
    dentists(serviceCode) {
      return request("/dentists" + (serviceCode ? "?service_code=" + encodeURIComponent(serviceCode) : ""));
    },
    availability(serviceCode, date, dentistId) {
      const qs = new URLSearchParams({ service_code: serviceCode, date });
      if (dentistId) qs.set("dentist_id", dentistId);
      return localJson("availability?" + qs.toString());
    },
    registerPatient(payload) {
      return localJson("patients/register", { method: "POST", body: JSON.stringify(payload) });
    },
    book(payload) {
      // the gateway owns the transactional write; it injects the staff key when a staff session exists
      return localJson("appointments", { method: "POST", body: JSON.stringify(payload) });
    },
    myAppointments() {
      return localJson("my-appointments");
    },

    getAppointment(reference, token) {
      const qs = new URLSearchParams({ reference, token });
      return request("/appointments?" + qs.toString());
    },
    action(payload) {
      if (localMode) {
        const clean = Object.assign({}, payload);
        delete clean.staff_key; // the gateway injects the real key server-side
        return localJson("action", { method: "POST", body: JSON.stringify(clean) });
      }
      return request("/appointments/action", {
        method: "POST",
        headers: payload && payload.staff_key ? { "X-TECHAAM-KEY": String(payload.staff_key) } : {},
        body: JSON.stringify(payload)
      });
    },
    setCsrf(token) { csrfToken = token || ""; },
    getCsrf() { return csrfToken; },
    me() {
      return fetch("/auth/me", { credentials: "same-origin" }).then((r) => r.json()).then((p) => {
        if (p && p.data && p.data.csrf) csrfToken = p.data.csrf;
        return p;
      });
    },
    login(username, password) {
      return fetch("/auth/login", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password })
      }).then(async (res) => {
        const payload = await res.json().catch(() => ({}));
        if (!res.ok || !payload.success) {
          const err = (payload && payload.error) || {};
          throw new ApiError(err.code || "LOGIN_FAILED", err.message || "Log masuk gagal.", res.status);
        }
        if (payload.data && payload.data.csrf) {
          csrfToken = payload.data.csrf;
          if (payload.data.mode === "PRODUCTION") localMode = true;
        }
        return payload;
      });
    },
    logout() {
      return fetch("/auth/logout", { method: "POST", credentials: "same-origin",
        headers: csrfToken ? { "X-CSRF-Token": csrfToken } : {} }).then((r) => r.json()).catch(() => ({}));
    },
    settings() {
      const body = { action: "list" };
      if (localMode) return localJson("staff/settings", { method: "POST", body: JSON.stringify(body) });
      return request("/staff/settings", { method: "POST", headers: { "X-TECHAAM-KEY": staffKey() }, body: JSON.stringify(body) });
    },
    saveSettings(values) {
      const body = { action: "save", values };
      if (localMode) return localJson("staff/settings", { method: "POST", body: JSON.stringify(body) });
      return request("/staff/settings", { method: "POST", headers: { "X-TECHAAM-KEY": staffKey() }, body: JSON.stringify(body) });
    },
    // blocks: dentist leave and chair downtime (DENTAL_09_Blocks)
    blocks(params = {}) {
      const body = Object.assign({ action: "list" }, params);
      if (localMode) return localJson("staff/blocks", { method: "POST", body: JSON.stringify(body) });
      return request("/staff/blocks", { method: "POST", headers: { "X-TECHAAM-KEY": staffKey() }, body: JSON.stringify(body) });
    },
    saveBlock(payload) {
      const body = Object.assign({ action: "create" }, payload);
      if (localMode) return localJson("staff/blocks", { method: "POST", body: JSON.stringify(body) });
      return request("/staff/blocks", { method: "POST", headers: { "X-TECHAAM-KEY": staffKey() }, body: JSON.stringify(body) });
    },
    deactivateBlock(blockId) {
      const body = { action: "deactivate", block_id: blockId };
      if (localMode) return localJson("staff/blocks", { method: "POST", body: JSON.stringify(body) });
      return request("/staff/blocks", { method: "POST", headers: { "X-TECHAAM-KEY": staffKey() }, body: JSON.stringify(body) });
    },
    staffAppointments(params = {}) {
      const qs = new URLSearchParams(params);
      if (localMode) return localJson("staff/appointments?" + qs.toString());
      return request("/staff/appointments?" + qs.toString(), { headers: { "X-TECHAAM-KEY": staffKey() } });
    },
    staffDashboard(date) {
      const qs = date ? "?date=" + date : "";
      if (localMode) return localJson("staff/dashboard" + qs);
      return request("/staff/dashboard" + qs, { headers: { "X-TECHAAM-KEY": staffKey() } });
    },
    staffAnalytics(params = {}) {
      const qs = new URLSearchParams(params);
      if (localMode) return localJson("staff/analytics?" + qs.toString());
      return request("/staff/analytics?" + qs.toString(), { headers: { "X-TECHAAM-KEY": staffKey() } });
    },
    catalogue() {
      if (localMode) return localJson("staff/catalogue");
      return request("/staff/catalogue", { headers: { "X-TECHAAM-KEY": staffKey() } });
    },
    saveCatalogue(resource, mode, data) {
      if (localMode) return localJson("staff/catalogue", {
        method: "POST", body: JSON.stringify({ resource, mode, data })
      });
      return request("/staff/catalogue", {
        method: "POST",
        headers: { "X-TECHAAM-KEY": staffKey() },
        body: JSON.stringify({ resource, mode, data })
      });
    },
    staffPatients(q) {
      const qs = new URLSearchParams({ q: q || "" });
      if (localMode) return localJson("staff/patients?" + qs.toString());
      return request("/staff/patients?" + qs.toString(), { headers: { "X-TECHAAM-KEY": staffKey() } });
    },
    patientProfile(patientId) {
      const qs = new URLSearchParams({ patient_id: patientId });
      if (localMode) return localJson("staff/patients/profile?" + qs.toString());
      return request("/staff/patients/profile?" + qs.toString(), { headers: { "X-TECHAAM-KEY": staffKey() } });
    },
    session() { return localJson("session"); },
    startSession() { return localJson("session", { method: "POST" }); },
    endSession() { return localJson("session", { method: "DELETE" }); },
    setLocalMode(on) { localMode = !!on; },
    isLocalMode() { return localMode; }
  };
})();
