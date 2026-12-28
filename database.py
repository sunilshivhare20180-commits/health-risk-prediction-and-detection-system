"""
SQLite Database Layer for Health Assessment History
Stores patient screening records, input biometrics, and ML prediction results.
Automatically uses a writable temporary directory (/tmp) in serverless
environments such as Vercel while preserving local predictions.db storage.

Persistence contract:
HealthDatabase defines the abstract storage interface (partial abstraction).
SQLiteDatabase is the concrete implementation. Module-level functions remain
as thin wrappers around a default SQLiteDatabase instance for backward
compatibility with app.py, auth.py, and the test suite.
"""

import abc
import json
import math
import os
import sqlite3
import tempfile
from uuid import uuid4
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

_REGISTRATION_ATTEMPTS_SCHEMA_SQL = """
    CREATE TABLE IF NOT EXISTS registration_attempts (
        identifier TEXT NOT NULL,
        failure_count INTEGER NOT NULL DEFAULT 0,
        first_failure_at TEXT NOT NULL,
        locked_until TEXT,
        PRIMARY KEY (identifier)
    )
"""

_PASSWORD_RESETS_SCHEMA_SQL = """
    CREATE TABLE IF NOT EXISTS password_resets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        token TEXT NOT NULL UNIQUE,
        expires_at TEXT NOT NULL,
        used_at TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id)
    )
"""

_USER_PROFILES_SCHEMA_SQL = """
    CREATE TABLE IF NOT EXISTS user_profiles (
        user_id INTEGER PRIMARY KEY,
        age_group TEXT DEFAULT '',
        sex TEXT DEFAULT '',
        allergies TEXT DEFAULT '',
        dietary_preference TEXT DEFAULT '',
        save_conversations INTEGER NOT NULL DEFAULT 1,
        preferred_voice TEXT DEFAULT '',
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
"""

_CONVERSATIONS_SCHEMA_SQL = """
    CREATE TABLE IF NOT EXISTS conversations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id TEXT NOT NULL UNIQUE,
        user_id INTEGER NOT NULL,
        specialist_id TEXT NOT NULL,
        title TEXT NOT NULL,
        urgency TEXT NOT NULL DEFAULT 'routine',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
"""

_CONVERSATION_MESSAGES_SCHEMA_SQL = """
    CREATE TABLE IF NOT EXISTS conversation_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        conversation_id TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        urgency TEXT,
        mode TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (conversation_id) REFERENCES conversations(conversation_id) ON DELETE CASCADE
    )
"""

_MEDICAL_REPORTS_SCHEMA_SQL = """
    CREATE TABLE IF NOT EXISTS medical_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        report_id TEXT NOT NULL UNIQUE,
        user_id INTEGER NOT NULL,
        filename TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        file_size INTEGER NOT NULL,
        stored_path TEXT NOT NULL,
        extracted_text TEXT DEFAULT '',
        summary TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
"""

_INDEXES_SQL = [
    "CREATE INDEX IF NOT EXISTS idx_conversations_user_updated ON conversations (user_id, updated_at DESC)",
    "CREATE INDEX IF NOT EXISTS idx_messages_conv_id ON conversation_messages (conversation_id, id ASC)",
    "CREATE INDEX IF NOT EXISTS idx_reports_user_created ON medical_reports (user_id, id DESC)",
]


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


