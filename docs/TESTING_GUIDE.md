# PANDUAN UJIAN TEMPATAN — DentaFlow

Semua ciri boleh diuji **tanpa deploy**. Dokumen ini senarai langkah sebenar yang telah disahkan.

## 1. Mulakan pelayan

```bash
cd C:\Users\SAYA\OneDrive\Desktop\techaam-dental

# DEVELOPMENT — tanpa kunci, loopback sahaja
DENTAFLOW_MODE=DEVELOPMENT DENTAFLOW_SESSION_STORE=db python serve.py
#   http://localhost:8789/staff.html   (klik "Masuk sebagai staf")
#   http://localhost:8789/index.html   (aplikasi pesakit)

# PRODUCTION SIMULATION — log masuk staf, kunci mati
DENTAFLOW_MODE=PRODUCTION DENTAFLOW_PORT=8790 ^
DENTAFLOW_DATABASE_URL=sqlite:///C:/Users/SAYA/OneDrive/Desktop/techaam-dental/dentalflow_prod.db ^
DENTAFLOW_STAFF_DB=C:/Users/SAYA/OneDrive/Desktop/techaam-dental/staff_prod.db python serve.py
#   http://localhost:8790/staff.html
```

## 2. Akaun staf

| Pelayan | Nama pengguna | Kata laluan | Peranan |
|---|---|---|---|
| 8790 | `admin.prod` | `Df-Prod-2026-Test!` | admin |
| 8789 | `admin.mariah` | `Df-Adm-2026-Test!` | admin |
| 8789 | `staff.anis` | `Df-Stf-2026-Test!` | staff |

Akaun baharu: `python serve.py --add-user --user nama --role admin --password '...'` (min 12 aksara).

## 3. Data ujian

```bash
python tools/testdata.py seed     # 3 pesakit + 4 temujanji + 1 blok cuti, semuanya TEST
python tools/testdata.py status   # apa yang dicipta
python tools/testdata.py reset    # padam hanya rekod yang dicipta alat ini (.testdata.json)
```
`reset` tidak pernah menyentuh rekod sebenar — ia memadam ID yang tercatat dalam manifest sahaja.

## 4. Senarai ujian mengikut modul

| # | Modul | Cara uji | Jangkaan |
|---|---|---|---|
| 1 | Log masuk | 8790 → `admin.prod` | Papan pemuka; kata laluan salah → ralat jelas |
| 2 | Peranan | 8790 → `staff.anis` → Tetapan → Simpan | 403 "untuk pentadbir sahaja" |
| 3 | Papan pemuka | 8789 → Utama | KPI + senarai hari ini dari stor |
| 4 | Tempahan staf | Utama → + Tempahan Baharu → pesakit → rawatan → slot → sahkan | Rujukan `DF-…` baru, muncul dalam senarai |
| 5 | Kitaran hayat | Temujanji → butiran → Daftar masuk → Mula → Selesai | Status berubah, bukan lompat terus |
| 6 | Jadual semula | Butiran → Jadual Semula → hari lain → slot → sahkan | Asal CANCELLED, rujukan baru CONFIRMED |
| 7 | Kalendar | Kalendar | Temujanji stor dipaparkan ikut hari |
| 8 | Direktori pesakit | Pesakit | Nama, IC bertopeng, "N temu" (bukan undefined) |
| 9 | Profil pesakit | Klik pesakit | Butiran + senarai temujanji ikut status |
| 10 | Doktor & waktu kerja | Doktor → Sunting → Waktu bekerja | 7 kad hari, simpan → slot berubah |
| 11 | Cuti doktor | Doktor → Cuti | Tarikh cuti → slot tarikh itu hilang |
| 12 | Kerusi & downtime | Kerusi → Penyelenggaraan | 1 kerusi disekat → kerusi lain dipakai |
| 13 | Perkhidmatan | Perkhidmatan → Sunting | Tempoh/buffer disimpan |
| 14 | Tetapan klinik | Tetapan → ubah waktu buka → Simpan | Slot bergeser (8789: baca sahaja, tulis ditolak) |
| 15 | Bahasa | Tetapan → Bahasa aplikasi | Tukar serta-merta, kekal selepas muat semula |
| 16 | Analitik | Analitik → chip kelas | Jumlah = TEST + OPERASI + TIDAK DIKETAHUI |
| 17 | Klasifikasi | (API) `POST /local/action {action:"CLASSIFY"}` | `record_class` berubah |
| 18 | Pesakit (tanpa akaun) | `index.html` → Mula Tempah → 7 skrin | Tempahan berjaya + rujukan |
| 19 | Carian temujanji | `appointments.html?ref=…&token=…` | Butiran + status |
| 20 | Konkurensi | 5 permintaan selari (lihat `docs/V10_CONCURRENCY_TEST_REPORT.md`) | 1 menang, lain 409 |

## 5. Had yang masih ada (jujur)

1. **Ketersediaan** (`/local/availability`) dikira n8n, kemudian ditapis oleh stor. Temujanji lama dalam
   n8n masih menyekat slot walaupun tidak kelihatan dalam direktori stor.
2. **Rekod lama** (52 temujanji + pesakit n8n) tidak dimigrasi ke stor — sengaja, perlu kebenaran.
3. **Tetapan klinik** masih dalam n8n (dikongsi); dalam mod DEVELOPMENT penulisan ditolak.
4. **Analitik** kini dari stor, tetapi dua rekod ujian lama mempunyai `service_name` kosong → baris
   `''` dalam by_service.
5. **PostgreSQL** belum tersedia pada mesin ini; enjin tempatan ialah SQLite transaksional.

## 6. Semak automatik

```bash
node scripts/i18n-check.js      # pariti terjemahan
python db.py                    # kiraan stor
python tools/testdata.py status # data ujian
```


---

## Satu pautan untuk semua (kemas kini 2026-12-01 14:19)

**http://localhost:8789/**

Pautan itu membuka skrin akses jenama DentaFlow dengan dua pilihan:

| Tekan | Masuk ke | Apa boleh diuji |
|---|---|---|
| Masuk sebagai staf | `staff.html#/dashboard` (auto dalam mod DEVELOPMENT) | KPI hari ini, temujanji, kalendar, pesakit, doktor & waktu, cuti, kerusi, perkhidmatan, analitik, tetapan klinik, DentaFlowAI |
| Masuk sebagai pesakit | `index.html#/home` | Tempahan 5 langkah, nota WhatsApp (demo), Temujanji Saya, Tetapan (bahasa + log keluar) |

Aliran silang:

1. Pesakit → Tetapan → **Log keluar** → kembali ke skrin akses → boleh masuk sebagai staf.
2. Staf → Lagi → **Log keluar** → kembali ke skrin log masuk staf.
3. Prod-sim (perlu kata laluan): http://localhost:8790/ — bukan sebahagian daripada pautan tunggal ini.

Ujian automatik: `python tools/smoketest.py` (dev) dan `python tools/smoketest.py --prod` (produksi).
