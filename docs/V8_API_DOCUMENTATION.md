# V8 — API Documentation

Base: `https://n8n.demoappchat.com/webhook/dental`
CORS: `http://localhost:8789`, `http://127.0.0.1:8789` only.
Envelope: `{ success, data, error, meta{ timestamp, api_version } }`, `api_version: "dental.v1"`.

Staff endpoints require header `X-TECHAAM-KEY`; the value is compared against
`TECHAAM_Settings.staff_api_key` inside each workflow — never in the browser.

---

## Patient endpoints (unchanged)

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | liveness + table counts |
| GET | `/services` | active services with duration and buffers |
| GET | `/dentists?service_code=` | eligible dentists |
| GET | `/availability?service_code=&date=&dentist_id=` | free slots |
| POST | `/appointments` | create booking (idempotency_key required) |
| GET | `/appointments?reference=&token=` | patient lookup |
| POST | `/appointments/action` | CONFIRM, RESCHEDULE, CANCEL as the patient |

## Staff endpoints

| Method | Path | Purpose | Added |
|---|---|---|---|
| GET | `/staff/dashboard?date=` | counts, utilisation, day list | V5 |
| GET | `/staff/appointments?date_from=&date_to=&status=&dentist_id=` | schedule query | V5 |
| GET | `/staff/analytics?date_from=&date_to=` | totals, by service / dentist / hour | V5 |
| POST | `/appointments/action` (with `staff_key`) | CHECK_IN, START, COMPLETE, NO_SHOW, CANCEL | V5 |
| **GET** | **`/staff/catalogue`** | dentists + chairs + services in one payload | **V8** |
| **POST** | **`/staff/catalogue`** | create or update a dentist / chair / service | **V8** |

### GET /staff/catalogue — response

```json
{
  "success": true,
  "data": {
    "dentists": [{ "dentist_id": "DEN-AISYAH", "display_name": "Dr. Aisyah Rahman",
                   "title": "Doktor Pergigian", "service_codes": ["CONSULT","CHECKUP"],
                   "working_hours": "[...]", "active": true }],
    "chairs":   [{ "resource_id": "CHAIR-1", "resource_name": "Kerusi 1",
                   "resource_type": "DENTAL_CHAIR", "active": true }],
    "services": [{ "service_id": "SVC-SCALING", "service_code": "SCALING",
                   "service_name": "Scaling", "category": "Kebersihan",
                   "duration_minutes": 30, "prep_buffer_minutes": 5,
                   "clean_buffer_minutes": 10, "active": true }]
  },
  "error": null
}
```

### POST /staff/catalogue — request

```json
{ "resource": "chair", "mode": "update",
  "data": { "resource_id": "CHAIR-2", "resource_name": "Kerusi 2A",
            "resource_type": "DENTAL_CHAIR", "active": true } }
```

`mode: "insert"` omits the id (the workflow generates `DEN-xxxxxx`, `CHAIR-xxxx`, `SVC-CODE`).

### Validation enforced server-side

| Resource | Rules | Error |
|---|---|---|
| dentist | `display_name` ≥ 2 chars, ≥ 1 service code, id required on update | 400 `VALIDATION_ERROR` |
| chair | `resource_name` ≥ 2 chars, id required on update | 400 |
| service | name ≥ 2, code ≥ 2, duration 5–480, buffers 0–120, id required on update | 400 |
| any | missing/wrong staff key | 401 `UNAUTHORIZED` |
| any | unknown resource or mode | 400 |

### Status codes actually observed

| Case | Code |
|---|---|
| catalogue with key | 200 |
| catalogue without key | 401 |
| chair rename | 200 |
| service insert | 201 |
| service deactivation | 200 |
| duration 2 minutes | 400 `VALIDATION_ERROR` |

## Not implemented

No endpoint exists for: appointment creation by staff, rescheduling from the staff UI, dentist
working-hours editing, downtime blocks, or clinic settings writes. The UI does not offer those
controls, so nothing sends an unsupported request.

## Error codes in use

`UNAUTHORIZED`, `FORBIDDEN`, `VALIDATION_ERROR`, `SLOT_TAKEN`, `INVALID_TRANSITION`,
`STALE_QUEUE`, `EMPTY_QUEUE`, `NOT_FOUND`, `FILE_PROTOCOL` (client-side, file:// guard).
