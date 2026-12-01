# DentaFlow by TECHaAM

**Tempahan Mudah, Senyuman Indah.**
Platform pengurusan pergigian digital yang memudahkan urusan pesakit dan klinik secara pintar, cekap dan sistematik.

## Status

V1.0 Release Candidate **dalam pembangunan**. Deployment awam: **ON HOLD**.
Semua data dalam repo ini adalah rekaan/ujian. Tiada rekod pesakit sebenar disertakan.

## Struktur

| Path | Peranan |
|---|---|
| `index.html`, `appointments.html` | aplikasi pesakit (aliran tempahan 7 skrin, carian temujanji) |
| `staff.html` | aplikasi staf (dashboard, temujanji, kalendar, pesakit, doktor, kerusi, perkhidmatan, tetapan, analitik) |
| `js/`, `css/` | klien vanilla JS + reka bentuk premium 3D glassmorphism |
| `serve.py` | gateway: statik + auth + CSRF + sesi + laluan tulis transaksional |
| `db.py` | stor transaksional (SQLite tempatan, PostgreSQL sedia) |
| `api/index.py` | titik masuk Vercel (subclass `serve.Handler`) |
| `docs/migrations/postgres.sql` | skema PostgreSQL dengan kekangan `EXCLUDE` selang masa |
| `docs/` | checkpoint, laporan ujian, keselamatan, konkurensi, panduan deploy |

## Menjalankan secara tempatan

```bash
cd techaam-dental
python serve.py                      # http://localhost:8789  (mod DEVELOPMENT, tanpa kunci, loopback)
python serve.py --create-admin       # akaun staf pertama (PRODUCTION)
python db.py                         # ringkasan stor transaksional
```

Mod PRODUCTION (log masuk staf, tanpa kunci ditutup):

```bash
export DENTAFLOW_MODE=PRODUCTION DENTAFLOW_PORT=8790
export DENTAFLOW_DATABASE_URL=sqlite:///.../dentalflow_prod.db
export DENTAFLOW_STAFF_DB=.../staff_prod.db
python serve.py
```

## Keselamatan

- Kata laluan staf: scrypt (N=2^14) + salt per pengguna; tiada kata laluan lalai.
- Sesi: HttpOnly + SameSite=Strict, berputar semasa log masuk, tamat tempoh, boleh disimpan dalam DB.
- CSRF wajib pada setiap tulisan; peranan `admin` vs `staff` dikuatkuasakan di pelayan.
- Kunci API n8n kekal di pelayan; pelayar tidak pernah memegangnya.
- `staff.db`, `audit.log`, `.local-secrets.json` tidak pernah dihidangkan.

## Dokumentasi penting

`docs/MASTER_PROGRESS.md` · `docs/IMPLEMENTATION_TASKS.md` · `docs/KNOWN_ISSUES.md` ·
`docs/V11_TRANSACTIONAL_STORE.md` · `docs/V10_SECURITY_REPORT.md` · `docs/V10_CONCURRENCY_TEST_REPORT.md` ·
`docs/ENVIRONMENT_CONFIGURATION.md` · `docs/DEPLOYMENT_GUIDE.md`

## Lesen

Hak milik TECHaAM. Repositori peribadi.
