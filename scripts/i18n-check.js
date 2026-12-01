#!/usr/bin/env node
/* Translation validator: key parity, placeholder parity, empty values,
   and every data-i18n key used in the HTML must exist in both locales. */
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const locales = { "ms-MY": "locales/ms-MY.json", en: "locales/en.json" };

const load = (f) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const flat = (obj, prefix = "", out = {}) => {
  Object.entries(obj).forEach(([k, v]) => {
    const key = prefix ? prefix + "." + k : k;
    if (v && typeof v === "object") flat(v, key, out);
    else out[key] = String(v);
  });
  return out;
};

const dicts = Object.fromEntries(Object.entries(locales).map(([k, f]) => [k, flat(load(f))]));
const msKeys = Object.keys(dicts["ms-MY"]).sort();
const enKeys = Object.keys(dicts.en).sort();
let errors = 0;
const fail = (m) => { console.log("FAIL:", m); errors++; };

if (JSON.stringify(msKeys) !== JSON.stringify(enKeys)) {
  fail("key sets differ: missing in en -> " + msKeys.filter(k => !(k in dicts.en)).join(", "));
  fail("extra in en -> " + enKeys.filter(k => !(k in dicts["ms-MY"])).join(", "));
}
msKeys.forEach(k => {
  if (!dicts["ms-MY"][k].trim()) fail("empty ms-MY value: " + k);
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join(",");
  if (dicts.en[k] !== undefined && ph(dicts["ms-MY"][k]) !== ph(dicts.en[k])) {
    fail("placeholder mismatch: " + k + " (" + ph(dicts["ms-MY"][k]) + " vs " + ph(dicts.en[k]) + ")");
  }
});

const html = ["index.html", "staff.html", "appointments.html"]
  .map(f => ({ f, s: fs.readFileSync(path.join(root, f), "utf8") }));
const used = new Set();
html.forEach(({ s }) => (s.match(/data-i18n(?:-[a-z-]+)?="([^"]+)"/g) || [])
  .forEach(m => used.add(m.split("=")[1].replace(/"/g, ""))));
[...used].forEach(k => { if (!(k in dicts["ms-MY"])) fail("missing key used in markup: " + k); });

console.log("keys: ms-MY=" + msKeys.length + " en=" + enKeys.length + " | markup keys=" + used.size);
console.log(errors === 0 ? "RESULT: PASS" : "RESULT: " + errors + " error(s)");
process.exit(errors === 0 ? 0 : 1);
