"""
SQLite Database Layer for Health Assessment History
Stores patient screening records, input biometrics, and ML prediction results.
Automatically uses a writable temporary directory (/tmp) in serverless
environments such as Vercel while preserving local predictions.db storage.
"""

import json
import os
import sqlite3
import tempfile
from datetime import datetime, timedelta, timezone

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

_SCHEMA_SQL = """
    CREATE TABLE IF NOT EXISTS predictions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        record_id TEXT NOT NULL,
        condition_id TEXT NOT NULL,
        condition_title TEXT NOT NULL,
        created_at TEXT NOT NULL,
        risk_score INTEGER NOT NULL,
        risk_level TEXT NOT NULL,
        confidence REAL NOT NULL,
        primary_factor TEXT,
        input_data TEXT NOT NULL,
        output_data TEXT NOT NULL
    )
"""

_USERS_SCHEMA_SQL = """
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        full_name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL
    )
"""

_LOGIN_ATTEMPTS_SCHEMA_SQL = """
    CREATE TABLE IF NOT EXISTS login_attempts (
        attempt_scope TEXT NOT NULL,
        identifier TEXT NOT NULL,
        failure_count INTEGER NOT NULL DEFAULT 0,
        first_failure_at TEXT NOT NULL,
        locked_until TEXT,
        PRIMARY KEY (attempt_scope, identifier)
    )
"""


def resolve_db_path():
    """Return a writable SQLite path for local or serverless execution."""
    custom_path = os.environ.get('HEALTHPULSE_DB_PATH', '').strip()
    if custom_path:
        return os.path.abspath(custom_path)

    is_vercel = bool(os.environ.get('VERCEL') or os.environ.get('VERCEL_ENV'))
    if is_vercel or not os.access(BASE_DIR, os.W_OK):
        return os.path.join(tempfile.gettempdir(), 'healthpulse_predictions.db')

    return os.path.join(BASE_DIR, 'predictions.db')


DB_PATH = resolve_db_path()


def _ensure_parent_dir(db_path):
    parent = os.path.dirname(os.path.abspath(db_path))
    if parent:
        os.makedirs(parent, exist_ok=True)


def get_connection():
    """Open a SQLite connection and guarantee the predictions table exists."""
    db_path = DB_PATH or resolve_db_path()
    _ensure_parent_dir(db_path)
    conn = sqlite3.connect(db_path, timeout=15)
    conn.row_factory = sqlite3.Row
    conn.execute(_SCHEMA_SQL)
    conn.execute(_USERS_SCHEMA_SQL)
    conn.execute(_LOGIN_ATTEMPTS_SCHEMA_SQL)
    return conn


def init_db():
    """Initialize the SQLite database and create tables if missing."""
    conn = get_connection()
    try:
        conn.commit()
    finally:
        conn.close()


def save_prediction(
    record_id,
    condition_id,
    condition_title,
    risk_score,
    risk_level,
    confidence,
    primary_factor,
    input_dict,
    output_dict,
):
    """Persist a screening assessment record and return its record_id."""
    conn = get_connection()
    created_at = datetime.now().strftime('%b %d, %Y - %I:%M %p')
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO predictions (
                    record_id, condition_id, condition_title, created_at,
                    risk_score, risk_level, confidence, primary_factor,
                    input_data, output_data
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record_id,
                    condition_id,
                    condition_title,
                    created_at,
                    int(risk_score),
                    risk_level,
                    float(confidence),
                    primary_factor,
                    json.dumps(input_dict),
                    json.dumps(output_dict),
                ),
            )
    finally:
        conn.close()
    return record_id


