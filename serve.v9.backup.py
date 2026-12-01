"""DentaFlow local test server (V9).

Serves the static app and adds a tiny loopback-only gateway for staff endpoints so the
browser never holds the staff key.

    python serve.py            # http://localhost:8789

Rules enforced here:
  * binds 127.0.0.1 only  -> nothing on the LAN can reach it
  * Host header allowlist -> blocks DNS-rebinding tricks
  * session cookie (HttpOnly, SameSite=Strict) issued only to loopback clients
  * the staff key lives in .local-secrets.json (or TECHAAM_STAFF_KEY) and is added
    server-side to the upstream request; it is never sent to the browser
  * dotfiles and .local-secrets.json are never served
"""

import http.cookiejar
import http.server
import json
import os
import secrets
import socketserver
import sys
import urllib.error
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = 8789
UPSTREAM = "https://n8n.demoappchat.com/webhook/dental"
SECRET_FILE = os.path.join(ROOT, ".local-secrets.json")
ALLOWED_HOSTS = {"localhost:%d" % PORT, "127.0.0.1:%d" % PORT, "[::1]:%d" % PORT}
SESSIONS = set()

MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".md": "text/markdown; charset=utf-8",
}


def staff_key():
    env = os.environ.get("TECHAAM_STAFF_KEY")
    if env:
        return env.strip()
    try:
        with open(SECRET_FILE, "r", encoding="utf-8") as fh:
            return str(json.load(fh).get("staff_key", "")).strip()
    except (OSError, ValueError):
        return ""


def is_loopback(handler):
    addr = handler.client_address[0]
    host = (handler.headers.get("Host") or "").lower()
    return addr in ("127.0.0.1", "::1") and host in ALLOWED_HOSTS


class Handler(http.server.BaseHTTPRequestHandler):
    server_version = "DentaFlowLocal/1.0"
    protocol_version = "HTTP/1.1"

    # ---------- helpers ----------
    def send_body(self, status, body, ctype="application/json; charset=utf-8", extra=None):
        if isinstance(body, str):
            body = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        for k, v in (extra or []):
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def json_body(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(length) if length else b"{}"
            return json.loads(raw.decode("utf-8") or "{}")
        except (ValueError, OSError):
            return {}

    def cookie_token(self):
        raw = self.headers.get("Cookie") or ""
        for part in raw.split(";"):
            name, _, value = part.strip().partition("=")
            if name == "df_session":
                return value
        return ""

    def authed(self):
        return self.cookie_token() in SESSIONS

    def log_message(self, fmt, *args):  # keep quiet, never echo paths with tokens
        pass

    def handle_one_request(self):
        # a browser closing a keep-alive socket is normal; never dump a traceback for it
        try:
            super().handle_one_request()
        except (ConnectionResetError, ConnectionAbortedError, BrokenPipeError):
            self.close_connection = True

    # ---------- routes ----------
    def do_GET(self):
        self.route()

    def do_POST(self):
        self.route()

    def do_DELETE(self):
        self.route()

    def do_HEAD(self):
        self.route()

    def route(self):
        if not is_loopback(self):
            self.send_body(403, json.dumps({"success": False, "error": {"code": "FORBIDDEN"}}))
            return

        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)

        if path == "/local/session":
            return self.session_route()
        if path.startswith("/local/staff/"):
            return self.proxy("staff/" + path[len("/local/staff/"):], parsed.query)
        if path == "/local/action":
            return self.proxy("appointments/action", "")
        if path.startswith("/local/"):
            self.send_body(404, json.dumps({"success": False, "error": {"code": "NOT_FOUND"}}))
            return
        return self.static(path)

    def session_route(self):
        if self.command == "GET":
            self.send_body(200, json.dumps({
                "success": True,
                "data": {"authenticated": self.authed(), "mode": "LOCAL_TEST",
                         "backend": "n8n", "staffKeyLoaded": bool(staff_key())}
            }))
            return

        if self.command == "DELETE":
            token = self.cookie_token()
            SESSIONS.discard(token)
            self.send_body(200, json.dumps({"success": True, "data": {"authenticated": False}}),
                           extra=[("Set-Cookie", "df_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict")])
            return

        if self.command == "POST":
            if not staff_key():
                self.send_body(503, json.dumps({
                    "success": False,
                    "error": {"code": "NOT_CONFIGURED",
                              "message": "Kunci staf belum diset dalam .local-secrets.json."}}))
                return
            token = secrets.token_urlsafe(32)
            SESSIONS.add(token)
            self.send_body(200, json.dumps({"success": True, "data": {"authenticated": True,
                                                                     "mode": "LOCAL_TEST"}}),
                           extra=[("Set-Cookie",
                                   "df_session=%s; Path=/; HttpOnly; SameSite=Strict" % token)])
            return

        self.send_body(405, json.dumps({"success": False}))

    def proxy(self, resource, query):
        if not self.authed():
            self.send_body(401, json.dumps({"success": False,
                                            "error": {"code": "UNAUTHORIZED", "message": "Sesi lokal tidak sah."}}))
            return

        key = staff_key()
        if not key:
            self.send_body(503, json.dumps({"success": False,
                                            "error": {"code": "NOT_CONFIGURED"}}))
            return

        url = UPSTREAM + "/" + resource + (("?" + query) if query else "")
        data = None
        headers = {"Accept": "application/json", "X-TECHAAM-KEY": key}

        if self.command == "POST":
            body = self.json_body()
            data = json.dumps(body).encode("utf-8")
            headers["Content-Type"] = "application/json"

        req = urllib.request.Request(url, data=data, headers=headers, method=self.command)
        try:
            with urllib.request.urlopen(req, timeout=60) as resp:
                payload = resp.read()
                status = resp.status
        except urllib.error.HTTPError as err:
            payload = err.read()
            status = err.code
        except urllib.error.URLError as err:
            self.send_body(502, json.dumps({"success": False,
                                            "error": {"code": "BACKEND_UNAVAILABLE",
                                                      "message": str(err.reason)}}))
            return

        self.send_body(status, payload)

    def static(self, path):
        if path in ("", "/"):
            path = "/index.html"

        rel = path.lstrip("/")
        if rel.startswith(".") or "/." in rel:
            self.send_body(404, "Not found", "text/plain; charset=utf-8")
            return

        full = os.path.abspath(os.path.join(ROOT, rel))
        if not full.startswith(ROOT + os.sep):
            self.send_body(403, "Forbidden", "text/plain; charset=utf-8")
            return
        if not os.path.isfile(full):
            self.send_body(404, "Not found", "text/plain; charset=utf-8")
            return

        ctype = MIME.get(os.path.splitext(full)[1].lower(), "application/octet-stream")
        with open(full, "rb") as fh:
            body = fh.read()
        self.send_body(200, body, ctype)


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    if not staff_key():
        print("WARNING: no staff key found. Create .local-secrets.json with "
              '{"staff_key": "..."} or set TECHAAM_STAFF_KEY.')
    httpd = Server(("127.0.0.1", PORT), Handler)
    print("DentaFlow local test server: http://localhost:%d  (loopback only)" % PORT)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")


if __name__ == "__main__":
    sys.exit(main())
