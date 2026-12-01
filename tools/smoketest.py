"""DentaFlow smoke test — every staff surface, both environments, PASS/FAIL.

Usage:
    python tools/smoketest.py                 # development on 8789 (keyless)
    python tools/smoketest.py --prod          # production-sim on 8790 (login required)

Exit code 0 = all checks passed, 1 = at least one failure.
No credentials are printed; the production password is read from the environment
(DENTAFLOW_PROD_USER / DENTAFLOW_PROD_PASS) or from tools/.prod-login.json.
"""
import json
import os
import sys
import urllib.error
import urllib.request

BASE = "http://localhost:8790" if "--prod" in sys.argv else "http://localhost:8789"
results = []


def call(path, body=None, cookie=None, method=None):
    headers = {"Content-Type": "application/json"}
    if cookie:
        headers["Cookie"] = "df_session=" + cookie
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, headers=headers,
                                 method=method or ("POST" if data else "GET"))
    try:
        with urllib.request.urlopen(req, timeout=45) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw[:1] in b"{[" else {}), r.headers.get("Set-Cookie", "")
    except urllib.error.HTTPError as e:
        try:
            return e.code, json.loads(e.read()), ""
        except Exception:
            return e.code, {}, ""
    except Exception as e:                                    # noqa: BLE001
        return 0, {"error": str(e)}, ""


def cookie_of(set_cookie):
    for part in set_cookie.split(";"):
        if part.strip().startswith("df_session="):
            return part.strip().split("=", 1)[1]
    return ""


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS  " if ok else "FAIL  ") + name + (("  — " + str(detail)) if detail else ""))


def main():
    print("target:", BASE)

    st, body, sc = call("/local/session", {})
    cookie = cookie_of(sc)
    if "--prod" in sys.argv:
        # keyless access must be refused in production; login supplies the cookie instead
        check("prod refuses keyless session", st in (401, 403), st)
    else:
        check("session created", st == 200 and bool(cookie), st)

    if "--prod" in sys.argv:
        user = os.environ.get("DENTAFLOW_PROD_USER", "admin.prod")
        pwd = os.environ.get("DENTAFLOW_PROD_PASS")
        if not pwd:
            f = os.path.join(os.path.dirname(__file__), ".prod-login.json")
            pwd = json.load(open(f, encoding="utf-8")).get("password") if os.path.exists(f) else None
        if pwd:
            st, body, sc2 = call("/auth/login", {"username": user, "password": pwd})
            cookie = cookie_of(sc2) or cookie
            check("staff login", st == 200, st)
        else:
            check("staff login", False, "no password supplied (set DENTAFLOW_PROD_PASS)")

    for path, label in (("/local/staff/dashboard", "dashboard"),
                        ("/local/staff/appointments", "appointments"),
                        ("/local/staff/patients", "patients"),
                        ("/local/staff/analytics", "analytics"),
                        ("/local/staff/blocks", "blocks"),
                        ("/local/staff/catalogue?resource=services", "services"),
                        ("/local/staff/catalogue?resource=dentists", "dentists"),
                        ("/local/staff/catalogue?resource=chairs", "chairs")):
        st, body, _ = call(path, cookie=cookie)
        ok = st == 200 and body.get("success") is not False
        check(label, ok, st if not ok else "")

    st, body, _ = call("/local/staff/dashboard", cookie=cookie)
    d = body.get("data") or {}
    check("dashboard shape", all(k in d for k in ("counts", "appointments", "booked_minutes",
                                                  "chairs_active", "utilisation_percent")),
          sorted(d.keys())[:6])
    check("dashboard counts are numbers", isinstance((d.get("counts") or {}).get("total"), int),
          (d.get("counts") or {}).get("total"))

    st, body, _ = call("/local/availability?date=2026-12-02&dentist_id=DEN-HAKIM&service_code=SCALING",
                       cookie=cookie)
    slots = ((body.get("data") or {}).get("slots") or [])
    check("availability", st == 200 and len(slots) > 0, "%d slots" % len(slots))

    st, body, sc = call("/local/my-appointments")
    check("my-appointments (device scoped)", st == 200 and isinstance((body.get("data") or {}).get("appointments"), list),
          "%d rows" % len((body.get("data") or {}).get("appointments") or []))
    check("my-appointments issues a device cookie", "df_owner=" in (sc or ""), "cookie" if sc else "none")

    st, body, _ = call("/local/ai/status")
    check("ai status", st == 200 and (body.get("data") or {}).get("available") is True, st)

    for msg, expect_staff in (("Bilakah klinik dibuka?", False),
                              ("Apakah perkhidmatan yang tersedia?", False),
                              ("Berapa janji temu hari ini?", True)):
        st, body, _ = call("/local/ai/chat", {"message": msg, "locale": "ms-MY"}, cookie=cookie)
        txt = (body.get("data") or {}).get("message") or ""
        check("ai: " + msg, st == 200 and bool(txt), txt[:44])

    st, body, _ = call("/local/ai/chat", {"message": "What is scaling?", "locale": "en",
                                          "conversation_id": "smoke-gen"})
    d0 = body.get("data") or {}
    check("ai free-form answer", st == 200 and bool(d0.get("message")) and d0.get("provider") in ("deepseek", "rules-fallback"),
          d0.get("provider"))

    st, body, _ = call("/local/ai/chat", {"message": "IC saya 900101-10-5555", "locale": "ms-MY"})
    check("ai privacy filter", "900101-10-5555" not in json.dumps(body))

    if "--prod" in sys.argv:
        st, body, _ = call("/local/staff/patients")            # no cookie on purpose
        check("prod blocks anonymous staff read", st in (401, 403), st)

    failed = [r for r in results if not r[1]]
    print("\n%d checks, %d failed" % (len(results), len(failed)))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
