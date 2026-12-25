"""Data tier: the SQLite connection and small query helpers used by the logic tier."""

from __future__ import annotations

import os
import re
import sqlite3
import sys
from typing import Any, Iterable

try:  # the hosted demo talks to Turso; the desktop build never has it
    import store  # type: ignore
except Exception:  # pragma: no cover - frozen build without store.py
    store = None

def remote_database() -> bool:
    """True when the app is talking to the shared Turso database, not a local file.

    Set TURSO_DATABASE_URL and TURSO_AUTH_TOKEN and every query goes over HTTPS to
    one database that all serverless instances share. Unset, nothing changes: a
    local SQLite file, the same code path the desktop build has always used.
    """
    return store is not None and store.enabled()

# Tables that hold a visitor's own records. Rows with an empty owner are the
# demo's own data and are visible to everyone; rows with an owner belong to that
# visitor alone. A query that must see every row regardless (is this car already
# booked?) says so with a `-- global` comment in its SQL.
SCOPED_TABLES = ("customers", "bookings")
_VISITOR_RE = re.compile(r"^[0-9a-f]{16,64}$")


def _visitor() -> str:
    try:
        import tenancy
    except Exception:
        return ""
    vid = tenancy.current() or ""
    return vid if _VISITOR_RE.match(vid) else ""


def _scope(sql: str) -> str:
    """Add the visitor's visibility filter to a query over a scoped table.

    The visitor id is one of our own hex strings, checked above, so putting it
    into the SQL as a literal cannot carry anything else. Queries marked
    `-- global` are left alone: availability and the demo's totals are shared.
    """
    vid = _visitor()
    if "-- global" in sql or not vid:
        return sql
    found = re.findall(r"\b(?:FROM|JOIN)\s+(customers|bookings)\b(?:\s+(?:AS\s+)?([A-Za-z_][A-Za-z0-9_]*))?",
                       sql, re.I)
    conds = []
    for table, alias in found:
        if alias and alias.lower() in ("on", "where", "join", "left", "inner", "order",
                                       "group", "limit", "using", "outer", "cross"):
            alias = ""
        ref = alias or table
        conds.append(f"({ref}.owner = '' OR {ref}.owner = '{vid}')")
    if not conds:
        return sql
    m = re.search(r"\b(ORDER\s+BY|GROUP\s+BY|LIMIT|HAVING|UNION)\b", sql, re.I)
    cut = m.start() if m else len(sql)
    head, tail = sql[:cut].rstrip(), sql[cut:]
    joiner = " AND " if re.search(r"\bWHERE\b", head, re.I) else " WHERE "
    return head + joiner + " AND ".join(dict.fromkeys(conds)) + " " + tail

if getattr(sys, "frozen", False):
    _RESOURCE_DIR = getattr(sys, "_MEIPASS")
    _RUN_DIR = os.path.dirname(sys.executable)
else:
    _RESOURCE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    _RUN_DIR = _RESOURCE_DIR

BASE_DIR = _RESOURCE_DIR
SCHEMA_PATH = os.path.join(_RESOURCE_DIR, "data", "schema.sql")
DEFAULT_DB = os.environ.get("APP_DB") or os.path.join(_RUN_DIR, "drivo.db")


class Database:
    def __init__(self, path: str | None = None):
        self.path = path or DEFAULT_DB
        self._conn: sqlite3.Connection | None = None

    def connect(self) -> sqlite3.Connection:
        if self._conn is None:
            if store is not None and store.enabled():
                # Hosted demo: one Turso database, reached over HTTPS with a
                # server-side token. Same SQL, same call sites.
                self._conn = store.connect()  # type: ignore[assignment]
            else:
                self._conn = sqlite3.connect(self.path, check_same_thread=False)
                self._conn.row_factory = sqlite3.Row
                self._conn.execute("PRAGMA foreign_keys = ON")
        return self._conn

    def close(self) -> None:
        if self._conn is not None:
            self._conn.close()
            self._conn = None

    def init_schema(self) -> None:
        if remote_database():
            # The schema file starts with DROP TABLE. On the shared database that
            # would wipe every visitor's record, so it is never run against one.
            raise RuntimeError(
                "Refusing to rebuild the schema of the shared database; "
                "load a local file with tools/turso_load.py instead")
        with open(SCHEMA_PATH, encoding="utf-8") as fh:
            self.connect().executescript(fh.read())
        self.connect().commit()

    reset = init_schema

    def ensure_columns(self) -> None:
        """Add columns a newer version needs to a database created by an older one."""
        con = self.connect()
        cols = {r["name"] for r in self.rows("PRAGMA table_info(bookings)")}
        if not cols:
            return
        for name in ("start_time", "end_time"):
            if name not in cols:
                con.execute(f"ALTER TABLE bookings ADD COLUMN {name} TEXT NOT NULL DEFAULT '09:00'")
        con.commit()

    def rows(self, sql: str, args: Iterable[Any] = ()) -> list[dict[str, Any]]:
        return [dict(r) for r in self.connect().execute(_scope(sql), tuple(args)).fetchall()]

    def row(self, sql: str, args: Iterable[Any] = ()) -> dict[str, Any] | None:
        r = self.connect().execute(_scope(sql), tuple(args)).fetchone()
        return dict(r) if r is not None else None

    def value(self, sql: str, args: Iterable[Any] = (), default: Any = 0) -> Any:
        r = self.connect().execute(_scope(sql), tuple(args)).fetchone()
        return default if r is None or r[0] is None else r[0]

    def run(self, sql: str, args: Iterable[Any] = ()) -> int:
        cur = self.connect().execute(_scope(sql), tuple(args))
        self.connect().commit()
        return int(cur.lastrowid or 0)

    def insert(self, table: str, values: dict[str, Any]) -> int:
        if table in SCOPED_TABLES and "owner" not in values:
            values = dict(values, owner=_visitor())
        cols = ", ".join(values)
        marks = ", ".join("?" for _ in values)
        return self.run(f"INSERT INTO {table} ({cols}) VALUES ({marks})", list(values.values()))

    def update(self, table: str, row_id: Any, values: dict[str, Any], key: str = "id") -> None:
        if not values:
            return
        sets = ", ".join(f"{c} = ?" for c in values)
        vid = _visitor() if table in SCOPED_TABLES else ""
        guard = f" AND (owner = '' OR owner = '{vid}')" if vid else ""
        self.run(f"UPDATE {table} SET {sets} WHERE {key} = ?{guard}", [*values.values(), row_id])
