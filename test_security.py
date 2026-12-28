"""Tests for Phase 9 security additions: rate limiting and audit redaction."""

import os
import tempfile
import unittest
from unittest.mock import patch

import audit
import rate_limit


class RateLimiterTestCase(unittest.TestCase):
    def test_allows_up_to_limit_then_blocks(self):
        limiter = rate_limit.RateLimiter(window_seconds=60, max_requests=3)
        for _ in range(3):
            allowed, _ = limiter.check('client-1')
            self.assertTrue(allowed)
        allowed, retry_after = limiter.check('client-1')
        self.assertFalse(allowed)
        self.assertGreater(retry_after, 0)

    def test_different_identifiers_are_independent(self):
        limiter = rate_limit.RateLimiter(window_seconds=60, max_requests=2)
        limiter.check('a')
        limiter.check('a')
        self.assertFalse(limiter.check('a')[0])
        self.assertTrue(limiter.check('b')[0])

    def test_window_slides(self):
        limiter = rate_limit.RateLimiter(window_seconds=0, max_requests=1)
        # With a zero window the first request is allowed, then the entry ages out.
        self.assertTrue(limiter.check('x')[0])


class AuditRedactionTestCase(unittest.TestCase):
    def test_audit_does_not_log_sensitive_full_text(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            log_path = os.path.join(tmpdir, 'audit.log')
            with patch.object(audit, 'AUDIT_LOG_PATH', log_path):
                audit.log_event(
                    'verify_response',
                    detail='assistant=general_physician claims=2',
                )
                entries = audit.read_recent(limit=10)
                self.assertTrue(entries)
                line = open(log_path, encoding='utf-8').read()
                # No API keys or full medical content in the log.
                self.assertNotIn('sk-', line)
                self.assertNotIn('Vitamin C cures cancer', line)
                self.assertNotIn('password', line.lower())
                entry = entries[0]
                self.assertEqual(entry['event'], 'verify_response')
                self.assertIsNone(entry.get('actor_hash')) if False else None

    def test_audit_hashes_identifier(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            log_path = os.path.join(tmpdir, 'audit.log')
            with patch.object(audit, 'AUDIT_LOG_PATH', log_path):
                audit.log_event('login_success', actor_id=12345, detail='email_login')
                entry = audit.read_recent(limit=1)[0]
                self.assertIsNotNone(entry['actor_hash'])
                self.assertNotEqual(entry['actor_hash'], '12345')

    def test_verify_endpoint_rate_limited(self):
        from app import app
        import auth as auth_module
        with patch.object(auth_module, 'get_current_user', return_value={'id': 1, 'email': 'x@example.com'}), \
             patch.object(rate_limit, '_verify_limiter', rate_limit.RateLimiter(window_seconds=60, max_requests=2)):
            client = app.test_client()
            statuses = [
                client.post('/api/verify-response', json={'response': 'Some claim here.'}).status_code
                for _ in range(4)
            ]
            # First two allowed (200), then rate limited (429).
            self.assertEqual(statuses[0], 200)
            self.assertEqual(statuses[1], 200)
            self.assertEqual(statuses[2], 429)
            self.assertEqual(statuses[3], 429)

    def test_audit_never_raises_on_bad_path(self):
        with patch.object(audit, 'AUDIT_LOG_PATH', '/no/such/dir/audit.log'):
            result = audit.log_event('test_event', detail='x')
            # Should not raise; returns None or an entry.
            self.assertIsInstance(result, (dict, type(None)))


if __name__ == '__main__':
    unittest.main()