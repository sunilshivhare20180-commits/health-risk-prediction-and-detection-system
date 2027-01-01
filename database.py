"""
Open-access SQLite database for HealthPulse predictions.

This module intentionally contains no users, passwords, login state, or account
data. It persists only anonymous disease-risk assessment history.
"""

import json
import os
import sqlite3
import tempfile
from datetime import datetime


BASE_DIR = os.path.dirname(os.path.abspath(__file__))

PREDICTIONS_SCHEMA = """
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
    custom_path = os.environ.get('HEALTHPULSE_DB_PATH', '').strip()
    if custom_path:
        return os.path.abspath(custom_path)

    if os.environ.get('VERCEL') or os.environ.get('VERCEL_ENV') or not os.access(BASE_DIR, os.W_OK):
        return os.path.join(tempfile.gettempdir(), 'healthpulse_predictions.db')
    return os.path.join(BASE_DIR, 'predictions.db')


DB_PATH = resolve_db_path()


class SQLiteDatabase:
    def _ensure_parent_dir(self, db_path):
        parent = os.path.dirname(os.path.abspath(db_path))
        if parent:
            os.makedirs(parent, exist_ok=True)

    def get_connection(self):
        db_path = DB_PATH or resolve_db_path()
        self._ensure_parent_dir(db_path)
        conn = sqlite3.connect(db_path, timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute(PREDICTIONS_SCHEMA)
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_predictions_record "
            "ON predictions (record_id)"
        )
        conn.commit()
        return conn

    def init_db(self):
        conn = self.get_connection()
        conn.close()

    def save_prediction(
        self, record_id, condition_id, condition_title, risk_score,
        risk_level, confidence, primary_factor, input_dict, output_dict,
    ):
        conn = self.get_connection()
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

    def get_all_predictions(self, limit=50):
        conn = self.get_connection()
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
            return [dict(row) for row in rows]
        finally:
            conn.close()

    def delete_prediction(self, record_id):
        conn = self.get_connection()
        try:
            with conn:
                cursor = conn.execute(
                    "DELETE FROM predictions WHERE record_id = ?",
                    (record_id,),
                )
                return cursor.rowcount > 0
        finally:
            conn.close()

    def clear_all_predictions(self):
        conn = self.get_connection()
        try:
            with conn:
                conn.execute("DELETE FROM predictions")
        finally:
            conn.close()


def _build_default_backend():
    backend = os.environ.get('HEALTHPULSE_DB_BACKEND', '').strip().lower()
    upstash_url = os.environ.get('UPSTASH_REDIS_REST_URL', '').strip()
    upstash_token = os.environ.get('UPSTASH_REDIS_REST_TOKEN', '').strip()
    if backend == 'redis' or (backend == '' and upstash_url and upstash_token):
        try:
            from redis_store import RedisHealthDatabase
            return RedisHealthDatabase()
        except Exception as exc:
            print(f'[!] Redis backend unavailable ({exc}); falling back to SQLite.')
    return SQLiteDatabase()


db = _build_default_backend()


def init_db():
    db.init_db()


def save_prediction(
    record_id, condition_id, condition_title, risk_score, risk_level,
    confidence, primary_factor, input_dict, output_dict,
):
    return db.save_prediction(
        record_id, condition_id, condition_title, risk_score, risk_level,
        confidence, primary_factor, input_dict, output_dict,
    )


def get_all_predictions(limit=50):
    return db.get_all_predictions(limit=limit)


def delete_prediction(record_id):
    return db.delete_prediction(record_id)


def clear_all_predictions():
    db.clear_all_predictions()
