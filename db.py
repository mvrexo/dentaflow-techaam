"""DentaFlow transactional store (V11).

Authoritative for patient identity, appointments and blocks. n8n stays the scheduling /
availability engine; every critical write goes through this module inside one transaction.

Engines
-------
  sqlite:///rel/path.db          default, stdlib, WAL, BEGIN IMMEDIATE write serialisation
  postgresql://user:pass@host/db requires `pip install psycopg` (DDL in docs/migrations/postgres.sql,
                                 which adds btree_gist EXCLUDE constraints for true interval safety)

Guarantees implemented here
---------------------------
  * one patient identity per identification_lookup  (UNIQUE)
  * no two active appointments for the same dentist at the same start (partial UNIQUE) and no
    interval overlap for the same dentist or the same chair (checked inside the write transaction)
  * reschedule is all-or-nothing: the original is only cancelled in the same transaction that
    creates its replacement, and only if it is still active
  * idempotency keys are persisted, so a retried request returns the original appointment
  * blocks cannot overlap the same dentist or chair
"""

import json
import os
import secrets
import sqlite3
import time
import threading
from datetime import datetime, timedelta

ROOT = os.path.dirname(os.path.abspath(__file__))
DATABASE_URL = os.environ.get("DENTAFLOW_DATABASE_URL", "sqlite:///" + os.path.join(ROOT, "dentalflow.db"))
ACTIVE = ("PENDING_CONFIRMATION", "CONFIRMED", "CHECKED_IN", "IN_PROGRESS")
_LOCK = threading.RLock()

SCHEMA = [
    """CREATE TABLE IF NOT EXISTS patients (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        patient_id TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        identification_lookup TEXT NOT NULL UNIQUE,
        identification_masked TEXT,
        phone_number TEXT,
        record_class TEXT NOT NULL DEFAULT 'UNKNOWN',
        created_at TEXT NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS appointments (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        appointment_id TEXT NOT NULL UNIQUE,
        booking_reference TEXT NOT NULL UNIQUE,
        patient_reference TEXT NOT NULL,
        patient_name TEXT,
        service_code TEXT NOT NULL,
        service_name TEXT,
        dentist_id TEXT,
        dentist_name TEXT,
        resource_id TEXT,
        resource_name TEXT,
        start_at TEXT NOT NULL,
        end_at TEXT NOT NULL,
        reserved_start_at TEXT,
        reserved_end_at TEXT,
        status TEXT NOT NULL,
        access_token TEXT NOT NULL,
        idempotency_key TEXT UNIQUE,
        record_class TEXT NOT NULL DEFAULT 'UNKNOWN',
        owner_key TEXT,
        replaced_by TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT
    )""",
    """CREATE UNIQUE INDEX IF NOT EXISTS ux_active_slot
       ON appointments(dentist_id, start_at)
       WHERE status IN ('PENDING_CONFIRMATION','CONFIRMED','CHECKED_IN','IN_PROGRESS')""",
    """CREATE UNIQUE INDEX IF NOT EXISTS ux_active_chair
       ON appointments(resource_id, start_at)
       WHERE status IN ('PENDING_CONFIRMATION','CONFIRMED','CHECKED_IN','IN_PROGRESS')""",
    "CREATE INDEX IF NOT EXISTS ix_appt_day ON appointments(start_at)",
    "CREATE INDEX IF NOT EXISTS ix_appt_patient ON appointments(patient_reference)",
    """CREATE TABLE IF NOT EXISTS blocks (
        block_id TEXT PRIMARY KEY,
        dentist_id TEXT,
        resource_id TEXT,
        start_at TEXT NOT NULL,
        end_at TEXT NOT NULL,
        reason_category TEXT NOT NULL DEFAULT 'UNAVAILABLE',
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS idempotency (
        key TEXT PRIMARY KEY,
        appointment_id TEXT NOT NULL,
        created_at TEXT NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        role TEXT NOT NULL,
        csrf TEXT NOT NULL,
        staff_id TEXT,
        exp REAL NOT NULL
    )""",
    """CREATE TABLE IF NOT EXISTS audit (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        ts TEXT NOT NULL,
        actor TEXT,
        role TEXT,
        action TEXT NOT NULL,
        detail TEXT,
        outcome TEXT
    )""",
]


