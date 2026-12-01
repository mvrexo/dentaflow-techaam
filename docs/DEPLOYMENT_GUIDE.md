# VERCEL + GITHUB DEPLOYMENT GUIDE (prepared, not executed)

Written: 2026-12-01 10:36

## Prepared files

| File | Purpose |
|---|---|
| `api/index.py` | Vercel Python entry point; subclasses `serve.Handler` |
| `vercel.json` | rewrites `/local/*` and `/auth/*` to the function, 30s max duration |
| `requirements.txt` | `psycopg[binary]==3.2.3` (only dependency) |
| `.gitignore` / `.vercelignore` | exclude databases, secrets, logs, backups, screenshots |
| `docs/migrations/postgres.sql` | schema with EXCLUDE constraints |

## Steps (owner, in order)

1. Confirm the private repository destination (`dentaflow-techaam`). Nothing has been pushed.
2. Authenticate GitHub locally (`gh auth login`), then `git remote add origin …` and `git push -u origin main`.
3. Sign in to Vercel → **Add New Project** → import the repository.
4. Framework preset: **Other**. Root directory: repository root (static files served as-is).
5. Provision PostgreSQL (Vercel Postgres, Neon, Supabase or any managed instance).
6. Apply `docs/migrations/postgres.sql` (needs `CREATE EXTENSION btree_gist`).
7. Set the environment variables from `docs/ENVIRONMENT_CONFIGURATION.md` for Preview and Production.
   Preview must use its own database and its own staff key.
8. Create the first administrator: run the CLI once against the deployment environment
   (`python serve.py --create-admin` or `--add-user --role admin`) with access to the staff database.
9. Deploy a **preview**; verify login, booking, availability and isolation.
10. Promote to production only after approval.

## Warnings

- Connecting GitHub to Vercel enables automatic deployments on every push. Do not connect until the
  preview database and secrets exist.
- Vercel Functions are not long-running servers: sessions must stay in `DENTAFLOW_SESSION_STORE=db`, and
  the gateway must not hold state in memory or on disk.
- The n8n instance must be reachable over HTTPS from Vercel; a localhost n8n will not work.
- Not tested on Vercel from this machine: no Vercel CLI, no account, no PostgreSQL server available.
