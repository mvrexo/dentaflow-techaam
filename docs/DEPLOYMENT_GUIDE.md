# DentaFlow — panduan deployment sebenar (kemas kini 2026-12-02 15:51)

## Keadaan yang disahkan

| Perkara | Nilai |
|---|---|
| Laman hidup | https://dentaflow.bdctraining.cloud/ |
| Pelayan hadapan | **nginx** (header `Server: nginx`, HSTS, X-Frame-Options: SAMEORIGIN) |
| Aplikasi | gateway Python (`serve.py`) di belakang nginx — `/local/ai/status` dan `/local/session` menjawab 200 |
| Statik | dihidangkan dari akar projek (`/js/ai.js`, `/js/app.js`, `/css/*` boleh dibaca) |
| Fail sensitif | `.py`, `.db`, dokumen tidak dihidangkan (404) — konfigurasi statik betul |
| Versi hidup | AI `provider: "rules"`, tiada `conversation_id`, tiada `IDENTIFICATION_IN_USE` → lebih lama daripada commit `f0a1e94` |
| Versi setempat | `f0a1e94` (AI DeepSeek + routing semantik + audit privasi + pembaikan IC) |
| Pangkalan data | tidak dapat ditentukan dari luar; andaikan SQLite di sebelah `serve.py` |

Dokumen ini **tidak** menganggap Vercel. Tiada konfigurasi Vercel digunakan untuk laman ini.

## Bungkusan sedia untuk dimuat naik

`dist/DentaFlow_runtime_<cap>.zip` — 31 fail teras (HTML, CSS, JS, locale, `serve.py`, `db.py`,
`api/index.py`, `tools/*`, migrasi PostgreSQL). Saiz ~0.12 MB; sha256 dicetak semasa pembinaan.

## Prosedur kemas kini (perlu akses pelayan)

1. **Backup di pelayan, sebelum apa-apa**
   `cd /path/to/dentaflow && tar czf ~/dentaflow-app-$(date +%F-%H%M).tar.gz .`
   dan `cp dentalflow.db ~/dentalflow-db-$(date +%F-%H%M).db` jika SQLite.
2. **Muat naik dan buka** bungkusan ke direktori aplikasi, kekalkan `.env` sedia ada:
   `unzip -o DentaFlow_runtime_<cap>.zip -d /path/to/dentaflow` — jangan salin `dentalflow.db` dari mesin pembangun.
3. **Migrasi automatik** semasa permulaan (`db.init()`): lajur `owner_key` ditambah jika tiada, jadual
   `notifications` dicipta `IF NOT EXISTS`. Rekod sedia ada kekal; tiada pemadaman.
4. **Mula semula perkhidmatan** mengikut pengurus yang digunakan (sahkan dahulu):
   systemd `sudo systemctl restart dentaflow` · pm2 `pm2 restart dentaflow` ·
   docker `docker compose up -d --build` · proses manual: bunuh PID lama, mula semula dengan env sama.
5. **Sahkan**
   `curl -s https://dentaflow.bdctraining.cloud/local/ai/status | grep provider` → mesti `deepseek`
   `curl -s https://dentaflow.bdctraining.cloud/js/ai.js | grep -c conversation_id` → mesti > 0
6. **Rollback**: hentikan perkhidmatan, pulihkan tar dan DB, mula semula, sahkan `/local/ai/status`
   kembali kepada `provider: "rules"` (versi lama).

## Kesan

- Downtime: 10–30 saat (masa mula semula).
- Pangkalan data: tiada perubahan merosakkan; hanya tambah lajur/jadual.
- `.env` mesti dikekalkan (kata laluan staf, kunci n8n, `DENTAFLOW_LLM_URL`, `WHATSAPP_DRY_RUN`).
- DeepSeek: pelayan perlu capaian keluar ke `n8n.demoappchat.com` (workflow `DENTAL_AI_01_LLM`).

## Aliran kerja akan datang

Hermes (setempat) → ujian tempatan → commit → kelulusan pemilik → push GitHub →
muat naik/tarik ke pelayan → mula semula → sahkan laman hidup.

Deployment automatik (GitHub Actions / webhook) **tidak** diaktifkan tanpa kelulusan bertulis.

## Maklumat yang masih diperlukan daripada pemilik

- Nama hos SSH, pengguna dan kunci (atau akses panel setara).
- Laluan direktori aplikasi di pelayan.
- Pengurus perkhidmatan (systemd / pm2 / docker compose / lain).
- Lokasi pangkalan data produksi dan jenisnya (SQLite atau PostgreSQL).

## Skrip pengendalian (baharu)

`deploy/update.sh <app-dir> <bundle.zip>` — backup, buka zip, mula semula, sahkan penanda versi, dan rollback automatik jika gagal.
`deploy/rollback.sh <app-dir> <backup-dir>` — pulihkan pokok aplikasi + DB dan mula semula.
Kedua-duanya mengesan systemd / pm2 / docker compose; mod manual dicetak jika tiada pengurus.