class Conflict(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code
        self.message = message


class Store:
    def __init__(self, url=None):
        self.url = url or DATABASE_URL
        self.kind = "sqlite" if self.url.startswith("sqlite:///") else "postgres"
        self.path = self.url[len("sqlite:///"):] if self.kind == "sqlite" else None
        self._pg = None
        self.init()

    # ---------- connection ----------
    def connect(self):
        if self.kind == "sqlite":
            conn = sqlite3.connect(self.path, timeout=15, isolation_level=None)
            conn.row_factory = sqlite3.Row
            try:
                conn.execute("PRAGMA journal_mode=WAL")
            except sqlite3.OperationalError:
                pass  # another connection holds the lock; WAL is already persistent once set
            conn.execute("PRAGMA foreign_keys=ON")
            conn.execute("PRAGMA busy_timeout=15000")
            return conn
        try:
            import psycopg  # noqa: F401
            from psycopg.rows import dict_row
        except ImportError:
            raise RuntimeError("PostgreSQL selected but psycopg is not installed: pip install 'psycopg[binary]'")
        import psycopg
        from psycopg.rows import dict_row
        return psycopg.connect(self.url, row_factory=dict_row)

    def init(self):
        if self.kind != "sqlite":
            return  # PostgreSQL schema is applied from docs/migrations/postgres.sql
        conn = self.connect()
        try:
            for stmt in SCHEMA:
                conn.execute(stmt)
            cols = [r[1] for r in conn.execute("PRAGMA table_info(appointments)")]
            if "owner_key" not in cols:                     # device-owned appointments (no ref/token needed)
                conn.execute("ALTER TABLE appointments ADD COLUMN owner_key TEXT")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_appointments_owner ON appointments(owner_key, start_at)")
            conn.execute("""CREATE TABLE IF NOT EXISTS notifications (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                channel TEXT NOT NULL DEFAULT 'whatsapp',
                booking_reference TEXT NOT NULL,
                patient_name TEXT,
                to_number TEXT NOT NULL,
                body TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'PENDING',
                attempts INTEGER NOT NULL DEFAULT 0,
                last_error TEXT,
                provider_id TEXT,
                sent_at TEXT)""")
            conn.execute("CREATE INDEX IF NOT EXISTS ix_notifications_status ON notifications(status, id)")
            conn.commit()
        finally:
            conn.close()

    # ---------- helpers ----------
    @staticmethod
    def now():
        return datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")

    @staticmethod
    def rnd(n):
        return "".join(secrets.choice("abcdefghijklmnopqrstuvwxyz0123456789") for _ in range(n))

    def _tx(self):
        """Write transaction: IMMEDIATE on SQLite so two writers can never interleave."""
        conn = self.connect()
        if self.kind == "sqlite":
            conn.execute("BEGIN IMMEDIATE")
        return conn

    def audit(self, actor, role, action, detail="", outcome="ok"):
        try:
            conn = self.connect()
            conn.execute("INSERT INTO audit (ts, actor, role, action, detail, outcome) VALUES (?,?,?,?,?,?)",
                         (self.now(), actor, role, action, detail, outcome))
            conn.commit()
            conn.close()
        except Exception:
            pass

    # ---------- sessions (shared across serverless instances) ----------
    def session_put(self, token, username, role, csrf, staff_id, exp):
        with _LOCK:
            conn = self._tx()
            try:
                conn.execute("INSERT OR REPLACE INTO sessions (token, username, role, csrf, staff_id, exp) VALUES (?,?,?,?,?,?)",
                             (token, username, role, csrf, staff_id, float(exp)))
                conn.commit()
            finally:
                conn.close()

    def session_get(self, token):
        conn = self.connect()
        try:
            row = conn.execute("SELECT * FROM sessions WHERE token=?", (token,)).fetchone()
            if not row:
                return None
            if float(row["exp"]) < time.time():
                conn.execute("DELETE FROM sessions WHERE token=?", (token,))
                conn.commit()
                return None
            return {"username": row["username"], "role": row["role"], "csrf": row["csrf"],
                    "staff_id": row["staff_id"], "exp": float(row["exp"])}
        finally:
            conn.close()

    def session_del(self, token):
        conn = self.connect()
        try:
            conn.execute("DELETE FROM sessions WHERE token=?", (token,))
            conn.commit()
        finally:
            conn.close()

    def session_del_user(self, username):
        conn = self.connect()
        try:
            conn.execute("DELETE FROM sessions WHERE username=?", (username,))
            conn.commit()
        finally:
            conn.close()

    # ---------- patients ----------
    def register_patient(self, full_name, identification_lookup, identification_masked, phone_number):
        name = " ".join(str(full_name or "").split())
        look = "".join(ch for ch in str(identification_lookup or "") if ch.isdigit())
        if len(name) < 2 or len(look) < 6:
            raise Conflict("VALIDATION_ERROR", "Nama dan nombor pengenalan diperlukan.")
        with _LOCK:
            conn = self._tx()
            try:
                existing = conn.execute(
                    "SELECT patient_id, full_name, identification_masked FROM patients WHERE identification_lookup=?",
                    (look,)).fetchone()
                if existing:
                    # never reveal an existing identity on the public path
                    same = " ".join(str(existing[1]).lower().split()) == " ".join(str(name).lower().split())
                    if not same:
                        # do not reveal whose record it is on a public endpoint
                        raise Conflict("IDENTIFICATION_IN_USE",
                                       "Nombor pengenalan ini sudah didaftarkan dengan nama lain. "
                                       "Sila gunakan kad pengenalan anda sendiri atau hubungi klinik.")
                    pid, stored_name, stored_masked = existing[0], existing[1], existing[2]
                    if phone_number:
                        conn.execute("UPDATE patients SET phone_number=? WHERE patient_id=?",
                                     (phone_number, pid))
                        conn.commit()
                    return {"patient_id": pid, "full_name": stored_name,
                            "identification_masked": stored_masked or identification_masked,
                            "phone_number": phone_number or "", "existing": True}
                pid = "PT-" + self.rnd(8).upper()
                conn.execute("""INSERT INTO patients (patient_id, full_name, identification_lookup,
                                identification_masked, phone_number, record_class, created_at)
                                VALUES (?,?,?,?,?,'UNKNOWN',?)""",
                             (pid, name, look, identification_masked, phone_number, self.now()))
                conn.commit()
                return {"patient_id": pid, "full_name": name,
                        "ic_masked": identification_masked, "phone_number": phone_number}
            except sqlite3.IntegrityError:
                conn.rollback()
                raise Conflict("REGISTRATION_REFUSED", "Pendaftaran tidak dapat diproses.")
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def find_patient(self, patient_id):
        conn = self.connect()
        try:
            row = conn.execute("SELECT * FROM patients WHERE patient_id=?", (patient_id,)).fetchone()
            return dict(row) if row else None
        finally:
            conn.close()

    def list_patients(self, q=""):
        conn = self.connect()
        try:
            q = str(q or "").strip()
            sql = ("SELECT p.*, (SELECT COUNT(*) FROM appointments a WHERE a.patient_reference = p.patient_id) AS appointment_count "
                   "FROM patients p")
            if q:
                rows = conn.execute(sql + " WHERE p.full_name LIKE ? OR p.patient_id LIKE ? ORDER BY p.full_name LIMIT 200",
                                    ("%" + q + "%", "%" + q.upper() + "%")).fetchall()
            else:
                rows = conn.execute(sql + " ORDER BY p.full_name LIMIT 200").fetchall()
            out = []
            for r in rows:
                phone = "".join(ch for ch in str(r["phone_number"] or "") if ch.isdigit())
                out.append({
                    "patient_id": r["patient_id"], "full_name": r["full_name"],
                    "ic_masked": r["identification_masked"] or "",
                    "phone_masked": ("*" * max(0, len(phone) - 4) + phone[-4:]) if phone else "",
                    "record_class": r["record_class"], "created_at": r["created_at"],
                    "appointments": r["appointment_count"] if "appointment_count" in r.keys() else 0,
                })
            return {"patients": out, "count": len(out)}
        finally:
            conn.close()

    def patient_profile(self, patient_id):
        conn = self.connect()
        try:
            row = conn.execute("SELECT * FROM patients WHERE patient_id=?", (patient_id,)).fetchone()
            if not row:
                raise Conflict("NOT_FOUND", "Pesakit tidak dijumpai.")
            phone = "".join(ch for ch in str(row["phone_number"] or "") if ch.isdigit())
            patient = {"patient_id": row["patient_id"], "full_name": row["full_name"],
                       "ic_masked": row["identification_masked"] or "",
                       "phone_masked": ("*" * max(0, len(phone) - 4) + phone[-4:]) if phone else "",
                       "record_source": "DentaFlow (transaksional)", "record_class": row["record_class"]}
            appts = conn.execute("SELECT * FROM appointments WHERE patient_reference=? ORDER BY start_at DESC",
                                 (patient_id,)).fetchall()
            upcoming, completed, cancelled = [], [], []
            for a in appts:
                item = {"booking_reference": a["booking_reference"], "start_at": a["start_at"],
                        "service_name": a["service_name"], "dentist_name": a["dentist_name"],
                        "status": a["status"]}
                if a["status"] in ("COMPLETED",):
                    completed.append(item)
                elif a["status"] in ("CANCELLED", "NO_SHOW"):
                    cancelled.append(item)
                else:
                    upcoming.append(item)
            return {"patient": patient, "upcoming": upcoming, "completed": completed, "cancelled": cancelled}
        finally:
            conn.close()

    # ---------- appointments ----------
    def _overlap(self, conn, dentist_id, resource_id, start, end, exclude_id=None):
        rows = conn.execute(
            "SELECT booking_reference, dentist_id, resource_id, start_at, end_at FROM appointments "
            "WHERE status IN (%s)" % ",".join("?" * len(ACTIVE)), ACTIVE).fetchall()
        for r in rows:
            if exclude_id and r["booking_reference"] == exclude_id:
                continue
            if not (r["start_at"] < end and start < r["end_at"]):
                continue
            if dentist_id and r["dentist_id"] == dentist_id:
                raise Conflict("SLOT_TAKEN", "Slot doktor ini sudah ditempah.")
            if resource_id and r["resource_id"] == resource_id:
                raise Conflict("CHAIR_UNAVAILABLE", "Kerusi ini sudah digunakan pada waktu tersebut.")

    def _blocked(self, conn, dentist_id, resource_id, start, end):
        rows = conn.execute("SELECT * FROM blocks WHERE active=1").fetchall()
        for b in rows:
            if not (b["start_at"] < end and start < b["end_at"]):
                continue
            if dentist_id and not b["resource_id"] and (not b["dentist_id"] or b["dentist_id"] == dentist_id):
                raise Conflict("SLOT_TAKEN", "Doktor tidak tersedia pada waktu tersebut.")
            if resource_id and not b["dentist_id"] and (not b["resource_id"] or b["resource_id"] == resource_id):
                raise Conflict("CHAIR_UNAVAILABLE", "Kerusi sedang diselenggara.")

    def create_appointment(self, *, patient_reference, service_code, service_name, dentist_id, dentist_name,
                           resource_id, resource_name, start_at, end_at, reserved_start_at=None,
                           reserved_end_at=None, status="CONFIRMED", idempotency_key=None,
                           patient_name=None, record_class="UNKNOWN", owner_key=None,
                           actor="patient", role="patient"):
        with _LOCK:
            conn = self._tx()
            try:
                if idempotency_key:
                    hit = conn.execute("SELECT * FROM idempotency WHERE key=?", (idempotency_key,)).fetchone()
                    if hit:
                        row = conn.execute("SELECT * FROM appointments WHERE appointment_id=?",
                                           (hit["appointment_id"],)).fetchone()
                        conn.rollback()
                        if row:
                            data = dict(row)
                            data["idempotent_replay"] = True
                            return data
                self._blocked(conn, dentist_id, resource_id, start_at, end_at)
                self._overlap(conn, dentist_id, resource_id, start_at, end_at)
                aid = "apt_" + self.rnd(10)
                ref = "DF-" + secrets.token_hex(5).upper()
                token = self.rnd(24)
                conn.execute("""INSERT INTO appointments (appointment_id, booking_reference, patient_reference,
                    patient_name, service_code, service_name, dentist_id, dentist_name, resource_id, resource_name,
                    start_at, end_at, reserved_start_at, reserved_end_at, status, access_token,
                    idempotency_key, record_class, owner_key, created_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
                             (aid, ref, patient_reference, patient_name, service_code, service_name, dentist_id,
                              dentist_name, resource_id, resource_name, start_at, end_at,
                              reserved_start_at or start_at, reserved_end_at or end_at, status, token,
                              idempotency_key, record_class, owner_key, self.now()))
                if idempotency_key:
                    conn.execute("INSERT INTO idempotency (key, appointment_id, created_at) VALUES (?,?,?)",
                                 (idempotency_key, aid, self.now()))
                conn.commit()
                self.audit(actor, role, "appointment.create", ref)
                try:
                    _d0 = datetime.strptime(str(start_at)[:19], "%Y-%m-%dT%H:%M:%S")
                    _d1 = datetime.strptime(str(end_at)[:19], "%Y-%m-%dT%H:%M:%S")
                    _mins = int((_d1 - _d0).total_seconds() // 60)
                except Exception:
                    _mins = 0
                return {"appointment_id": aid, "booking_reference": ref, "patient_reference": patient_reference,
                        "patient_name": patient_name, "duration_minutes": _mins,
                        "service_code": service_code, "service_name": service_name,
                        "dentist_id": dentist_id, "dentist_name": dentist_name,
                        "resource_id": resource_id, "resource_name": resource_name,
                        "start_at": start_at, "end_at": end_at, "status": status, "access_token": token}
            except sqlite3.IntegrityError:
                conn.rollback()
                raise Conflict("SLOT_TAKEN", "Slot ini baru sahaja diambil.")
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def reschedule(self, booking_reference, start_at, end_at, dentist_id=None, resource_id=None,
                   actor="staff", role="staff"):
        with _LOCK:
            conn = self._tx()
            try:
                row = conn.execute("SELECT * FROM appointments WHERE booking_reference=?", (booking_reference,)).fetchone()
                if not row:
                    raise Conflict("NOT_FOUND", "Temujanji tidak dijumpai.")
                if row["status"] not in ACTIVE:
                    raise Conflict("INVALID_TRANSITION", "Temujanji ini sudah tidak aktif.")
                dentist_id = dentist_id or row["dentist_id"]
                resource_id = resource_id or row["resource_id"]
                self._blocked(conn, dentist_id, resource_id, start_at, end_at)
                self._overlap(conn, dentist_id, resource_id, start_at, end_at)
                aid = "apt_" + self.rnd(10)
                ref = "DF-" + secrets.token_hex(5).upper()
                token = self.rnd(24)
                conn.execute("""INSERT INTO appointments (appointment_id, booking_reference, patient_reference,
                    patient_name, service_code, service_name, dentist_id, dentist_name, resource_id, resource_name,
                    start_at, end_at, status, access_token, record_class, created_at, replaced_by)
                    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,NULL)""",
                             (aid, ref, row["patient_reference"], row["patient_name"], row["service_code"],
                              row["service_name"], dentist_id, row["dentist_name"], resource_id,
                              row["resource_name"], start_at, end_at, "CONFIRMED", token,
                              row["record_class"], self.now()))
                conn.execute("UPDATE appointments SET status='CANCELLED', replaced_by=?, updated_at=? WHERE booking_reference=?",
                             (ref, self.now(), booking_reference))
                conn.commit()
                self.audit(actor, role, "appointment.reschedule", booking_reference + " -> " + ref)
                return {"rescheduled": True, "new_booking_reference": ref, "start_at": start_at,
                        "status": "CONFIRMED", "patient_reference": row["patient_reference"]}
            except sqlite3.IntegrityError:
                conn.rollback()
                raise Conflict("SLOT_TAKEN", "Slot ini baru sahaja diambil.")
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def set_status(self, booking_reference, status, actor="staff", role="staff"):
        with _LOCK:
            conn = self._tx()
            try:
                row = conn.execute("SELECT status FROM appointments WHERE booking_reference=?", (booking_reference,)).fetchone()
                if not row:
                    raise Conflict("NOT_FOUND", "Temujanji tidak dijumpai.")
                conn.execute("UPDATE appointments SET status=?, updated_at=? WHERE booking_reference=?",
                             (status, self.now(), booking_reference))
                conn.commit()
                self.audit(actor, role, "appointment.status", booking_reference + " -> " + status)
                return {"booking_reference": booking_reference, "status": status}
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def classify(self, booking_reference, klass, actor="staff", role="staff"):
        if klass not in ("TEST", "OPERATIONAL", "UNKNOWN"):
            raise Conflict("VALIDATION_ERROR", "Kelas tidak sah.")
        with _LOCK:
            conn = self._tx()
            try:
                cur = conn.execute("UPDATE appointments SET record_class=?, updated_at=? WHERE booking_reference=?",
                                   (klass, self.now(), booking_reference))
                if cur.rowcount == 0:
                    raise Conflict("NOT_FOUND", "Temujanji tidak dijumpai.")
                conn.commit()
                self.audit(actor, role, "appointment.classify", booking_reference + " -> " + klass)
                return {"booking_reference": booking_reference, "record_class": klass}
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def list_by_owner(self, owner_key):
        """Appointments belonging to this browser/device (cookie-scoped, never enumerable)."""
        if not owner_key:
            return []
        conn = self.connect()
        try:
            rows = conn.execute(
                "SELECT booking_reference, patient_reference, patient_name, service_code, service_name, "
                "dentist_id, dentist_name, resource_id, resource_name, start_at, end_at, status, "
                "record_class, owner_key FROM appointments WHERE owner_key = ? ORDER BY start_at DESC",
                (owner_key,)).fetchall()
        finally:
            conn.close()
        out = []
        for r in rows:
            d = dict(r)
            try:
                d0 = datetime.strptime(str(d["start_at"])[:19], "%Y-%m-%dT%H:%M:%S")
                d1 = datetime.strptime(str(d["end_at"])[:19], "%Y-%m-%dT%H:%M:%S")
                d["duration_minutes"] = int((d1 - d0).total_seconds() // 60)
            except Exception:
                d["duration_minutes"] = 0
            out.append(d)
        return out

    def owner_of(self, booking_reference):
        conn = self.connect()
        try:
            row = conn.execute("SELECT owner_key FROM appointments WHERE booking_reference = ?",
                               (booking_reference,)).fetchone()
        finally:
            conn.close()
        return row[0] if row else None

    # ---------- notification outbox (WhatsApp) ----------
    def enqueue_notification(self, booking_reference, to_number, body, patient_name=None, channel="whatsapp"):
        if not to_number:
            return None
        conn = self.connect()
        try:
            cur = conn.execute(
                "INSERT INTO notifications (created_at, channel, booking_reference, patient_name, to_number, "
                "body, status, attempts) VALUES (?,?,?,?,?,?,?,?)",
                (self.now(), channel, booking_reference, patient_name, to_number, body, "PENDING", 0))
            conn.commit()
            return cur.lastrowid
        finally:
            conn.close()

    def pending_notifications(self, limit=20):
        conn = self.connect()
        try:
            rows = conn.execute(
                "SELECT id, booking_reference, patient_name, to_number, body, attempts "
                "FROM notifications WHERE status = 'PENDING' ORDER BY id LIMIT ?", (limit,)).fetchall()
        finally:
            conn.close()
        keys = ("id", "booking_reference", "patient_name", "to_number", "body", "attempts")
        return [dict(zip(keys, r)) for r in rows]

    def notification_result(self, notification_id, status, error=None, provider_id=None):
        conn = self.connect()
        try:
            conn.execute(
                "UPDATE notifications SET status=?, attempts=attempts+1, last_error=?, provider_id=?, sent_at=? "
                "WHERE id=?", (status, error, provider_id,
                               self.now() if status in ("SENT", "DRY_RUN") else None, notification_id))
            conn.commit()
        finally:
            conn.close()

    def list_notifications(self, limit=50):
        conn = self.connect()
        try:
            rows = conn.execute(
                "SELECT id, created_at, booking_reference, to_number, status, attempts, last_error, sent_at "
                "FROM notifications ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
        finally:
            conn.close()
        keys = ("id", "created_at", "booking_reference", "to_number", "status", "attempts", "last_error", "sent_at")
        return [dict(zip(keys, r)) for r in rows]

    def list_appointments(self, day=None, patient_reference=None):
        conn = self.connect()
        try:
            sql, args = "SELECT * FROM appointments WHERE 1=1", []
            if day:
                sql += " AND substr(start_at,1,10)=?"
                args.append(day)
            if patient_reference:
                sql += " AND patient_reference=?"
                args.append(patient_reference)
            sql += " ORDER BY start_at"
            return [dict(r) for r in conn.execute(sql, args).fetchall()]
        finally:
            conn.close()

    def patient_by_id(self, patient_id):
        conn = self.connect()
        try:
            row = conn.execute(
                "SELECT patient_id, full_name, identification_lookup, identification_masked, "
                "phone_number, record_class FROM patients WHERE patient_id = ?", (patient_id,)).fetchone()
        finally:
            conn.close()
        if not row:
            return None
        keys = ("patient_id", "full_name", "identification_lookup", "identification_masked",
                "phone_number", "record_class")
        return dict(zip(keys, row))

    def create_block(self, *, dentist_id=None, resource_id=None, start_at, end_at, reason_category="UNAVAILABLE"):
        if not dentist_id and not resource_id:
            raise Conflict("VALIDATION_ERROR", "Pilih doktor atau kerusi.")
        if end_at <= start_at:
            raise Conflict("VALIDATION_ERROR", "Masa tamat mesti selepas masa mula.")
        with _LOCK:
            conn = self._tx()
            try:
                for b in conn.execute("SELECT * FROM blocks WHERE active=1").fetchall():
                    if not (b["start_at"] < end_at and start_at < b["end_at"]):
                        continue
                    same = (dentist_id and b["dentist_id"] == dentist_id) or (resource_id and b["resource_id"] == resource_id)
                    if same:
                        raise Conflict("BLOCK_OVERLAP", "Bertindih dengan blok sedia ada: " + b["block_id"])
                bid = "BLK-" + self.rnd(8).upper()
                conn.execute("""INSERT INTO blocks (block_id, dentist_id, resource_id, start_at, end_at,
                                reason_category, active, created_at) VALUES (?,?,?,?,?,?,1,?)""",
                             (bid, dentist_id or "", resource_id or "", start_at, end_at, reason_category, self.now()))
                conn.commit()
                return {"block_id": bid, "dentist_id": dentist_id or "", "resource_id": resource_id or "",
                        "start_at": start_at, "end_at": end_at, "reason_category": reason_category, "active": True}
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def deactivate_block(self, block_id):
        with _LOCK:
            conn = self._tx()
            try:
                cur = conn.execute("UPDATE blocks SET active=0 WHERE block_id=?", (block_id,))
                if cur.rowcount == 0:
                    raise Conflict("NOT_FOUND", "Blok tidak dijumpai.")
                conn.commit()
                return {"block_id": block_id, "active": False}
            except Exception:
                conn.rollback()
                raise
            finally:
                conn.close()

    def list_blocks(self):
        conn = self.connect()
        try:
            return [dict(r) for r in conn.execute("SELECT * FROM blocks ORDER BY start_at DESC").fetchall()]
        finally:
            conn.close()

    def counts(self):
        conn = self.connect()
        try:
            return {
                "patients": conn.execute("SELECT COUNT(*) c FROM patients").fetchone()["c"],
                "appointments": conn.execute("SELECT COUNT(*) c FROM appointments").fetchone()["c"],
                "blocks": conn.execute("SELECT COUNT(*) c FROM blocks").fetchone()["c"],
            }
        finally:
            conn.close()


if __name__ == "__main__":
    s = Store()
    print(json.dumps({"database": s.url if s.kind == "sqlite" else "postgresql", **s.counts()}, indent=2))
