/* DentaFlowAI — floating assistant (patient + staff), bilingual, read-only.
 *
 * Everything factual comes from the gateway (/local/ai/chat), which reads the transactional store
 * and the catalogue server-side. This file never invents data and never sends identifiers.
 */
(function () {
  "use strict";

  var state = { open: false, busy: false, messages: [], mode: "patient" };

  var SUGGEST = {
    patient: ["ai.suggest.slots", "ai.suggest.services", "ai.suggest.hours", "ai.suggest.howToBook"],
    staff: ["ai.suggest.summary", "ai.suggest.today", "ai.suggest.dentists", "ai.suggest.cancellations"]
  };

  function convId() {
    try {
      var id = sessionStorage.getItem("dentaflow.aiConv");
      if (!id) {
        id = "c-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
        sessionStorage.setItem("dentaflow.aiConv", id);
      }
      return id;
    } catch (e) {
      return "c-" + Date.now().toString(36);
    }
  }

  function t(key, fallback) {
    return window.i18n ? i18n.t(key) : fallback;
  }

  function esc(s) {
    var d = document.createElement("div");
    d.textContent = String(s == null ? "" : s);
    return d.innerHTML;
  }

  function detectMode() {
    // staff mode is a server fact: the chat request simply returns staff data when a session exists
    return document.body.dataset.app === "staff" ? "staff" : "patient";
  }

  function build() {
    if (document.getElementById("aiPanel")) return;
    var wrap = document.createElement("div");
    wrap.id = "aiPanel";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "true");
    wrap.setAttribute("aria-label", "DentaFlowAI");
    wrap.hidden = true;
    wrap.innerHTML =
      '<div class="ai-backdrop" data-ai-close></div>' +
      '<section class="ai-sheet">' +
      '  <header class="ai-head">' +
      '    <div class="ai-avatar" aria-hidden="true">' +
      '      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">' +
      '        <path d="M12 3c2 0 3 1 4.5 1S19 3 20 4s1 3 0 5-2 3-2 6a4 4 0 0 1-8 0c0-3-1-4-2-6s-1-4 0-5 1.5-1 2-1S10 3 12 3Z"/></svg>' +
      '    </div>' +
      '    <div class="ai-titles"><strong data-i18n="ai.title">DentaFlowAI</strong>' +
      '      <span class="tiny muted" data-i18n="ai.subtitle">Pembantu Pergigian Pintar</span></div>' +
      '    <button class="ai-x" type="button" data-ai-close aria-label="' + esc(t("common.close", "Tutup")) + '">×</button>' +
      '  </header>' +
      '  <div class="ai-log" id="aiLog" aria-live="polite"></div>' +
      '  <div class="ai-suggest" id="aiSuggest"></div>' +
      '  <form class="ai-compose" id="aiForm">' +
      '    <input id="aiInput" type="text" maxlength="600" autocomplete="off" ' +
      '      data-i18n-placeholder="ai.placeholder" placeholder="Tanya DentaFlowAI..." aria-label="DentaFlowAI" />' +
      '    <button class="btn-primary" type="submit" id="aiSend" data-i18n="ai.send">Hantar</button>' +
      '  </form>' +
      '  <p class="tiny muted ai-note" data-i18n="ai.disclaimer">Pembantu AI bukan pengganti nasihat doktor gigi.</p>' +
      '</section>';
    document.body.appendChild(wrap);
    if (window.i18n) window.i18n.applyTranslations(wrap);

    wrap.querySelectorAll("[data-ai-close]").forEach(function (el) {
      el.addEventListener("click", close);
    });
    document.getElementById("aiForm").addEventListener("submit", function (ev) {
      ev.preventDefault();
      send(document.getElementById("aiInput").value);
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && state.open) close();
    });
  }

  function fab() {
    if (document.getElementById("aiFab")) return;
    var b = document.createElement("button");
    b.id = "aiFab";
    b.type = "button";
    b.className = "ai-fab";
    b.setAttribute("aria-label", t("ai.title", "DentaFlowAI"));
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">' +
      '<path d="M12 3c2 0 3 1 4.5 1S19 3 20 4s1 3 0 5-2 3-2 6a4 4 0 0 1-8 0c0-3-1-4-2-6s-1-4 0-5 1.5-1 2-1S10 3 12 3Z"/></svg>' +
      '<span class="ai-fab-label">' + esc(t("ai.fabLabel", "Tanya DentaFlowAI")) + '</span>';
    b.addEventListener("click", open);
    document.body.appendChild(b);
  }

  function chips() {
    var box = document.getElementById("aiSuggest");
    if (!box) return;
    box.innerHTML = "";
    (SUGGEST[state.mode] || SUGGEST.patient).forEach(function (key) {
      var c = document.createElement("button");
      c.type = "button";
      c.className = "chip";
      c.textContent = t(key, key);
      c.addEventListener("click", function () { send(c.textContent); });
      box.appendChild(c);
    });
  }

  function bubble(role, text, extra) {
    var log = document.getElementById("aiLog");
    var el = document.createElement("div");
    el.className = "ai-msg ai-" + role;
    el.innerHTML = '<div class="ai-bubble">' + esc(text) + "</div>";
    if (extra && extra.navigation && extra.navigation.length) {
      var nav = document.createElement("div");
      nav.className = "ai-nav";
      extra.navigation.forEach(function (n) {
        if (!/^#[\/a-zA-Z0-9_-]+$/.test(n.route || "")) return;   // allowlisted shape only
        var a = document.createElement("a");
        a.href = n.route;
        a.className = "chip";
        a.textContent = n.label;
        a.addEventListener("click", close);
        nav.appendChild(a);
      });
      if (nav.children.length) el.appendChild(nav);
    }
    log.appendChild(el);
    log.scrollTop = log.scrollHeight;
    return el;
  }

  function send(text) {
    var msg = String(text || "").trim();
    if (!msg || state.busy) return;
    build();
    state.busy = true;
    var input = document.getElementById("aiInput");
    if (input) input.value = "";
    bubble("user", msg);
    var pending = bubble("bot", t("ai.thinking", "Sedang mendapatkan maklumat..."));
    pending.classList.add("is-loading");

    var csrf = window.DentalAPI && DentalAPI.getCsrf ? DentalAPI.getCsrf() : "";
    fetch("/local/ai/chat", {
      method: "POST",
      credentials: "same-origin",
      headers: Object.assign({ "Content-Type": "application/json" }, csrf ? { "X-CSRF-Token": csrf } : {}),
      body: JSON.stringify({
        message: msg,
        locale: window.i18n ? i18n.getLocale() : "ms-MY",
        conversation_id: convId()
      })
    }).then(function (r) { return r.json().catch(function () { return {}; }); })
      .then(function (payload) {
        pending.remove();
        var d = (payload && payload.data) || {};
        if (!payload || payload.success === false) {
          bubble("bot", t("ai.unavailable", "Pembantu AI tidak tersedia buat masa ini."));
          return;
        }
        var el = bubble("bot", d.message || t("ai.unavailable", "Pembantu AI tidak tersedia buat masa ini."), d);
        var st = d.structured && d.structured.data && d.structured.data.by_status;
        if (st && Object.keys(st).length) {
          var card = document.createElement("div");
          card.className = "ai-card";
          card.textContent = Object.keys(st).map(function (k) { return k.replace(/_/g, " ") + ": " + st[k]; }).join("  ·  ");
          el.appendChild(card);
        }
        // verified availability, straight from the availability API (never model text)
        if (d.structured && d.structured.type === "slots" && d.structured.data) {
          var av = d.structured.data;
          var wrap = document.createElement("div");
          wrap.className = "ai-slots";
          (av.first || []).slice(0, 5).forEach(function (sl) {
            var b = document.createElement("button");
            b.type = "button";
            b.className = "chip ai-slot";
            b.textContent = sl.time + (sl.dentist_name ? " · " + sl.dentist_name : "");
            b.addEventListener("click", function () {
              location.href = "index.html#/booking/service";
            });
            wrap.appendChild(b);
          });
          if (wrap.children.length) {
            var cap = document.createElement("p");
            cap.className = "tiny muted ai-slot-cap";
            cap.textContent = av.total + " " + (av.total === 1 ? "slot" : "slots") + " · " + av.date;
            el.appendChild(cap);
            el.appendChild(wrap);
          }
        }
        if (d.notice) {
          var nt = document.createElement("p");
          nt.className = "tiny muted ai-slot-cap";
          nt.textContent = d.notice;
          el.appendChild(nt);
        }
      })
      .catch(function () {
        pending.remove();
        bubble("bot", t("ai.unavailable", "Pembantu AI tidak tersedia buat masa ini."));
      })
      .then(function () { state.busy = false; });
  }

  function open() {
    build();
    state.mode = detectMode();
    var panel = document.getElementById("aiPanel");
    panel.hidden = false;
    state.open = true;
    chips();
    if (!document.getElementById("aiLog").children.length) {
      bubble("bot", t("ai.welcome", "Apa yang boleh saya bantu?"));
    }
    var input = document.getElementById("aiInput");
    if (input) setTimeout(function () { input.focus(); }, 60);
  }

  function close() {
    var panel = document.getElementById("aiPanel");
    if (panel) panel.hidden = true;
    state.open = false;
  }

  function syncFab() {
    var f = document.getElementById("aiFab");
    if (!f || !window.i18n) return;
    f.setAttribute("aria-label", i18n.t("ai.title"));
    var label = f.querySelector(".ai-fab-label");
    if (label) label.textContent = i18n.t("ai.fabLabel");
    var hint = document.getElementById("aiHint");
    if (hint) hint.textContent = i18n.t("ai.hint");
  }

  function hint() {
    // shown once per browser; disappears on click, on open, or after 7 seconds
    try {
      if (localStorage.getItem("dentaflow.aiHintSeen") === "1") return;
    } catch (e) { return; }
    var h = document.createElement("div");
    h.id = "aiHint";
    h.className = "ai-hint";
    h.setAttribute("role", "status");
    h.textContent = t("ai.hint", "Perlu bantuan? Tanya saya.");
    document.body.appendChild(h);
    var dismiss = function () {
      try { localStorage.setItem("dentaflow.aiHintSeen", "1"); } catch (e) {}
      if (h.parentNode) h.parentNode.removeChild(h);
    };
    h.addEventListener("click", dismiss);
    setTimeout(dismiss, 7000);
  }

  function boot() {
    fab();
    // the fab is created before the dictionary resolves, so label it once i18n is ready
    if (window.i18n) {
      i18n.init().then(function () {
        syncFab();
        var panel = document.getElementById("aiPanel");
        if (panel) i18n.applyTranslations(panel);
        chips();
        hint();
      }).catch(function () {});
    }
    document.addEventListener("dentaflow:localechange", function () {
      var panel = document.getElementById("aiPanel");
      if (panel && window.i18n) window.i18n.applyTranslations(panel);
      chips();
      syncFab();
      // the new dictionary may still be loading when the event fires, so refresh once it settles
      setTimeout(function () {
        var p2 = document.getElementById("aiPanel");
        if (p2 && window.i18n) window.i18n.applyTranslations(p2);
        syncFab();
        chips();
      }, 450);
    });
  }

  if (document.readyState === "complete") setTimeout(boot, 0);
  else window.addEventListener("load", function () { setTimeout(boot, 0); });
  window.DentaFlowAI = { open: open, close: close, send: send };
})();
