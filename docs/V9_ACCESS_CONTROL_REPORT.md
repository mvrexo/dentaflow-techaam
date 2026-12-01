# V9 — Access Control Report

## 1. How staff access works now

```
browser ──POST /local/session──▶ serve.py (127.0.0.1 only)
                                    │  checks Host allowlist, client is loopback
                                    ▼
                              session token (HttpOnly, SameSite=Strict cookie)
                                    │
browser ──GET /local/staff/*──▶ serve.py ──X-TECHAAM-KEY (from disk)──▶ n8n
```

- The key is read from `.local-secrets.json` (or `TECHAAM_STAFF_KEY`) at request time and stays on the
  machine. `document.cookie` cannot see the session cookie; `DentalAPI.getStaffKey()` returns empty.
- No key is typed in the UI. Opening `/staff.html` with a valid session lands directly on the dashboard.
- Logout calls `DELETE /local/session`, which drops the token server-side and expires the cookie.

## 2. What still protects the backend

| Control | Verified |
|---|---|
| Catalogue without key → 401 | yes (curl) |
| Patient list without key → 401 | yes (curl) |
| Profile without key → 401 | yes (curl) |
| Write without key → 401 | yes (curl) |
| Gateway refuses non-loopback clients | code: `client_address` check |
| Gateway refuses foreign Host headers | code: allowlist `localhost:8789`, `127.0.0.1:8789` |
| Dotfiles / `.local-secrets.json` not served | code: path guard + 404 |
| Session cookie flags | `HttpOnly`, `SameSite=Strict`, `Path=/` |

## 3. LOCAL_TEST_MODE

The mode is not a JS flag: it is the presence of a server session plus the gateway itself. It is
visible in the UI ("LOCAL TEST MODE · data ujian tanpa nama sebenar") and returned by
`GET /local/session` as `{"mode":"LOCAL_TEST"}`.

Because the server binds `127.0.0.1`, the mode cannot be reached from another machine. Because the
session is issued only over loopback, a remote page cannot obtain it.

## 4. Doctor access

There is no doctor application in this project. No doctor login, no dentist impersonation and no
"pick any dentist" dashboard was created. A dentist-scoped session would need the dentist identity in
the session and a `dentist_id` filter enforced server-side — recorded as future work.

## 5. Limitations

1. **Shared key, not individual accounts.** Every staff member who can reach the gateway is the same
   principal. No audit trail of who did what.
2. **No CSRF token.** Protection relies on `SameSite=Strict` + loopback + JSON content type.
3. The session lives in memory: restarting `serve.py` logs everyone out (acceptable locally).
4. Production would need per-user auth (e.g. staff accounts + hashed passwords + role claims), HTTPS,
   and the key moved to a secret manager.
