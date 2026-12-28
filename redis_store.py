"""Serverless-persistent HealthDatabase implementation (Upstash Redis / REST).

On Vercel the filesystem is ephemeral, so a local SQLite file cannot reliably
hold user accounts. This backend stores all entities as JSON in a Redis-compatible
key/value store reached over HTTP (Upstash Redis REST), which is stateless and
shared across serverless invocations.

Configuration (environment variables, server-side):
  HEALTHPULSE_DB_BACKEND=redis       # select this backend
  UPSTASH_REDIS_REST_URL             # Upstash REST URL
  UPSTASH_REDIS_REST_TOKEN           # Upstash REST token

If neither is set, the module falls back to SQLite (local/dev).

An InMemoryRedis client is provided for tests so the full backend can be
exercised without external credentials.
"""

import json
import os
import uuid
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

import urllib.request

from database import HealthDatabase

_TIMEZONE = timezone.utc


def _now():
    return datetime.now(_TIMEZONE)


def _iso(dt):
    return dt.isoformat()


def _parse(value, default=None):
    if value is None:
        return default
    if isinstance(value, (dict, list, int, float, bool)):
        return value
    try:
        return json.loads(value)
    except (ValueError, TypeError):
        return default


class UpstashRedis:
    """Minimal Upstash Redis REST client (HTTP, no external SDK)."""

    def __init__(self, url, token):
        self.url = url.rstrip('/')
        self.token = token

    def _command(self, *args):
        payload = {'command': list(args)}
        request = urllib.request.Request(
            self.url,
            data=json.dumps(payload).encode('utf-8'),
            headers={
                'Content-Type': 'application/json',
                'Authorization': f'Bearer {self.token}',
            },
            method='POST',
        )
        with urllib.request.urlopen(request, timeout=10) as response:
            body = json.loads(response.read().decode('utf-8'))
        if 'error' in body:
            raise RuntimeError(f"Redis error: {body['error']}")
        return body.get('result')

    def get(self, key):
        return self._command('GET', key)

    def set(self, key, value):
        return self._command('SET', key, value)

    def setex(self, key, seconds, value):
        return self._command('SETEX', key, int(seconds), value)

    def delete(self, *keys):
        if not keys:
            return 0
        return self._command('DEL', *keys)

    def exists(self, key):
        return self._command('EXISTS', key)

    def hset(self, key, mapping):
        flat = []
        for k, v in mapping.items():
            flat.extend([k, v])
        return self._command('HSET', key, *flat)

    def hgetall(self, key):
        result = self._command('HGETALL', key) or []
        return dict(zip(result[::2], result[1::2]))


