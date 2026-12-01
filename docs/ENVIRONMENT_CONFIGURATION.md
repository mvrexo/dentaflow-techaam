# ENVIRONMENT CONFIGURATION (actual variable names)

Written from `serve.py` / `db.py` — no invented keys.

| Variable | Used by | Local DEV | Vercel Preview | Vercel Production |
|---|---|---|---|---|
| `DENTAFLOW_MODE` | gateway | `DEVELOPMENT` | `TEST` | `PRODUCTION` |
| `DENTAFLOW_PORT` | local server only | `8789` | — (ignored) | — |
| `DENTAFLOW_UPSTREAM` | n8n webhook base | default n8n URL | preview n8n URL | production n8n URL |
| `TECHAAM_STAFF_KEY` | key injected server-side | in `.local-secrets.json` | preview key | production key |
| `DENTAFLOW_DATABASE_URL` | `db.py` | `sqlite:///…/dentalflow.db` | PostgreSQL preview | PostgreSQL production |
| `DENTAFLOW_STAFF_DB` | staff accounts | `staff.db` | (move to PG) | (move to PG) |
| `DENTAFLOW_WRITE_BACKEND` | gateway | `db` | `db` | `db` |
| `DENTAFLOW_SESSION_STORE` | sessions | `memory` | **`db`** | **`db`** |
| `DENTAFLOW_SESSION_TTL` | sessions | `43200` | `43200` | `43200` |
| `DENTAFLOW_SECURE_COOKIES` | cookies | `0` | `1` | `1` |
| `DENTAFLOW_TRUST_PROXY` | edge detection | `0` | **`1`** | **`1`** |
| `DENTAFLOW_ADMIN_PASSWORD` | CLI provisioning only | optional | — | — |

Never exposed to the browser: `TECHAAM_STAFF_KEY`, `DENTAFLOW_DATABASE_URL`, `DENTAFLOW_STAFF_DB`.

## Verified behaviour of the switches

- `DENTAFLOW_SESSION_STORE=db` — a session created on 8789 was accepted by a second process on 8793
  against the same store (200 on `/local/staff/appointments`). This is the serverless requirement.
- `DENTAFLOW_TRUST_PROXY=1` — skips the loopback/Host check because the platform terminates the edge.
  It must never be set on a locally exposed server.
- `DENTAFLOW_MODE=PRODUCTION` with no active staff account exits `FATAL` (exit 3) and binds nothing.
