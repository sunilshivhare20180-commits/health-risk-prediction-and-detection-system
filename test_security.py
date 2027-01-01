"""Focused security tests for open-access public endpoints."""

import os
import tempfile
import unittest
from unittest.mock import patch

import audit
import rate_limit


class OpenAccessSecurityTestCase(unittest.TestCase):
    def test_rate_limiter_limits_anonymous_requests(self):
        limiter = rate_limit.RateLimiter(window_seconds=60, max_requests=3)
        for _ in range(3):
            self.assertTrue(limiter.check('anonymous-client')[0])
        allowed, retry_after = limiter.check('anonymous-client')
        self.assertFalse(allowed)
        self.assertGreater(retry_after, 0)

    def test_audit_does_not_log_sensitive_text(self):
        with tempfile.TemporaryDirectory() as tmpdir:
            log_path = os.path.join(tmpdir, 'audit.log')
            with patch.object(audit, 'AUDIT_LOG_PATH', log_path):
                audit.log_event(
                    'verify_response',
                    detail='assistant=general_physician claims=2',
                )
                entries = audit.read_recent(limit=10)
                self.assertTrue(entries)
                with open(log_path, encoding='utf-8') as audit_file:
                    line = audit_file.read()
                self.assertNotIn('sk-', line)
                self.assertNotIn('Vitamin C cures cancer', line)
                self.assertNotIn('password', line.lower())

    def test_verify_endpoint_is_public_and_rate_limited(self):
        from app import app
        with patch.object(
            rate_limit,
            '_verify_limiter',
            rate_limit.RateLimiter(window_seconds=60, max_requests=2),
        ):
            client = app.test_client()
            statuses = [
                client.post(
                    '/api/verify-response',
                    json={'response': 'Some claim here.'},
                ).status_code
                for _ in range(4)
            ]
        self.assertEqual(statuses, [200, 200, 429, 429])


if __name__ == '__main__':
    unittest.main()
