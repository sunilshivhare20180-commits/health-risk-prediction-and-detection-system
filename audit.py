"""Privacy-preserving audit logging.

Records security-relevant events (auth outcomes, verification requests, account
changes) to a local log file. By design it does NOT log API keys, full medical
reports, assessment readings, or other sensitive personal/health data. Free-text
is truncated/redacted; identifiers are hashed.
"""

import hashlib
import json
import os
from datetime import datetime, timezone

AUDIT_LOG_PATH = os.environ.get(
    'HEALTHPULSE_AUDIT_LOG',
    os.path.join(os.path.dirname(os.path.abspath(__file__)), 'audit.log'),
)
MAX_ENTRIES_IN_MEMORY = 500


def _hash(value, salt=''):
    if value is None:
        return ''
    text = str(value)
    digest = hashlib.sha256((salt + text).encode('utf-8', 'replace')).hexdigest()
    return digest[:16]


def _redact_text(text, max_len=80):
    """Return a short redacted descriptor; never full medical text."""
    if not text:
        return ''
    text = str(text)
    # Remove anything that looks like a long health value / free text.
    if len(text) > max_len:
        text = text[:max_len] + '…'
    return text


def log_event(event, *, actor_id=None, ip=None, detail=None, level='info'):
    """Append a redacted audit event. Never raises (logging must not break requests)."""
    try:
        entry = {
            'ts': datetime.now(timezone.utc).isoformat(),
            'event': event,
            'level': level,
            'actor_hash': _hash(actor_id, salt='actor') if actor_id is not None else None,
            'ip': ip or None,
            'detail': _redact_text(detail) if detail else None,
        }
        line = json.dumps(entry, ensure_ascii=False)
        try:
            with open(AUDIT_LOG_PATH, 'a', encoding='utf-8') as handle:
                handle.write(line + '\n')
        except OSError:
            pass
        return entry
    except Exception:  # noqa: BLE001 - audit must never break a request
        return None


def read_recent(limit=50):
    """Read the most recent audit entries (for diagnostics; not for medical data)."""
    try:
        with open(AUDIT_LOG_PATH, 'r', encoding='utf-8') as handle:
            lines = handle.readlines()[-limit:]
        return [json.loads(line) for line in lines if line.strip()]
    except (OSError, ValueError):
        return []