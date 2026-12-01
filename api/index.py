"""Vercel Python entry point.

Vercel's Python runtime calls a `handler` class that subclasses BaseHTTPRequestHandler.
serve.Handler already implements every route (auth, /local/*, staff proxy), so the
adapter only disables local-server assumptions:

  DENTAFLOW_MODE=PRODUCTION        keyless /local/session refused
  DENTAFLOW_TRUST_PROXY=1          loopback check skipped (the platform is the edge)
  DENTAFLOW_SESSION_STORE=db       sessions live in PostgreSQL, not process memory
  DENTAFLOW_WRITE_BACKEND=db       transactional store is authoritative
"""

import os
import sys

os.environ.setdefault("DENTAFLOW_TRUST_PROXY", "1")
os.environ.setdefault("DENTAFLOW_SESSION_STORE", "db")
os.environ.setdefault("DENTAFLOW_WRITE_BACKEND", "db")

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from serve import Handler  # noqa: E402


class handler(Handler):
    pass
