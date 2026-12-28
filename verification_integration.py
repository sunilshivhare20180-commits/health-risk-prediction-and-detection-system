"""Integrate the verification engine with AI Doctor / AI Therapist replies.

Phase 6:
- Runs claim-level verification on informational responses before display.
- Never labels an AI response as verified when verification is unavailable;
  returns an explicit 'verification_unavailable' status instead.
- Keeps empathy/subjective language out of factual-claim verification (the
  deterministic extractor already filters it; LLM path preserves it as non-factual).
- Preserves crisis/professional-support safeguards by not overriding safety
  overrides (those are handled before generation).
"""

from typing import Any, Dict, Optional

from verification_engine import verify_response


def _build_context(user_message: str, extra_context: Optional[str]) -> Optional[str]:
    parts = []
    if extra_context and extra_context.strip():
        parts.append(extra_context.strip())
    if user_message and user_message.strip():
        parts.append(f"User question/context: {user_message.strip()}")
    return '\n\n'.join(parts) if parts else None


def verify_reply(
    reply: str,
    specialist_id: str,
    user_message: str,
    extra_context: Optional[str] = None,
    question: Optional[str] = None,
) -> Dict[str, Any]:
    """Return a verification annotation for a reply.

    Never raises. On any failure returns status 'verification_unavailable' so the
    caller can display a warning and preserve uncertainty rather than claiming
    the response was verified.
    """
    if not reply or not reply.strip():
        return {
            'status': 'verification_unavailable',
            'reason': 'empty_reply',
            'summary': 'Verification could not run because the response is empty.',
        }

    # Empathy-only / mental wellness: verify factual informational claims only.
    # The extractor already excludes empathy/filler, so verification is safe to run
    # for informational content; if no claims are found, status is 'no_factual_claims'.
    try:
        result = verify_response(
            response=reply,
            question=question or user_message,
            assistant_type=specialist_id,
            relevant_context=_build_context(user_message, extra_context),
        )
        data = result.to_dict()
        claims = data.get('extractedClaims', [])
        verdicts = data.get('verificationVerdicts', [])
        factual = [v for v in verdicts if v.get('claimId')]
        statuses = [v.get('status') for v in factual]
        unverified = [v for v in factual if v.get('status') != 'SUPPORTED']
        return {
            'status': 'verified' if factual and not unverified else (
                'partial' if factual else 'no_factual_claims'
            ),
            'reason': 'ok',
            'summary': (
                f"{len(factual)} factual claim(s) checked; "
                f"{len(unverified)} require human review."
            ),
            'claimCount': len(factual),
            'humanReviewClaimIds': data.get('humanReviewClaimIds', []),
            'unverifiableClaimIds': data.get('unverifiableClaimIds', []),
            'verificationStatus': data.get('verificationStatus'),
            'correctedResponse': data.get('correctedResponse'),
        }
    except Exception as exc:  # noqa: BLE001 - never fail the chat on verification errors
        return {
            'status': 'verification_unavailable',
            'reason': 'exception',
            'summary': f'Verification unavailable: {type(exc).__name__}. The response is shown unverified.',
        }