def get_all_predictions(limit=50):
    """Return the most recent assessment summaries ordered newest-first."""
    conn = get_connection()
    try:
        rows = conn.execute(
            """
            SELECT record_id, condition_id, condition_title, created_at,
                   risk_score, risk_level, confidence, primary_factor
            FROM predictions
            ORDER BY id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def delete_prediction(record_id):
    """Delete a single prediction record by record_id; return True if deleted."""
    conn = get_connection()
    try:
        with conn:
            cursor = conn.execute(
                "DELETE FROM predictions WHERE record_id = ?",
                (record_id,),
            )
            return cursor.rowcount > 0
    finally:
        conn.close()


def clear_all_predictions():
    """Remove all stored assessment records from the database."""
    conn = get_connection()
    try:
        with conn:
            conn.execute("DELETE FROM predictions")
    finally:
        conn.close()


def get_login_attempt_state(scope, identifier, attempt_window_seconds):
    """Return a non-expired login failure state for an email or IP address."""
    conn = get_connection()
    now = datetime.now(timezone.utc)
    try:
        row = conn.execute(
            """
            SELECT failure_count, first_failure_at, locked_until
            FROM login_attempts
            WHERE attempt_scope = ? AND identifier = ?
            """,
            (scope, identifier),
        ).fetchone()
        if not row:
            return {'failure_count': 0, 'locked_until': None}

        first_failure = datetime.fromisoformat(row['first_failure_at'])
        locked_until = (
            datetime.fromisoformat(row['locked_until'])
            if row['locked_until']
            else None
        )
        if locked_until and locked_until > now:
            return {
                'failure_count': int(row['failure_count']),
                'locked_until': locked_until.isoformat()
            }

        if now - first_failure >= timedelta(seconds=attempt_window_seconds):
            with conn:
                conn.execute(
                    "DELETE FROM login_attempts WHERE attempt_scope = ? AND identifier = ?",
                    (scope, identifier),
                )
            return {'failure_count': 0, 'locked_until': None}

        return {
            'failure_count': int(row['failure_count']),
            'locked_until': None
        }
    finally:
        conn.close()


def record_login_failure(
    scope,
    identifier,
    attempt_window_seconds,
    max_failures,
    lockout_seconds,
):
    """Increment a login failure counter and apply a lockout after the threshold."""
    conn = get_connection()
    now = datetime.now(timezone.utc)
    try:
        conn.execute("BEGIN IMMEDIATE")
        row = conn.execute(
            """
            SELECT failure_count, first_failure_at, locked_until
            FROM login_attempts
            WHERE attempt_scope = ? AND identifier = ?
            """,
            (scope, identifier),
        ).fetchone()

        failure_count = 0
        first_failure = now
        locked_until = None
        if row:
            first_failure = datetime.fromisoformat(row['first_failure_at'])
            existing_lock = (
                datetime.fromisoformat(row['locked_until'])
                if row['locked_until']
                else None
            )
            if existing_lock and existing_lock > now:
                locked_until = existing_lock
            elif now - first_failure < timedelta(seconds=attempt_window_seconds):
                failure_count = int(row['failure_count'])
            else:
                first_failure = now

        failure_count += 1
        if failure_count >= max_failures:
            locked_until = now + timedelta(seconds=lockout_seconds)

        conn.execute(
            """
            INSERT INTO login_attempts (
                attempt_scope, identifier, failure_count, first_failure_at, locked_until
            ) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(attempt_scope, identifier) DO UPDATE SET
                failure_count = excluded.failure_count,
                first_failure_at = excluded.first_failure_at,
                locked_until = excluded.locked_until
            """,
            (
                scope,
                identifier,
                failure_count,
                first_failure.isoformat(),
                locked_until.isoformat() if locked_until else None,
            ),
        )
        conn.commit()
        return {
            'failure_count': failure_count,
            'locked_until': locked_until.isoformat() if locked_until else None
        }
    except (sqlite3.Error, ValueError, OverflowError):
        conn.rollback()
        raise
    finally:
        conn.close()


def clear_login_failures(scope, identifier):
    """Clear login failure state for an email or IP address."""
    conn = get_connection()
    try:
        with conn:
            conn.execute(
                "DELETE FROM login_attempts WHERE attempt_scope = ? AND identifier = ?",
                (scope, identifier),
            )
    finally:
        conn.close()


def create_user(full_name, email, password_hash):
    """Create a new user account and return the inserted user dictionary."""
    conn = get_connection()
    created_at = datetime.now().isoformat(timespec='seconds')
    normalized_email = email.strip().lower()
    try:
        with conn:
            cursor = conn.execute(
                """
                INSERT INTO users (full_name, email, password_hash, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (full_name.strip(), normalized_email, password_hash, created_at),
            )
            user_id = cursor.lastrowid
        return {
            'id': user_id,
            'full_name': full_name.strip(),
            'email': normalized_email,
            'created_at': created_at,
        }
    finally:
        conn.close()


def get_user_by_email(email):
    """Fetch a user record by normalized email address, or None if not found."""
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT id, full_name, email, password_hash, created_at
            FROM users
            WHERE email = ?
            """,
            (email.strip().lower(),),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def get_user_by_id(user_id):
    """Fetch a user record (without password hash) by primary key id."""
    conn = get_connection()
    try:
        row = conn.execute(
            """
            SELECT id, full_name, email, created_at
            FROM users
            WHERE id = ?
            """,
            (int(user_id),),
        ).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


if __name__ == '__main__':
    init_db()
    print(f"Database initialized at {DB_PATH}")
