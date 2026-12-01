/* Language switch UI — builds the selector inside every [data-lang-switch] container. */
(function () {
  "use strict";
  var LABELS = [
    { code: "ms-MY", label: "Bahasa Melayu" },
    { code: "en", label: "English" }
  ];

  function paint() {
    var current = window.i18n.getLocale();
    document.querySelectorAll("[data-lang-switch]").forEach(function (box) {
      if (!box.children.length) {
        LABELS.forEach(function (item) {
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "chip";
          btn.dataset.locale = item.code;
          btn.textContent = item.label;
          btn.setAttribute("aria-pressed", "false");
          btn.addEventListener("click", function () {
            window.i18n.setLocale(item.code).then(function () {
              var msg = document.getElementById("langSaved");
              if (msg) {
                msg.textContent = window.i18n.t("settings.languageSaved");
                msg.className = "tiny field-msg";
                msg.style.color = "var(--success)";
              }
            });
          });
          box.appendChild(btn);
        });
      }
      Array.prototype.forEach.call(box.querySelectorAll("button[data-locale]"), function (b) {
        var on = b.dataset.locale === current;
        b.classList.toggle("is-active", on);
        b.setAttribute("aria-pressed", on ? "true" : "false");
      });
    });
  }

  function boot() {
    window.i18n.init().then(paint).catch(paint);
    document.addEventListener("dentaflow:localechange", paint);
  }

  if (document.readyState === "complete") setTimeout(boot, 0);
  else window.addEventListener("load", function () { setTimeout(boot, 0); });
})();
