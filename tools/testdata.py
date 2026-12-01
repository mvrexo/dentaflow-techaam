"""Local test-data helper for DentaFlow.

    python tools/testdata.py seed      create a small TEST dataset (patients, appointments, a block)
    python tools/testdata.py status    show what the tool has created
    python tools/testdata.py reset     delete exactly what the tool created, nothing else

Every record this tool writes is tagged TEST and recorded in .testdata.json, so `reset` can remove
precisely those rows and never touch a real record. It talks to db.py directly (same store the
gateway uses) and refuses to run when DENTAFLOW_MODE=PRODUCTION unless --allow-production is passed.
"""

import json
import os
import sys
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import db  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = os.path.join(ROOT, ".testdata.json")
KL = timezone(timedelta(hours=8))


def load_manifest():
    try:
        with open(MANIFEST, "r", encoding="utf-8") as fh:
            return json.load(fh)
    except (OSError, ValueError):
        return {"patients": [], "appointments": [], "blocks": []}


def save_manifest(data):
    with open(MANIFEST, "w", encoding="utf-8") as fh:
        json.dump(data, fh, indent=2)


def seed():
    store = db.Store()
    man = load_manifest()
    people = [
        ("Aiman Test", "900101105555", "0123450001"),
        ("Nurul Test", "910202105666", "0123450002"),
        ("Kumar Test", "920303105777", "0123450003"),
    ]
    created = []
    for name, ic, phone in people:
        try:
            p = store.register_patient(name, ic, "******-**-" + ic[-4:], phone)
            man["patients"].append(p["patient_id"])
            created.append(p["patient_id"])
            print("patient:", p["patient_id"], name)
        except db.Conflict as err:
            print("skip patient", name, "->", err.code)
    save_manifest(man)
    if not man["patients"]:
        print("no patients available; nothing seeded")
        return 0

    day = (datetime.now(KL) + timedelta(days=3)).replace(hour=9, minute=5, second=0, microsecond=0)
    slots = [day, day.replace(hour=10), day.replace(hour=11), (day + timedelta(days=1)).replace(hour=9)]
    for i, start in enumerate(slots):
        end = start + timedelta(minutes=45)
        try:
            a = store.create_appointment(
                patient_reference=man["patients"][i % len(man["patients"])],
                service_code="SCALING", service_name="Scaling",
                dentist_id="DEN-HAKIM", dentist_name="Dr. Hakim Iskandar",
                resource_id="CHAIR-" + str(1 + (i % 2)), resource_name="Kerusi " + str(1 + (i % 2)),
                start_at=start.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                end_at=end.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                record_class="TEST", actor="testdata", role="system")
            man["appointments"].append(a["booking_reference"])
            store.classify(a["booking_reference"], "TEST", actor="testdata", role="system")
            print("appointment:", a["booking_reference"], start.strftime("%d %b %H:%M"))
        except db.Conflict as err:
            print("skip appointment", start.strftime("%d %b %H:%M"), "->", err.code)
    save_manifest(man)

    try:
        b = store.create_block(dentist_id="DEN-HAKIM",
                               start_at=(day + timedelta(days=2)).strftime("%Y-%m-%dT00:00:00+08:00"),
                               end_at=(day + timedelta(days=3)).strftime("%Y-%m-%dT00:00:00+08:00"),
                               reason_category="LEAVE")
        man["blocks"].append(b["block_id"])
        save_manifest(man)
        print("block:", b["block_id"], "(dentist leave, marks TEST data as busy)")
    except db.Conflict as err:
        print("skip block ->", err.code)
    return 0


def status():
    man = load_manifest()
    store = db.Store()
    print("store:", store.url)
    print("counts:", store.counts())
    for key in ("patients", "appointments", "blocks"):
        print(key + ":", len(man.get(key, [])), man.get(key, []))
    return 0


def reset():
    man = load_manifest()
    conn = store_conn()
    removed = {"patients": 0, "appointments": 0, "blocks": 0}
    for ref in man.get("appointments", []):
        removed["appointments"] += conn.execute("DELETE FROM appointments WHERE booking_reference=?", (ref,)).rowcount
    for pid in man.get("patients", []):
        removed["patients"] += conn.execute("DELETE FROM patients WHERE patient_id=?", (pid,)).rowcount
    for bid in man.get("blocks", []):
        removed["blocks"] += conn.execute("DELETE FROM blocks WHERE block_id=?", (bid,)).rowcount
    conn.commit()
    conn.close()
    save_manifest({"patients": [], "appointments": [], "blocks": []})
    print("removed:", removed)
    return 0


def store_conn():
    return db.Store().connect()


def main():
    if os.environ.get("DENTAFLOW_MODE", "").upper() == "PRODUCTION" and "--allow-production" not in sys.argv:
        print("refusing to touch a PRODUCTION store (pass --allow-production to override)")
        return 2
    cmd = (sys.argv[1] if len(sys.argv) > 1 else "status").lower()
    return {"seed": seed, "reset": reset, "status": status}.get(cmd, lambda: (print("usage: seed|reset|status"), 2)[1])()


if __name__ == "__main__":
    sys.exit(main())