class InMemoryRedis:
    """Deterministic in-memory stand-in for Upstash (tests / offline demos)."""

    def __init__(self):
        self._data = {}

    def get(self, key):
        return self._data.get(key)

    def set(self, key, value):
        self._data[key] = value
        return 'OK'

    def setex(self, key, seconds, value):
        self._data[key] = value
        return 'OK'

    def delete(self, *keys):
        removed = 0
        for key in keys:
            if self._data.pop(key, None) is not None:
                removed += 1
        return removed

    def exists(self, key):
        return 1 if key in self._data else 0

    def hset(self, key, mapping):
        bucket = self._data.setdefault(key, {})
        for i in range(0, len(mapping) * 2, 2):
            bucket[mapping[list(mapping)[i // 2]]] = list(mapping.values())[i // 2]
        return len(mapping)

    def hgetall(self, key):
        return dict(self._data.get(key, {}))


class RedisHealthDatabase(HealthDatabase):
    """HealthDatabase backed by Redis (JSON values), serverless-friendly."""

    ENTITY_PREFIX = 'hp'

    def __init__(self, client=None):
        if client is not None:
            self.client = client
        else:
            url = os.environ.get('UPSTASH_REDIS_REST_URL', '').strip()
            token = os.environ.get('UPSTASH_REDIS_REST_TOKEN', '').strip()
            if url and token:
                self.client = UpstashRedis(url, token)
            else:
                self.client = InMemoryRedis()

    # ---- generic helpers -------------------------------------------------
    def _k(self, entity, ident):
        return f'{self.ENTITY_PREFIX}:{entity}:{ident}'

    def _get_json(self, entity, ident, default=None):
        raw = self.client.get(self._k(entity, ident))
        return _parse(raw, default)

    def _set_json(self, entity, ident, value):
        self.client.set(self._k(entity, ident), json.dumps(value, default=str))

    def _all(self, entity):
        # Redis REST has no generic SCAN here; maintain an index set per entity.
        index_key = f'{self.ENTITY_PREFIX}:{entity}:index'
        # We don't have SMEMBERS in the minimal client; store id list as a JSON value.
        raw = self.client.get(index_key)
        ids = _parse(raw, []) or []
        return ids

    def _index_add(self, entity, ident):
        index_key = f'{self.ENTITY_PREFIX}:{entity}:index'
        raw = self.client.get(index_key)
        ids = _parse(raw, []) or []
        if ident not in ids:
            ids.append(ident)
            self.client.set(index_key, json.dumps(ids))

    def init_db(self):
        # Redis is schemaless; nothing to initialize.
        return None

    # ---- predictions -----------------------------------------------------
    def save_prediction(self, record_id, condition_id, condition_title, risk_score,
                        risk_level, confidence, primary_factor, input_dict, output_dict,
                        user_id=None):
        record = {
            'record_id': record_id,
            'condition_id': condition_id,
            'condition_title': condition_title,
            'created_at': _now().isoformat(timespec='seconds'),
            'risk_score': risk_score,
            'risk_level': risk_level,
            'confidence': confidence,
            'primary_factor': primary_factor,
            'input_data': input_dict,
            'output_data': output_dict,
            'user_id': int(user_id) if user_id is not None else None,
        }
        self._set_json('prediction', record_id, record)
        self._index_add('prediction', record_id)
        return record_id

    def get_all_predictions(self, limit=50):
        ids = self._all('prediction')[-int(limit):]
        out = []
        for rid in reversed(ids):
            rec = self._get_json('prediction', rid)
            if rec:
                out.append({
                    'record_id': rec.get('record_id'),
                    'condition_id': rec.get('condition_id'),
                    'condition_title': rec.get('condition_title'),
                    'created_at': rec.get('created_at'),
                    'risk_score': rec.get('risk_score'),
                    'risk_level': rec.get('risk_level'),
                    'confidence': rec.get('confidence'),
                    'primary_factor': rec.get('primary_factor'),
                })
        return out

    def delete_prediction(self, record_id):
        return self.client.delete(self._k('prediction', record_id)) == 1

    def clear_all_predictions(self):
        for rid in self._all('prediction'):
            self.client.delete(self._k('prediction', rid))
        self.client.set(f'{self.ENTITY_PREFIX}:prediction:index', json.dumps([]))

    def get_user_predictions(self, user_id, limit=20):
        ids = self._all('prediction')[-int(limit):]
        out = []
        for rec in reversed([self._get_json('prediction', rid) for rid in ids]):
            if rec and rec.get('user_id') == int(user_id):
                out.append({
                    'record_id': rec.get('record_id'),
                    'condition_id': rec.get('condition_id'),
                    'condition_title': rec.get('condition_title'),
                    'created_at': rec.get('created_at'),
                    'risk_score': rec.get('risk_score'),
                    'risk_level': rec.get('risk_level'),
                    'confidence': rec.get('confidence'),
                    'primary_factor': rec.get('primary_factor'),
                })
        return out

    # ---- login / registration attempts (lockouts) -------------------------
    @staticmethod
    def _iso_to_dt(value):
        """Coerce an ISO-8601 string (or datetime) to an aware datetime, or None."""
        if value is None:
            return None
        if isinstance(value, datetime):
            return value if value.tzinfo else value.replace(tzinfo=_TIMEZONE)
        try:
            parsed = datetime.fromisoformat(str(value))
        except (ValueError, TypeError):
            return None
        return parsed if parsed.tzinfo else parsed.replace(tzinfo=_TIMEZONE)

    def _get_attempt(self, kind, identifier):
        return self._get_json(kind, identifier, {'failure_count': 0, 'first_failure_at': None, 'locked_until': None})

    def _set_attempt(self, kind, identifier, failure_count, first_failure, locked_until):
        self._set_json(kind, identifier, {
            'failure_count': failure_count,
            'first_failure_at': _iso(first_failure),
            'locked_until': _iso(locked_until) if locked_until else None,
        })

    def get_login_attempt_state(self, scope, identifier, attempt_window_seconds):
        state = self._get_attempt('login_attempt', f'{scope}:{identifier}')
        now = _now()
        locked_until = self._iso_to_dt(state.get('locked_until'))
        if locked_until and locked_until > now:
            return {'failure_count': int(state.get('failure_count', 0)), 'locked_until': locked_until.isoformat()}
        first = self._iso_to_dt(state.get('first_failure_at'))
        if first and (now - first).total_seconds() >= attempt_window_seconds:
            self.client.delete(self._k('login_attempt', f'{scope}:{identifier}'))
            return {'failure_count': 0, 'locked_until': None}
        return {'failure_count': int(state.get('failure_count', 0)), 'locked_until': None}

    def record_login_failure(self, scope, identifier, attempt_window_seconds, max_failures, lockout_seconds):
        kind = 'login_attempt'
        key = f'{scope}:{identifier}'
        state = self._get_attempt(kind, key)
        now = _now()
        locked_until = self._iso_to_dt(state.get('locked_until'))
        first = self._iso_to_dt(state.get('first_failure_at')) or now
        failure_count = int(state.get('failure_count', 0))
        if locked_until and locked_until > now:
            return {'failure_count': failure_count, 'locked_until': locked_until.isoformat()}
        if (now - first).total_seconds() >= attempt_window_seconds:
            failure_count = 0
            first = now
        failure_count += 1
        if failure_count >= max_failures:
            locked_until = now + timedelta(seconds=lockout_seconds)
        self._set_attempt(kind, key, failure_count, first, locked_until)
        return {'failure_count': failure_count, 'locked_until': locked_until.isoformat() if locked_until else None}

    def clear_login_failures(self, scope, identifier):
        self.client.delete(self._k('login_attempt', f'{scope}:{identifier}'))

    def get_lockout_remaining(self, scope, identifier, attempt_window_seconds):
        state = self._get_attempt('login_attempt', f'{scope}:{identifier}')
        locked_until = self._iso_to_dt(state.get('locked_until'))
        if not locked_until:
            return 0
        remaining = (locked_until - _now()).total_seconds()
        return max(0, int(remaining))

    def get_registration_attempt_state(self, identifier, attempt_window_seconds):
        return self.get_login_attempt_state('registration', identifier, attempt_window_seconds)

    def record_registration_failure(self, identifier, attempt_window_seconds, max_failures, lockout_seconds):
        return self.record_login_failure('registration', identifier, attempt_window_seconds, max_failures, lockout_seconds)

    def clear_registration_failures(self, identifier):
        self.clear_login_failures('registration', identifier)

    # ---- users -----------------------------------------------------------
    def create_user(self, full_name, email, password_hash):
        # Reuse an integer id via a counter key.
        counter_key = f'{self.ENTITY_PREFIX}:users:seq'
        raw = self.client.get(counter_key)
        new_id = (int(_parse(raw, 0) or 0)) + 1
        self.client.set(counter_key, new_id)
        normalized = self.normalize_email(email)
        if self.get_user_by_email(normalized):
            # Mirror SQLite IntegrityError surface: raise a duplicate error.
            raise ValueError('User already exists')
        user = {
            'id': new_id,
            'full_name': full_name.strip(),
            'email': normalized,
            'password_hash': password_hash,
            'created_at': _now().isoformat(timespec='seconds'),
        }
        self._set_json('user', str(new_id), user)
        # email -> numeric id mapping stored as a plain string (no JSON quotes)
        self.client.set(self._k('user_email', normalized), str(new_id))
        self._index_add('user', str(new_id))
        return {'id': new_id, 'full_name': user['full_name'], 'email': normalized, 'created_at': user['created_at']}

    def get_user_by_email(self, email):
        uid = self.client.get(self._k('user_email', self.normalize_email(email)))
        if uid is None:
            return None
        # uid may be a plain id string or a JSON value; normalize to a clean id.
        uid_str = str(_parse(uid, None) if not isinstance(uid, str) else uid).strip('"')
        user = self._get_json('user', uid_str)
        if not user:
            return None
        return user  # includes password_hash, matching SQLite

    def get_user_by_id(self, user_id):
        user = self._get_json('user', str(int(user_id)))
        if not user:
            return None
        # Exclude the password hash (matches SQLite behaviour).
        return {
            'id': user['id'],
            'full_name': user['full_name'],
            'email': user['email'],
            'created_at': user['created_at'],
        }

    def change_password(self, user_id, password_hash):
        user = self._get_json('user', str(int(user_id)))
        if not user:
            return False
        user['password_hash'] = password_hash
        self._set_json('user', str(int(user_id)), user)
        return True

    def delete_user(self, user_id):
        uid = int(user_id)
        user = self._get_json('user', str(uid))
        if not user:
            return False
        normalized = user.get('email')
        # Remove associated data (best-effort, mirroring SQLite cascade).
        for entity in ('conversation', 'message', 'medical_report', 'profile', 'prediction', 'password_reset'):
            for ident in self._all(entity):
                obj = self._get_json(entity, ident)
                if obj and str(obj.get('user_id', obj.get('owner_id', ''))) == str(uid):
                    self.client.delete(self._k(entity, ident))
        if normalized:
            self.client.delete(self._k('user_email', normalized))
        self.client.delete(self._k('user', str(uid)))
        if uid in self._all('user'):
            self.client.set(f'{self.ENTITY_PREFIX}:user:index', json.dumps([i for i in self._all('user') if i != str(uid)]))
        return True

    # ---- password reset tokens -------------------------------------------
    def create_password_reset_token(self, user_id, token, expires_at):
        key = f'{self.ENTITY_PREFIX}:reset:{token}'
        self.client.set(key, json.dumps({'user_id': int(user_id), 'expires_at': expires_at, 'used_at': None}))
        # Track tokens per user for cleanup.
        index_key = f'{self.ENTITY_PREFIX}:reset:index:{int(user_id)}'
        raw = self.client.get(index_key)
        tokens = _parse(raw, []) or []
        if token not in tokens:
            tokens.append(token)
            self.client.set(index_key, json.dumps(tokens))

    def consume_password_reset_token(self, token):
        key = f'{self.ENTITY_PREFIX}:reset:{token}'
        raw = self.client.get(key)
        if raw is None:
            return None
        data = _parse(raw, {})
        if data.get('used_at'):
            return None
        expires = self._iso_to_dt(data.get('expires_at'))
        if expires and expires <= _now():
            return None
        self.client.set(key, json.dumps({**data, 'used_at': _now().isoformat()}))
        return int(data['user_id'])

    # ---- profiles / conversations / reports -------------------------------
    def _profile_defaults(self, user_id):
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

    def get_user_profile(self, user_id):
        profile = self._get_json('profile', str(int(user_id)))
        if not profile:
            return self._profile_defaults(user_id)
        profile['save_conversations'] = bool(profile.get('save_conversations', True))
        return profile

    def upsert_user_profile(self, user_id, profile):
        uid = int(user_id)
        now = _now().isoformat()
        data = {
            'user_id': uid,
            'age_group': str(profile.get('ageGroup', '') or '')[:50],
            'sex': str(profile.get('sex', '') or '')[:30],
            'allergies': str(profile.get('allergies', '') or '')[:300],
            'dietary_preference': str(profile.get('dietaryPreference', '') or '')[:80],
            'save_conversations': 1 if profile.get('saveConversations', True) else 0,
            'preferred_voice': str(profile.get('preferredVoice', '') or '')[:120],
            'updated_at': now,
        }
        self._set_json('profile', str(uid), data)
        return self.get_user_profile(uid)

    def create_conversation(self, user_id, specialist_id, title='New Consultation'):
        conv_id = f"CONV-{uuid.uuid4().hex[:12]}"
        now = _now().isoformat()
        conversation = {
            'conversation_id': conv_id,
            'user_id': int(user_id),
            'specialist_id': specialist_id,
            'title': (title or 'New Consultation').strip()[:120],
            'urgency': 'routine',
            'created_at': now,
            'updated_at': now,
            'messages': [],
        }
        self._set_json('conversation', conv_id, conversation)
        self._index_add('conversation', conv_id)
        return {k: conversation[k] for k in (
            'conversation_id', 'user_id', 'specialist_id', 'title', 'urgency', 'created_at', 'updated_at'
        )}

    def _conversation_messages(self, conversation):
        return conversation.get('messages', [])

    def list_conversations(self, user_id, specialist_id=None, limit=50):
        uid = int(user_id)
        result = []
        for conv_id in self._all('conversation'):
            conv = self._get_json('conversation', conv_id)
            if not conv or conv.get('user_id') != uid:
                continue
            if specialist_id and conv.get('specialist_id') != specialist_id:
                continue
            result.append({
                'conversation_id': conv['conversation_id'],
                'specialist_id': conv.get('specialist_id'),
                'title': conv.get('title'),
                'urgency': conv.get('urgency'),
                'created_at': conv.get('created_at'),
                'updated_at': conv.get('updated_at'),
                'message_count': len(conv.get('messages', [])),
            })
        result.sort(key=lambda c: c.get('updated_at') or '', reverse=True)
        return result[:int(limit)]

    def get_conversation(self, user_id, conversation_id):
        conv = self._get_json('conversation', str(conversation_id))
        if not conv or conv.get('user_id') != int(user_id):
            return None
        return conv

    def get_conversation_messages(self, user_id, conversation_id, limit=100):
        conv = self._get_json('conversation', str(conversation_id))
        if not conv or conv.get('user_id') != int(user_id):
            return []
        messages = conv.get('messages', [])[-int(limit):]
        return [dict(m) for m in messages]

    def add_conversation_message(self, user_id, conversation_id, role, content, urgency='routine', mode='chat'):
        conv = self._get_json('conversation', str(conversation_id))
        if not conv or conv.get('user_id') != int(user_id):
            return None
        message = {
            'id': f"M-{uuid.uuid4().hex[:12]}",
            'conversation_id': conversation_id,
            'user_id': int(user_id),
            'role': role,
            'content': content,
            'urgency': urgency,
            'mode': mode,
            'created_at': _now().isoformat(),
        }
        conv.setdefault('messages', []).append(message)
        conv['updated_at'] = message['created_at']
        self._set_json('conversation', str(conversation_id), conv)
        return message

    def create_conversation_message(self, *args, **kwargs):  # alias tolerant of call sites
        return self.add_conversation_message(*args, **kwargs)

    def list_medical_reports(self, user_id, limit=20):
        uid = int(user_id)
        out = []
        for report_id in self._all('medical_report'):
            rec = self._get_json('medical_report', report_id)
            if rec and rec.get('user_id') == uid:
                out.append(rec)
        out.sort(key=lambda r: r.get('created_at') or '', reverse=True)
        return out[:int(limit)]

    def get_medical_report(self, user_id, report_id):
        rec = self._get_json('medical_report', str(report_id))
        if not rec or rec.get('user_id') != int(user_id):
            return None
        return rec

    def save_medical_report(self, user_id, report_id, filename, mime_type, file_size,
                            stored_path, extracted_text='', summary=''):
        report = {
            'report_id': report_id,
            'user_id': int(user_id),
            'filename': filename,
            'mime_type': mime_type,
            'file_size': file_size,
            'stored_path': stored_path,
            'extracted_text': extracted_text,
            'summary': summary,
            'created_at': _now().isoformat(),
        }
        self._set_json('medical_report', str(report_id), report)
        self._index_add('medical_report', str(report_id))
        return report_id

    def delete_medical_report(self, user_id, report_id):
        rec = self._get_json('medical_report', str(report_id))
        if not rec or rec.get('user_id') != int(user_id):
            return False
        return self.client.delete(self._k('medical_report', str(report_id))) == 1

    def clear_user_conversations(self, user_id):
        uid = int(user_id)
        for conv_id in self._all('conversation'):
            conv = self._get_json('conversation', conv_id)
            if conv and conv.get('user_id') == uid:
                self.client.delete(self._k('conversation', conv_id))
        return True

    def delete_conversation(self, user_id, conversation_id):
        conv = self._get_json('conversation', str(conversation_id))
        if not conv or conv.get('user_id') != int(user_id):
            return False
        return self.client.delete(self._k('conversation', str(conversation_id))) == 1

    def export_user_data(self, user_id):
        uid = int(user_id)
        user = self.get_user_by_id(uid)
        if not user:
            return None
        profile = self.get_user_profile(uid)
        convs = self.list_conversations(uid, limit=200)
        for conv in convs:
            conv['messages'] = self.get_conversation_messages(uid, conv['conversation_id'], limit=500)
        reports = self.list_medical_reports(uid, limit=200)
        predictions = self.get_user_predictions(uid, limit=200)
        return {
            'profile': profile,
            'conversations': convs,
            'medicalReports': reports,
            'predictions': predictions,
            'user': user,
        }