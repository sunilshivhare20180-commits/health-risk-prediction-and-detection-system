"""
Minimal Redis persistence backend for open-access prediction history.
"""

import json
import os
import urllib.request
from datetime import datetime
from urllib.parse import quote


class InMemoryRedis:
    def __init__(self):
        self._values = {}
        self._lists = {}

    def get(self, key):
        return self._values.get(key)

    def set(self, key, value):
        self._values[key] = value
        return True

    def delete(self, key):
        removed = self._values.pop(key, None) is not None
        removed = self._lists.pop(key, None) is not None or removed
        return int(removed)

    def lpush(self, key, value):
        self._lists.setdefault(key, []).insert(0, value)

    def lrange(self, key, start, end):
        values = self._lists.setdefault(key, [])
        if end == -1:
            return values[start:]
        return values[start:end + 1]

    def llen(self, key):
        return len(self._lists.setdefault(key, []))


class _RedisRestClient:
    def __init__(self, url, token):
        self.url = url.rstrip('/')
        self.token = token

    def _command(self, command, *args):
        encoded_args = [quote(str(arg), safe='') for arg in args]
        url = '/'.join([self.url, quote(str(command), safe='')] + encoded_args)
        req = urllib.request.Request(
            url,
            headers={'Authorization': f'Bearer {self.token}'},
        )
        with urllib.request.urlopen(req, timeout=10) as response:
            payload = json.loads(response.read().decode('utf-8'))
        if 'error' in payload:
            raise RuntimeError(payload['error'])
        return payload.get('result')

    def get(self, key):
        return self._command('GET', key)

    def set(self, key, value):
        return self._command('SET', key, value)

    def delete(self, key):
        return self._command('DEL', key)

    def lpush(self, key, value):
        return self._command('LPUSH', key, value)

    def lrange(self, key, start, end):
        return self._command('LRANGE', key, start, end)


class RedisHealthDatabase:
    def __init__(self, client=None):
        if client is not None:
            self.client = client
            return
        url = os.environ.get('UPSTASH_REDIS_REST_URL', '').strip()
        token = os.environ.get('UPSTASH_REDIS_REST_TOKEN', '').strip()
        if not url or not token:
            raise RuntimeError('Redis configuration is incomplete.')
        self.client = _RedisRestClient(url, token)

    def init_db(self):
        return None

    def save_prediction(
        self, record_id, condition_id, condition_title, risk_score,
        risk_level, confidence, primary_factor, input_dict, output_dict,
    ):
        record = {
            'record_id': record_id,
            'condition_id': condition_id,
            'condition_title': condition_title,
            'created_at': datetime.now().strftime('%b %d, %Y - %I:%M %p'),
            'risk_score': int(risk_score),
            'risk_level': risk_level,
            'confidence': float(confidence),
            'primary_factor': primary_factor,
        }
        self.client.lpush('hp:predictions', json.dumps(record, default=str))
        return record_id

    def get_all_predictions(self, limit=50):
        raw_records = self.client.lrange('hp:predictions', 0, max(limit - 1, 0))
        records = []
        for raw in raw_records or []:
            try:
                records.append(json.loads(raw))
            except (TypeError, json.JSONDecodeError):
                continue
        return records[:limit]

    def delete_prediction(self, record_id):
        records = self.get_all_predictions(limit=10000)
        if not any(record.get('record_id') == record_id for record in records):
            return False
        self.client.delete('hp:predictions')
        for record in reversed(records):
            if record.get('record_id') != record_id:
                self.client.lpush('hp:predictions', json.dumps(record, default=str))
        return True

    def clear_all_predictions(self):
        self.client.delete('hp:predictions')
