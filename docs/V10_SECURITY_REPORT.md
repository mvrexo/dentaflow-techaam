# SECURITY REPORT — STAFF AUTHENTICATION (T-10)

Run: 2026-12-01 09:52

## What was implemented

`serve.py` was replaced by a gateway with two explicit modes (`DENTAFLOW_MODE`):

| | DEVELOPMENT / TEST (default) | PRODUCTION |
|---|---|---|
| Keyless loopback session | allowed | **refused (403 KEYLESS_DISABLED)** |
| Username + password | also available | required |
| Staff API key | server-side only | server-side only |

- **Account store:** `staff.db` (SQLite) — username, staff_id, per-user salt, scrypt hash, role, active.
- **Password hashing:** `hashlib.scrypt` (N=2^14, r=8, p=1, dklen=32) with a 16-byte random salt.
  No plaintext, no fast hashes.
- **Sessions:** server-side dict, HttpOnly `SameSite=Strict` cookie, `Secure` when
  `DENTAFLOW_SECURE_COOKIES=1`, TTL 12h, rotated on login, older sessions of the same user revoked,
  invalidated on logout.
- **CSRF:** every POST/DELETE from a session must carry `X-CSRF-Token` matching the session.
- **Authorisation:** role `admin` vs `staff`; `staff` is denied writes to catalogue (dentists, chairs,
  services), settings and blocks — enforced server-side, not by hiding buttons.
- **Rate limiting:** 5 failed logins per username per 5 minutes → 429.
- **Audit log:** `audit.log` JSONL — timestamp, actor, role, action, detail, outcome. Login, logout,
  keyless refusal, CSRF rejection, authorisation denial and every proxied write. No bodies, no patient data.
- **Static protection:** `staff.db`, `audit.log`, `.local-secrets.json`, `serve.log` are never served;
  dotfiles blocked; path traversal blocked.
- **Provisioning:** `python serve.py --create-admin | --add-user --role | --set-password |
  --disable-user | --enable-user | --list-users`.

## Test results (actual)

| # | Test | Expected | Actual | Result |
|---|---|---|---|---|
| 1 | Proxied staff call without session | 401 | 401 | PASS |
| 2 | Keyless session (DEVELOPMENT) | 200 + cookie + csrf | 200, both set | PASS |
| 3 | Write without CSRF token | 403 | 403 | PASS |
| 4 | Same write with CSRF token | 200 | 200 | PASS |
| 5 | Wrong password | 401 | 401 | PASS |
| 6 | Valid login | 200 + rotated cookie | 200, cookie differs from keyless | PASS |
| 7 | Login twice (single-session policy) | old session dead | old cookie → 401 | PASS |
| 8 | Role `staff` reading appointments | 200 | 200 | PASS |
| 9 | Role `staff` writing settings | 403 | 403 FORBIDDEN | PASS |
| 10 | Disabled account login | 401 | 401 | PASS |
| 11 | Re-enabled account login | 200 | 200 | PASS |
| 12 | Logout then reuse cookie | 401 | 401 | PASS |
| 13 | PRODUCTION keyless login | 403 | 403 KEYLESS_DISABLED | PASS |
| 14 | PRODUCTION: login → read → write with CSRF | 200/200/200 | 200/200/200 | PASS |
| 15 | PRODUCTION: write without CSRF | 403 | 403 | PASS |
| 16 | `/staff.db`, `/audit.log`, `/.local-secrets.json` | 404 | 404 | PASS |
| 17 | Browser: production login form, valid + invalid credentials | form shown / dashboard / clear error | all three | PASS |
| 18 | Browser: local mode still keyless (8789) | local button only | form hidden, button shown | PASS |

## Known limitations (stated, not hidden)

1. HTTPS and `Secure` cookies are **not** active locally; they require the reverse proxy in production.
2. `DELETE /local/session` (logout) is not CSRF-protected — it only destroys a session, never creates one.
3. Password policy is length-only (≥12). No complexity rules, no breach-list check.
4. No account lockout beyond the 5-in-5-minutes window; no MFA.
5. The audit log is append-only by convention, not tamper-evident (single file, no signing).
6. Staff accounts are local to this gateway; there is no SSO/identity provider.
7. Patient appointment tokens were re-checked by design and are unchanged; no password reset by email exists.
