# DentaFlow AI — status sebenar

Dikemas kini: 2026-12-01 11:35

## Apa yang berfungsi

| Bahagian | Keadaan |
|---|---|
| Butang terapung AI pada aplikasi pesakit dan staf | Berfungsi |
| Panel sembang (bilingual, 460px shell, safe-area) | Berfungsi |
| `POST /local/ai/chat`, `GET /local/ai/status` | Berfungsi |
| Waktu klinik (dari tetapan n8n) | Data sebenar |
| Senarai perkhidmatan & doktor (dari katalog) | Data sebenar |
| Ringkasan operasi hari ini | Data sebenar dari stor transaksional, **hanya dengan sesi staf** |
| Analitik 30 hari (jumlah, pembatalan, perkhidmatan teratas) | Data sebenar, sesi staf sahaja |
| Panduan navigasi (#/booking/service, #/appointments) | Senarai putih laluan sahaja |
| Penapis privasi (IC/telefon diganti sebelum diproses) | Berfungsi |
| Terjemahan ms-MY / en (kunci `ai.*`) | Berfungsi, 172 kunci setiap bahasa |

## Apa yang BELUM

**Tiada panggilan model bahasa (LLM).** Jawapan dihasilkan oleh penghala niat deterministik di
`serve.py` (`ai_chat`), yang membaca data sebenar. Ini bukan chatbot palsu — setiap fakta datang dari
API — tetapi ia juga bukan model generatif.

n8n mempunyai kelayakan **DeepSeek API** (`DeepSeek account 15`, jenis `deepSeekApi`), jadi laluan untuk
LLM sebenar tersedia. Langkah seterusnya: workflow `DENTAL_AI_01_LLM` yang menerima mesej + konteks
ringkas (tanpa data pesakit) dan memulangkan ayat; gateway akan memanggilnya hanya untuk niat yang tidak
padan dengan tool. Tiada kredit dibeli dan tiada kunci disentuh.

## Keselamatan yang dikuatkuasakan pelayan

- Sesi staf diambil dari cookie pelayan, **bukan** dari badan permintaan (klien tidak boleh mengaku peranan).
- `today_summary` dan `analytics` memulangkan `denied` tanpa sesi staf.
- Tool adalah senarai putih tetap; model (apabila ada) tidak boleh memilih sendiri kebenaran.
- IC/telefon ditapis sebelum sebarang pemprosesan; respons tidak memantulkan nombor tersebut.
- Tiada SQL, tiada HTTP bebas, tiada pelaksanaan workflow oleh pengguna.
- Navigasi hanya menerima laluan berbentuk `#/...`.

## Had penggunaan

- Mesej maksimum 600 aksara, konteks perbualan dihadkan dalam klien (tiada transkrip disimpan).
- Tiada transkrip di `.log`, `localStorage` atau pangkalan data.
- Jika gateway tidak menjawab → mesej ralat setempat + aplikasi tempahan tetap berfungsi.

## Cara mematikan

1. Sementara (tanpa deploy semula): dalam `serve.py`, tukar `ai_status` supaya memulangkan
   `available: false`, atau sekat laluan `/local/ai/*` dalam `route()`.
2. Kekal: padam `js/ai.js` daripada `staff.html` dan `index.html` (satu baris skrip setiap satu).
3. Butang AI juga hilang jika `js/ai.js` tidak dimuatkan — tiada kesan pada tempahan.

## Keputusan ujian sebenar

| Ujian | Hasil |
|---|---|
| `/local/ai/status` | 200, tools disenaraikan |
| Niat waktu klinik (ms) | "Waktu operasi klinik: 09:00 hingga 17:00…" |
| Niat perkhidmatan (ms) | Senarai perkhidmatan aktif dari katalog |
| Niat ringkasan tanpa sesi | `denied` — "hanya untuk staf yang log masuk" |
| Ringkasan dengan sesi staf (en) | "Today (2026-12-01): 0 appointments…" dari stor |
| IC dalam mesej | Tidak dipantulkan (`900101-10-5555` tidak muncul) |
| Tukar bahasa dalam panel | Subtajuk, butang dan placeholder bertukar |
| Panel pada 390px | Tiada limpahan, butang tidak menutup navigasi |

## Fail

`js/ai.js` (UI), `serve.py` (endpoint + tools), `css/shell.css` (gaya), `locales/*.json` (`ai.*`),
`docs/AI_ASSISTANT.md` (ini).