class HealthDatabase(abc.ABC):
    """Abstract base class for health assessment persistence.

    Provides partial abstraction: the storage contract is declared through
    abstract methods with no implementation, while shared helpers such as
    email normalization are provided concretely. Subclasses implement the
    actual storage backend (e.g. SQLite).
    """

    @abc.abstractmethod
    def init_db(self):
        """Initialize the storage backend and create required tables."""

    @abc.abstractmethod
    def save_prediction(
        self, record_id, condition_id, condition_title, risk_score,
        risk_level, confidence, primary_factor, input_dict, output_dict
    ):
        """Persist a screening assessment record and return its record_id."""

    @abc.abstractmethod
    def get_all_predictions(self, limit=50):
        """Return the most recent assessment summaries ordered newest-first."""

    @abc.abstractmethod
    def delete_prediction(self, record_id):
        """Delete a single prediction record by record_id; return True if deleted."""

    @abc.abstractmethod
    def clear_all_predictions(self):
        """Remove all stored assessment records from the database."""

    @abc.abstractmethod
    def get_login_attempt_state(self, scope, identifier, attempt_window_seconds):
        """Return a non-expired login failure state for an email or IP address."""

    @abc.abstractmethod
    def record_login_failure(
        self, scope, identifier, attempt_window_seconds,
        max_failures, lockout_seconds
    ):
        """Increment a login failure counter and apply a lockout after the threshold."""

    @abc.abstractmethod
    def clear_login_failures(self, scope, identifier):
        """Clear login failure state for an email or IP address."""

    @abc.abstractmethod
    def create_user(self, full_name, email, password_hash):
        """Create a new user account and return the inserted user dictionary."""

    @abc.abstractmethod
    def get_user_by_email(self, email):
        """Fetch a user record by normalized email address, or None if not found."""

    @abc.abstractmethod
    def get_user_by_id(self, user_id):
        """Fetch a user record (without password hash) by primary key id."""

    @abc.abstractmethod
    def get_registration_attempt_state(self, identifier, attempt_window_seconds):
        """Return registration attempt state for an email or IP address."""

    @abc.abstractmethod
    def record_registration_failure(
        self, identifier, attempt_window_seconds, max_failures, lockout_seconds
    ):
        """Increment a registration failure counter and apply a lockout after the threshold."""

    @abc.abstractmethod
    def clear_registration_failures(self, identifier):
        """Clear registration failure state for an email or IP address."""

    @abc.abstractmethod
    def create_password_reset_token(self, user_id, token, expires_at):
        """Store a password reset token for a user."""

    @abc.abstractmethod
    def consume_password_reset_token(self, token):
        """Validate and consume a password reset token; return user_id or None."""

    @abc.abstractmethod
    def change_password(self, user_id, password_hash):
        """Update a user's password hash."""

    @abc.abstractmethod
    def delete_user(self, user_id):
        """Delete a user account and all associated data."""

    @abc.abstractmethod
    def get_lockout_remaining(self, scope, identifier, attempt_window_seconds):
        """Return remaining lockout seconds for an email or IP address, or 0 if not locked."""

    @staticmethod
    def normalize_email(email):
        """Normalize an email address by trimming whitespace and lowercasing."""
        return email.strip().lower()


