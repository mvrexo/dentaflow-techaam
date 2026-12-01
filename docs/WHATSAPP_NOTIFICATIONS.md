# WhatsApp notifikasi tempahan

Dikemas kini: 2026-12-01 13:19

## Aliran

```
pesakit sahkan tempahan
      ↓
appointments (status CONFIRMED)
      ↓
notifications  ← baris PENDING (nombor dinormalisasi ke 60XXXXXXXXX)
      ↓
dispatcher (thread dalam gateway, setiap WHATSAPP_INTERVAL_SECONDS)
      ↓
penyedia WhatsApp  →  status SENT / FAILED / SKIPPED / DRY_RUN
```

Tiada mesej dihantar oleh pelayar. Nombor dan kandungan mesej dibina di pelayan daripada
rekod tempahan yang benar-benar tersimpan.

## Konfigurasi (persekitaran)

| Pemboleh ubah | Nilai | Makna |
|---|---|---|
| `WHATSAPP_PROVIDER` | `none` \| `fonnte` \| `meta` \| `twilio` | penyedia penghantaran |
| `WHATSAPP_TOKEN` | token API | kelayakan penyedia |
| `WHATSAPP_SENDER` | id peranti / phone-number-id / nombor Twilio | pengirim |
| `WHATSAPP_ACCOUNT_SID` | SID akaun | Twilio sahaja |
| `WHATSAPP_DRY_RUN` | `1` (lalai) \| `0` | `1` = rekod sahaja, tiada rangkaian |
| `WHATSAPP_INTERVAL_SECONDS` | lalai `45` | selang gelung penghantaran |
| `DENTAFLOW_INTERNAL_KEY` | teks rawak | membenarkan pemanggil dalaman (cron/n8n) memicu dispatch |

Contoh (Fonnte):

```
set WHATSAPP_PROVIDER=fonnte
set WHATSAPP_TOKEN=<token>
set WHATSAPP_DRY_RUN=0
python serve.py
```

## Endpoint

| Laluan | Kebenaran | Fungsi |
|---|---|---|
| `POST /local/notifications/dispatch` | sesi staf **atau** `X-DENTAFLOW-INTERNAL` | hantar semua PENDING sekali |
| `GET /local/staff/notifications` | sesi staf | senarai 50 notifikasi terkini + status penyedia |

## Status

| Status | Maksud |
|---|---|
| `PENDING` | menunggu penghantaran |
| `SENT` | penyedia menerima (ada `provider_id`) |
| `DRY_RUN` | direkod sahaja — tiada mesej keluar |
| `SKIPPED` | penyedia tidak dikonfigurasi |
| `FAILED` | ralat penyedia direkod dalam `last_error` |

Status tidak pernah direka: `SENT` hanya ditulis selepas respons HTTP penyedia berjaya.

## Had sekarang

- **Penghantaran sebenar BELUM diuji** — tiada kelayakan penyedia WhatsApp dalam projek ini.
  Semua ujian dijalankan dalam `DRY_RUN`.
- Workflow n8n tidak boleh memanggil `localhost`; automasi berjalan dalam gateway. Untuk memindahkannya
  ke n8n, gateway perlu URL awam (deployment masih ON HOLD) atau n8n dijalankan dalam rangkaian yang sama.
- Satu mesej setiap tempahan; tiada peringatan H-1, tiada mesej pembatalan, tiada percubaan semula
  automatik selepas `FAILED`.
- Nombor yang tidak sah (kurang 10 digit) akan dihantar ke penyedia dan gagal di sana; tiada validasi
  awal selain penormalan.
