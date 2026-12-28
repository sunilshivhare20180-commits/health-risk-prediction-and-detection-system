"""Simple, dependency-free request rate limiting (per identifier/IP).

Used to cap brute-force / abuse on endpoints that are not login-locked
(e.g. /api/verify-response, login, register). In-memory only; suitable for a
single-process demo. For multi-worker production, use a shared store.
"""

import time
from collections import defaultdict, deque


class RateLimiter:
    def __init__(self, window_seconds=60, max_requests=20):
        self.window_seconds = window_seconds
        self.max_requests = max_requests
        self._buckets = defaultdict(deque)

    def check(self, identifier):
        """Return (allowed, retry_after_seconds)."""
        now = time.monotonic()
        bucket = self._buckets[identifier]
        while bucket and now - bucket[0] >= self.window_seconds:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            retry_after = max(1, int(self.window_seconds - (now - bucket[0])) + 1)
            return False, retry_after
        bucket.append(now)
        return True, 0


# Default limiters (configurable via env where useful).
_verify_limiter = RateLimiter(window_seconds=60, max_requests=30)
_login_limiter = RateLimiter(window_seconds=60, max_requests=20)
_register_limiter = RateLimiter(window_seconds=60, max_requests=10)


def client_identifier(request):
    """Best-effort client identifier for rate limiting (IP)."""
    return request.remote_addr or 'unknown'


def allow_verify(request):
    return _verify_limiter.check(client_identifier(request))


def allow_login(request):
    return _login_limiter.check(client_identifier(request))


def allow_register(request):
    return _register_limiter.check(client_identifier(request))