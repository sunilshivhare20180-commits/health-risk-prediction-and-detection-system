"""Simple, dependency-free request rate limiting (per identifier/IP).

Used to cap abuse on public endpoints
(e.g. /api/verify-response). In-memory only; suitable for a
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


def client_identifier(request):
    """Best-effort client identifier for rate limiting (IP)."""
    return request.remote_addr or 'unknown'


def allow_verify(request):
    return _verify_limiter.check(client_identifier(request))