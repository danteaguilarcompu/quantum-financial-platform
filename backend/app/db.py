import json
import sqlite3
import threading
from datetime import datetime, timezone

from .config import DB_PATH

_lock = threading.Lock()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(DB_PATH, check_same_thread=False, timeout=30)
    c.row_factory = sqlite3.Row
    return c


def init_db() -> None:
    with _lock, _conn() as c:
        c.executescript(
            """
            CREATE TABLE IF NOT EXISTS cache (
                key TEXT PRIMARY KEY, payload TEXT NOT NULL,
                source TEXT, fetched_at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS fetch_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT, source TEXT, target TEXT,
                ok INTEGER, detail TEXT, at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS portfolios (
                id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL,
                cash REAL NOT NULL DEFAULT 100000, created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS trades (
                id INTEGER PRIMARY KEY AUTOINCREMENT, portfolio_id INTEGER NOT NULL,
                symbol TEXT NOT NULL, side TEXT NOT NULL, qty REAL NOT NULL,
                price REAL NOT NULL, at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL,
                target TEXT NOT NULL, operator TEXT NOT NULL, threshold REAL NOT NULL,
                enabled INTEGER NOT NULL DEFAULT 1, created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS alert_hits (
                id INTEGER PRIMARY KEY AUTOINCREMENT, alert_id INTEGER NOT NULL,
                observed REAL, detail TEXT, at TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS reports (
                id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, rtype TEXT,
                question TEXT, body_md TEXT, payload TEXT, created TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS prefs (
                key TEXT PRIMARY KEY, value TEXT NOT NULL, updated TEXT NOT NULL);
            """
        )


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def log_fetch(source: str, target: str, ok: bool, detail: str = "") -> None:
    try:
        with _lock, _conn() as c:
            c.execute(
                "INSERT INTO fetch_log(source,target,ok,detail,at) VALUES(?,?,?,?,?)",
                (source, target, 1 if ok else 0, detail[:500], now_iso()),
            )
    except Exception:
        pass


def cache_get(key: str, ttl_seconds: int):
    """Devuelve (payload, stale_bool) o (None, False)."""
    try:
        with _lock, _conn() as c:
            row = c.execute(
                "SELECT payload, fetched_at FROM cache WHERE key=?", (key,)
            ).fetchone()
        if not row:
            return None, False
        age = (
            datetime.now(timezone.utc) - datetime.fromisoformat(row["fetched_at"])
        ).total_seconds()
        return json.loads(row["payload"]), age > ttl_seconds
    except Exception:
        return None, False


def cache_set(key: str, payload, source: str) -> None:
    with _lock, _conn() as c:
        c.execute(
            "INSERT INTO cache(key,payload,source,fetched_at) VALUES(?,?,?,?) "
            "ON CONFLICT(key) DO UPDATE SET payload=excluded.payload, source=excluded.source, fetched_at=excluded.fetched_at",
            (key, json.dumps(payload), source, now_iso()),
        )


try:
    init_db()
except Exception:
    pass


def rows(sql: str, params=()):
    with _lock, _conn() as c:
        return [dict(r) for r in c.execute(sql, params).fetchall()]


def exec_sql(sql: str, params=()):
    with _lock, _conn() as c:
        cur = c.execute(sql, params)
        c.commit()
        return cur.lastrowid
