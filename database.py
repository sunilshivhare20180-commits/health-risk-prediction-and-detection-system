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
from datetime import datetime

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


if __name__ == '__main__':
    init_db()
    print(f"Database initialized at {DB_PATH}")