class SQLiteDatabase(HealthDatabase):
    """Concrete SQLite implementation of the HealthDatabase contract."""

    def _ensure_parent_dir(self, db_path):
        parent = os.path.dirname(os.path.abspath(db_path))
        if parent:
            os.makedirs(parent, exist_ok=True)

    def get_connection(self):
        """Open a SQLite connection and guarantee the predictions table exists."""
        db_path = DB_PATH or resolve_db_path()
        self._ensure_parent_dir(db_path)
        conn = sqlite3.connect(db_path, timeout=15)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        conn.execute(_SCHEMA_SQL)
        conn.execute(_USERS_SCHEMA_SQL)
        conn.execute(_LOGIN_ATTEMPTS_SCHEMA_SQL)
        conn.execute(_REGISTRATION_ATTEMPTS_SCHEMA_SQL)
        conn.execute(_PASSWORD_RESETS_SCHEMA_SQL)
        conn.execute(_USER_PROFILES_SCHEMA_SQL)
        conn.execute(_CONVERSATIONS_SCHEMA_SQL)
        conn.execute(_CONVERSATION_MESSAGES_SCHEMA_SQL)
        conn.execute(_MEDICAL_REPORTS_SCHEMA_SQL)
        pred_cols = {
            row['name'] for row in conn.execute("PRAGMA table_info(predictions)").fetchall()
        }
        if 'user_id' not in pred_cols:
            conn.execute("ALTER TABLE predictions ADD COLUMN user_id INTEGER")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_predictions_user_id ON predictions (user_id, id DESC)")
        for idx_sql in _INDEXES_SQL:
            conn.execute(idx_sql)
        return conn

    def init_db(self):
        """Initialize the SQLite database and create tables if missing."""
        conn = self.get_connection()
        try:
            conn.commit()
        finally:
            conn.close()

    def save_prediction(
        self, record_id, condition_id, condition_title, risk_score,
        risk_level, confidence, primary_factor, input_dict, output_dict,
        user_id=None,
    ):
        """Persist a screening assessment record and return its record_id."""
        conn = self.get_connection()
        created_at = datetime.now().strftime('%b %d, %Y - %I:%M %p')
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO predictions (
                        record_id, condition_id, condition_title, created_at,
                        risk_score, risk_level, confidence, primary_factor,
                        input_data, output_data, user_id
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                        int(user_id) if user_id is not None else None,
                    ),
                )
        finally:
            conn.close()
        return record_id

    def get_all_predictions(self, limit=50):
        """Return the most recent assessment summaries ordered newest-first."""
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
            return [dict(r) for r in rows]
        finally:
            conn.close()

    def delete_prediction(self, record_id):
        """Delete a single prediction record by record_id; return True if deleted."""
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
        """Remove all stored assessment records from the database."""
        conn = self.get_connection()
        try:
            with conn:
                conn.execute("DELETE FROM predictions")
        finally:
            conn.close()

    def get_login_attempt_state(self, scope, identifier, attempt_window_seconds):
        """Return a non-expired login failure state for an email or IP address."""
        conn = self.get_connection()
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
        self, scope, identifier, attempt_window_seconds,
        max_failures, lockout_seconds,
    ):
        """Increment a login failure counter and apply a lockout after the threshold."""
        conn = self.get_connection()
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

            # Do not increment the failure counter while already locked out.
            if locked_until and locked_until > now:
                conn.commit()
                return {
                    'failure_count': int(row['failure_count']) if row else 0,
                    'locked_until': locked_until.isoformat(),
                }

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

    def clear_login_failures(self, scope, identifier):
        """Clear login failure state for an email or IP address."""
        conn = self.get_connection()
        try:
            with conn:
                conn.execute(
                    "DELETE FROM login_attempts WHERE attempt_scope = ? AND identifier = ?",
                    (scope, identifier),
                )
        finally:
            conn.close()

    def create_user(self, full_name, email, password_hash):
        """Create a new user account and return the inserted user dictionary."""
        conn = self.get_connection()
        created_at = datetime.now().isoformat(timespec='seconds')
        normalized_email = self.normalize_email(email)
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

    def get_user_by_email(self, email):
        """Fetch a user record by normalized email address, or None if not found."""
        conn = self.get_connection()
        try:
            row = conn.execute(
                """
                SELECT id, full_name, email, password_hash, created_at
                FROM users
                WHERE email = ?
                """,
                (self.normalize_email(email),),
            ).fetchone()
            return dict(row) if row else None
        finally:
            conn.close()

    def get_user_by_id(self, user_id):
        """Fetch a user record (without password hash) by primary key id."""
        conn = self.get_connection()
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

    def get_registration_attempt_state(self, identifier, attempt_window_seconds):
        """Return registration attempt state for an email or IP address."""
        conn = self.get_connection()
        now = datetime.now(timezone.utc)
        try:
            row = conn.execute(
                """
                SELECT failure_count, first_failure_at, locked_until
                FROM registration_attempts
                WHERE identifier = ?
                """,
                (identifier,),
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
                        "DELETE FROM registration_attempts WHERE identifier = ?",
                        (identifier,),
                    )
                return {'failure_count': 0, 'locked_until': None}

            return {
                'failure_count': int(row['failure_count']),
                'locked_until': None
            }
        finally:
            conn.close()

    def record_registration_failure(
        self, identifier, attempt_window_seconds, max_failures, lockout_seconds
    ):
        """Increment a registration failure counter and apply a lockout after the threshold."""
        conn = self.get_connection()
        now = datetime.now(timezone.utc)
        try:
            conn.execute("BEGIN IMMEDIATE")
            row = conn.execute(
                """
                SELECT failure_count, first_failure_at, locked_until
                FROM registration_attempts
                WHERE identifier = ?
                """,
                (identifier,),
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

            # Do not increment while already locked out.
            if locked_until and locked_until > now:
                conn.commit()
                return {
                    'failure_count': int(row['failure_count']) if row else 0,
                    'locked_until': locked_until.isoformat(),
                }

            failure_count += 1
            if failure_count >= max_failures:
                locked_until = now + timedelta(seconds=lockout_seconds)

            conn.execute(
                """
                INSERT INTO registration_attempts (
                    identifier, failure_count, first_failure_at, locked_until
                ) VALUES (?, ?, ?, ?)
                ON CONFLICT(identifier) DO UPDATE SET
                    failure_count = excluded.failure_count,
                    first_failure_at = excluded.first_failure_at,
                    locked_until = excluded.locked_until
                """,
                (
                    identifier,
                    failure_count,
                    first_failure.isoformat(),
                    locked_until.isoformat() if locked_until else None,
                ),
            )
            conn.commit()
            return {
                'failure_count': failure_count,
                'locked_until': locked_until.isoformat() if locked_until else None,
            }
        except (sqlite3.Error, ValueError, OverflowError):
            conn.rollback()
            raise
        finally:
            conn.close()

    def clear_registration_failures(self, identifier):
        """Clear registration failure state for an email or IP address."""
        conn = self.get_connection()
        try:
            with conn:
                conn.execute(
                    "DELETE FROM registration_attempts WHERE identifier = ?",
                    (identifier,),
                )
        finally:
            conn.close()

    def create_password_reset_token(self, user_id, token, expires_at):
        """Store a password reset token for a user."""
        conn = self.get_connection()
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO password_resets (user_id, token, expires_at, created_at)
                    VALUES (?, ?, ?, ?)
                    """,
                    (int(user_id), token, expires_at, datetime.now(timezone.utc).isoformat()),
                )
        finally:
            conn.close()

    def consume_password_reset_token(self, token):
        """Validate and consume a password reset token; return user_id or None."""
        conn = self.get_connection()
        now = datetime.now(timezone.utc)
        try:
            row = conn.execute(
                """
                SELECT id, user_id, expires_at, used_at
                FROM password_resets
                WHERE token = ?
                """,
                (token,),
            ).fetchone()
            if not row:
                return None
            if row['used_at'] is not None:
                return None
            expires_at = datetime.fromisoformat(row['expires_at'])
            if expires_at <= now:
                return None
            with conn:
                conn.execute(
                    "UPDATE password_resets SET used_at = ? WHERE id = ?",
                    (now.isoformat(), row['id']),
                )
            return int(row['user_id'])
        finally:
            conn.close()

    def change_password(self, user_id, password_hash):
        """Update a user's password hash."""
        conn = self.get_connection()
        try:
            with conn:
                cursor = conn.execute(
                    "UPDATE users SET password_hash = ? WHERE id = ?",
                    (password_hash, int(user_id)),
                )
                return cursor.rowcount > 0
        finally:
            conn.close()

    def delete_user(self, user_id):
        """Delete a user account and all associated data."""
        conn = self.get_connection()
        try:
            with conn:
                uid = int(user_id)
                conn.execute("DELETE FROM password_resets WHERE user_id = ?", (uid,))
                conn.execute("DELETE FROM conversation_messages WHERE user_id = ?", (uid,))
                conn.execute("DELETE FROM conversations WHERE user_id = ?", (uid,))
                conn.execute("DELETE FROM medical_reports WHERE user_id = ?", (uid,))
                conn.execute("DELETE FROM user_profiles WHERE user_id = ?", (uid,))
                conn.execute("DELETE FROM predictions WHERE user_id = ?", (uid,))
                cursor = conn.execute("DELETE FROM users WHERE id = ?", (uid,))
                return cursor.rowcount > 0
        finally:
            conn.close()

    # ------------------------------------------------------------------
    # HealthPulse 2.0: Profiles, Conversations, Reports & Dashboard Data
    # ------------------------------------------------------------------

    def get_user_profile(self, user_id):
        """Return user profile & preferences dict, or defaults if not yet saved."""
        conn = self.get_connection()
        try:
            row = conn.execute(
                """
                SELECT user_id, age_group, sex, allergies, dietary_preference,
                       save_conversations, preferred_voice, updated_at
                FROM user_profiles
                WHERE user_id = ?
                """,
                (int(user_id),),
            ).fetchone()
            if not row:
                return {
                    'user_id': int(user_id),
                    'age_group': '',
                    'sex': '',
                    'allergies': '',
                    'dietary_preference': '',
                    'save_conversations': True,
                    'preferred_voice': '',
                    'updated_at': None,
                }
            data = dict(row)
            data['save_conversations'] = bool(data['save_conversations'])
            return data
        finally:
            conn.close()

    def upsert_user_profile(self, user_id, profile):
        """Create or update user profile preferences."""
        conn = self.get_connection()
        now = datetime.now(timezone.utc).isoformat()
        uid = int(user_id)
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO user_profiles (
                        user_id, age_group, sex, allergies, dietary_preference,
                        save_conversations, preferred_voice, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    ON CONFLICT(user_id) DO UPDATE SET
                        age_group = excluded.age_group,
                        sex = excluded.sex,
                        allergies = excluded.allergies,
                        dietary_preference = excluded.dietary_preference,
                        save_conversations = excluded.save_conversations,
                        preferred_voice = excluded.preferred_voice,
                        updated_at = excluded.updated_at
                    """,
                    (
                        uid,
                        str(profile.get('ageGroup', '') or '')[:50],
                        str(profile.get('sex', '') or '')[:30],
                        str(profile.get('allergies', '') or '')[:300],
                        str(profile.get('dietaryPreference', '') or '')[:80],
                        1 if profile.get('saveConversations', True) else 0,
                        str(profile.get('preferredVoice', '') or '')[:120],
                        now,
                    ),
                )
            return self.get_user_profile(uid)
        finally:
            conn.close()

    def create_conversation(self, user_id, specialist_id, title='New Consultation'):
        """Create a new specialist conversation owned by user_id."""
        conn = self.get_connection()
        now = datetime.now(timezone.utc).isoformat()
        conv_id = f"CONV-{uuid4().hex[:12]}"
        clean_title = (title or 'New Consultation').strip()[:120]
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO conversations (
                        conversation_id, user_id, specialist_id, title, urgency, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, 'routine', ?, ?)
                    """,
                    (conv_id, int(user_id), specialist_id, clean_title, now, now),
                )
            return {
                'conversation_id': conv_id,
                'user_id': int(user_id),
                'specialist_id': specialist_id,
                'title': clean_title,
                'urgency': 'routine',
                'created_at': now,
                'updated_at': now,
            }
        finally:
            conn.close()

    def list_conversations(self, user_id, specialist_id=None, limit=50):
        """List conversations owned by user_id, newest-updated first."""
        conn = self.get_connection()
        try:
            if specialist_id:
                rows = conn.execute(
                    """
                    SELECT c.conversation_id, c.specialist_id, c.title, c.urgency, c.created_at, c.updated_at,
                           COUNT(m.id) AS message_count
                    FROM conversations c
                    LEFT JOIN conversation_messages m ON m.conversation_id = c.conversation_id
                    WHERE c.user_id = ? AND c.specialist_id = ?
                    GROUP BY c.conversation_id
                    ORDER BY c.updated_at DESC
                    LIMIT ?
                    """,
                    (int(user_id), specialist_id, int(limit)),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT c.conversation_id, c.specialist_id, c.title, c.urgency, c.created_at, c.updated_at,
                           COUNT(m.id) AS message_count
                    FROM conversations c
                    LEFT JOIN conversation_messages m ON m.conversation_id = c.conversation_id
                    WHERE c.user_id = ?
                    GROUP BY c.conversation_id
                    ORDER BY c.updated_at DESC
                    LIMIT ?
                    """,
                    (int(user_id), int(limit)),
                ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()

    def get_conversation(self, user_id, conversation_id):
        """Fetch a single conversation if owned by user_id."""
        conn = self.get_connection()
        try:
            row = conn.execute(
                """
                SELECT conversation_id, user_id, specialist_id, title, urgency, created_at, updated_at
                FROM conversations
                WHERE conversation_id = ? AND user_id = ?
                """,
                (conversation_id, int(user_id)),
            ).fetchone()
            return dict(row) if row else None
        finally:
            conn.close()

    def add_conversation_message(self, user_id, conversation_id, role, content, urgency=None, mode=None, new_title=None):
        """Append a message to a user-owned conversation."""
        conn = self.get_connection()
        now = datetime.now(timezone.utc).isoformat()
        uid = int(user_id)
        try:
            owner = conn.execute(
                "SELECT id FROM conversations WHERE conversation_id = ? AND user_id = ?",
                (conversation_id, uid),
            ).fetchone()
            if not owner:
                return None
            with conn:
                cursor = conn.execute(
                    """
                    INSERT INTO conversation_messages (
                        conversation_id, user_id, role, content, urgency, mode, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (conversation_id, uid, role, content, urgency, mode, now),
                )
                if new_title:
                    conn.execute(
                        """
                        UPDATE conversations
                        SET title = ?, urgency = COALESCE(?, urgency), updated_at = ?
                        WHERE conversation_id = ? AND user_id = ?
                        """,
                        (new_title[:120], urgency, now, conversation_id, uid),
                    )
                else:
                    conn.execute(
                        """
                        UPDATE conversations
                        SET urgency = COALESCE(?, urgency), updated_at = ?
                        WHERE conversation_id = ? AND user_id = ?
                        """,
                        (urgency, now, conversation_id, uid),
                    )
            return {
                'id': cursor.lastrowid,
                'conversation_id': conversation_id,
                'role': role,
                'content': content,
                'urgency': urgency,
                'mode': mode,
                'created_at': now,
            }
        finally:
            conn.close()

    def get_conversation_messages(self, user_id, conversation_id, limit=100):
        """Return ordered messages for a user-owned conversation."""
        conn = self.get_connection()
        try:
            rows = conn.execute(
                """
                SELECT m.id, m.conversation_id, m.role, m.content, m.urgency, m.mode, m.created_at
                FROM conversation_messages m
                INNER JOIN conversations c ON c.conversation_id = m.conversation_id
                WHERE m.conversation_id = ? AND c.user_id = ?
                ORDER BY m.id ASC
                LIMIT ?
                """,
                (conversation_id, int(user_id), int(limit)),
            ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()

    def delete_conversation(self, user_id, conversation_id):
        """Delete a single user-owned conversation and its messages."""
        conn = self.get_connection()
        try:
            with conn:
                conn.execute(
                    "DELETE FROM conversation_messages WHERE conversation_id = ? AND user_id = ?",
                    (conversation_id, int(user_id)),
                )
                cursor = conn.execute(
                    "DELETE FROM conversations WHERE conversation_id = ? AND user_id = ?",
                    (conversation_id, int(user_id)),
                )
                return cursor.rowcount > 0
        finally:
            conn.close()

    def clear_user_conversations(self, user_id, specialist_id=None):
        """Delete all conversations (or all for a specialist) owned by user_id."""
        conn = self.get_connection()
        uid = int(user_id)
        try:
            with conn:
                if specialist_id:
                    conn.execute(
                        """
                        DELETE FROM conversation_messages
                        WHERE user_id = ? AND conversation_id IN (
                            SELECT conversation_id FROM conversations WHERE user_id = ? AND specialist_id = ?
                        )
                        """,
                        (uid, uid, specialist_id),
                    )
                    conn.execute(
                        "DELETE FROM conversations WHERE user_id = ? AND specialist_id = ?",
                        (uid, specialist_id),
                    )
                else:
                    conn.execute("DELETE FROM conversation_messages WHERE user_id = ?", (uid,))
                    conn.execute("DELETE FROM conversations WHERE user_id = ?", (uid,))
        finally:
            conn.close()

    def save_medical_report(
        self, user_id, report_id, filename, mime_type, file_size,
        stored_path, extracted_text='', summary=''
    ):
        """Persist private medical report metadata for user_id."""
        conn = self.get_connection()
        now = datetime.now(timezone.utc).isoformat()
        try:
            with conn:
                conn.execute(
                    """
                    INSERT INTO medical_reports (
                        report_id, user_id, filename, mime_type, file_size,
                        stored_path, extracted_text, summary, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        report_id, int(user_id), filename, mime_type, int(file_size),
                        stored_path, extracted_text, summary, now,
                    ),
                )
            return {
                'report_id': report_id,
                'filename': filename,
                'mime_type': mime_type,
                'file_size': int(file_size),
                'extracted_text': extracted_text,
                'summary': summary,
                'created_at': now,
            }
        finally:
            conn.close()

    def list_medical_reports(self, user_id, limit=50):
        """Return medical report metadata owned by user_id (without internal stored_path)."""
        conn = self.get_connection()
        try:
            rows = conn.execute(
                """
                SELECT report_id, filename, mime_type, file_size, extracted_text, summary, created_at
                FROM medical_reports
                WHERE user_id = ?
                ORDER BY id DESC
                LIMIT ?
                """,
                (int(user_id), int(limit)),
            ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()

    def get_medical_report(self, user_id, report_id):
        """Return a single user-owned medical report record."""
        conn = self.get_connection()
        try:
            row = conn.execute(
                """
                SELECT report_id, user_id, filename, mime_type, file_size,
                       stored_path, extracted_text, summary, created_at
                FROM medical_reports
                WHERE report_id = ? AND user_id = ?
                """,
                (report_id, int(user_id)),
            ).fetchone()
            return dict(row) if row else None
        finally:
            conn.close()

    def delete_medical_report(self, user_id, report_id):
        """Delete a user-owned medical report row and return its stored_path (or None)."""
        conn = self.get_connection()
        try:
            row = conn.execute(
                "SELECT stored_path FROM medical_reports WHERE report_id = ? AND user_id = ?",
                (report_id, int(user_id)),
            ).fetchone()
            if not row:
                return None
            with conn:
                conn.execute(
                    "DELETE FROM medical_reports WHERE report_id = ? AND user_id = ?",
                    (report_id, int(user_id)),
                )
            return row['stored_path']
        finally:
            conn.close()

    def get_user_predictions(self, user_id, limit=20):
        """Return recent assessments associated with user_id."""
        conn = self.get_connection()
        try:
            rows = conn.execute(
                """
                SELECT record_id, condition_id, condition_title, created_at,
                       risk_score, risk_level, confidence, primary_factor
                FROM predictions
                WHERE user_id = ?
                ORDER BY id DESC
                LIMIT ?
                """,
                (int(user_id), int(limit)),
            ).fetchall()
            return [dict(r) for r in rows]
        finally:
            conn.close()

    def export_user_data(self, user_id):
        """Export user's personal profile, conversations, assessments, and report metadata."""
        uid = int(user_id)
        user = self.get_user_by_id(uid)
        if not user:
            return None
        profile = self.get_user_profile(uid)
        convs = self.list_conversations(uid, limit=200)
        for conv in convs:
            conv['messages'] = self.get_conversation_messages(uid, conv['conversation_id'], limit=500)
        reports = self.list_medical_reports(uid, limit=200)
        assessments = self.get_user_predictions(uid, limit=200)
        return {
            'exported_at': datetime.now(timezone.utc).isoformat(),
            'user': user,
            'profile': profile,
            'conversations': convs,
            'medical_reports': reports,
            'assessments': assessments,
        }

    def get_lockout_remaining(self, scope, identifier, attempt_window_seconds):
        """Return remaining lockout seconds for an email or IP address, or 0 if not locked."""
        if scope == 'registration':
            state = self.get_registration_attempt_state(identifier, attempt_window_seconds)
        else:
            state = self.get_login_attempt_state(scope, identifier, attempt_window_seconds)
        locked_until = state.get('locked_until')
        if not locked_until:
            return 0
        try:
            expiry = datetime.fromisoformat(locked_until)
        except ValueError:
            return 0
        remaining = math.ceil((expiry - datetime.now(timezone.utc)).total_seconds())
        return max(0, remaining)


def _build_default_backend():
    """Select the storage backend: Redis (serverless/persistent) when configured, else SQLite."""
    backend = os.environ.get('HEALTHPULSE_DB_BACKEND', '').strip().lower()
    upstash_url = os.environ.get('UPSTASH_REDIS_REST_URL', '').strip()
    upstash_token = os.environ.get('UPSTASH_REDIS_REST_TOKEN', '').strip()
    if backend == 'redis' or (backend == '' and upstash_url and upstash_token):
        try:
            from redis_store import RedisHealthDatabase
            return RedisHealthDatabase()
        except Exception as exc:  # noqa: BLE001 - fall back to SQLite on misconfig
            print(f'[!] Redis backend unavailable ({exc}); falling back to SQLite.')
    return SQLiteDatabase()


# Default backend instance used by module-level wrapper functions.
db = _build_default_backend()


def init_db():
    """Initialize the SQLite database and create tables if missing."""
    db.init_db()


def save_prediction(
    record_id, condition_id, condition_title, risk_score, risk_level,
    confidence, primary_factor, input_dict, output_dict, user_id=None,
):
    """Persist a screening assessment record and return its record_id."""
    return db.save_prediction(
        record_id, condition_id, condition_title, risk_score, risk_level,
        confidence, primary_factor, input_dict, output_dict, user_id=user_id,
    )


def get_all_predictions(limit=50):
    """Return the most recent assessment summaries ordered newest-first."""
    return db.get_all_predictions(limit=limit)


def delete_prediction(record_id):
    """Delete a single prediction record by record_id; return True if deleted."""
    return db.delete_prediction(record_id)


def clear_all_predictions():
    """Remove all stored assessment records from the database."""
    db.clear_all_predictions()


def get_login_attempt_state(scope, identifier, attempt_window_seconds):
    """Return a non-expired login failure state for an email or IP address."""
    return db.get_login_attempt_state(scope, identifier, attempt_window_seconds)


def record_login_failure(
    scope, identifier, attempt_window_seconds, max_failures, lockout_seconds,
):
    """Increment a login failure counter and apply a lockout after the threshold."""
    return db.record_login_failure(
        scope, identifier, attempt_window_seconds, max_failures, lockout_seconds
    )


def clear_login_failures(scope, identifier):
    """Clear login failure state for an email or IP address."""
    db.clear_login_failures(scope, identifier)


def create_user(full_name, email, password_hash):
    """Create a new user account and return the inserted user dictionary."""
    return db.create_user(full_name, email, password_hash)


def get_user_by_email(email):
    """Fetch a user record by normalized email address, or None if not found."""
    return db.get_user_by_email(email)


def get_user_by_id(user_id):
    """Fetch a user record (without password hash) by primary key id."""
    return db.get_user_by_id(user_id)


def get_registration_attempt_state(identifier, attempt_window_seconds):
    """Return registration attempt state for an email or IP address."""
    return db.get_registration_attempt_state(identifier, attempt_window_seconds)


def record_registration_failure(
    identifier, attempt_window_seconds, max_failures, lockout_seconds,
):
    """Increment a registration failure counter and apply a lockout after the threshold."""
    return db.record_registration_failure(
        identifier, attempt_window_seconds, max_failures, lockout_seconds
    )


def clear_registration_failures(identifier):
    """Clear registration failure state for an email or IP address."""
    db.clear_registration_failures(identifier)


def create_password_reset_token(user_id, token, expires_at):
    """Store a password reset token for a user."""
    db.create_password_reset_token(user_id, token, expires_at)


def consume_password_reset_token(token):
    """Validate and consume a password reset token; return user_id or None."""
    return db.consume_password_reset_token(token)


def change_password(user_id, password_hash):
    """Update a user's password hash."""
    return db.change_password(user_id, password_hash)


def delete_user(user_id):
    """Delete a user account and all associated data."""
    return db.delete_user(user_id)


def get_lockout_remaining(scope, identifier, attempt_window_seconds):
    """Return remaining lockout seconds for an email or IP address, or 0 if not locked."""
    return db.get_lockout_remaining(scope, identifier, attempt_window_seconds)


def get_user_profile(user_id):
    return db.get_user_profile(user_id)


def upsert_user_profile(user_id, profile):
    return db.upsert_user_profile(user_id, profile)


def create_conversation(user_id, specialist_id, title='New Consultation'):
    return db.create_conversation(user_id, specialist_id, title=title)


def list_conversations(user_id, specialist_id=None, limit=50):
    return db.list_conversations(user_id, specialist_id=specialist_id, limit=limit)


def get_conversation(user_id, conversation_id):
    return db.get_conversation(user_id, conversation_id)


def add_conversation_message(user_id, conversation_id, role, content, urgency=None, mode=None, new_title=None):
    return db.add_conversation_message(
        user_id, conversation_id, role, content, urgency=urgency, mode=mode, new_title=new_title
    )


def get_conversation_messages(user_id, conversation_id, limit=100):
    return db.get_conversation_messages(user_id, conversation_id, limit=limit)


def delete_conversation(user_id, conversation_id):
    return db.delete_conversation(user_id, conversation_id)


def clear_user_conversations(user_id, specialist_id=None):
    db.clear_user_conversations(user_id, specialist_id=specialist_id)


def save_medical_report(user_id, report_id, filename, mime_type, file_size, stored_path, extracted_text='', summary=''):
    return db.save_medical_report(
        user_id, report_id, filename, mime_type, file_size, stored_path,
        extracted_text=extracted_text, summary=summary
    )


def list_medical_reports(user_id, limit=50):
    return db.list_medical_reports(user_id, limit=limit)


def get_medical_report(user_id, report_id):
    return db.get_medical_report(user_id, report_id)


def delete_medical_report(user_id, report_id):
    return db.delete_medical_report(user_id, report_id)


def get_user_predictions(user_id, limit=20):
    return db.get_user_predictions(user_id, limit=limit)


def export_user_data(user_id):
    return db.export_user_data(user_id)
