"""Conservative claim verification against retrieved evidence."""

import re
from typing import List

from verification_models import (
    ExtractedClaim,
    RetrievedEvidence,
    VerificationStatus,
    VerificationVerdict,
)

_NEGATIONS = {'not', 'never', 'no', 'cannot', 'without'}
_NUMBER_PATTERN = re.compile(r'\b\d+(?:\.\d+)?(?:/\d+(?:\.\d+)?)?\b')
_LOGICAL_OPPOSITION = re.compile(
    r'\b(different|unlike|not the same|not same|rather than|instead of|'
    r'contrary to|far too (high|low|excessive|much)|far beyond|'
    r'way too (high|low|excessive|much)|'
    r'no evidence|not proven|not effective|not safe|not linked|'
    r'does not cure|does not prevent|does not replace|does not cause|'
    r'cannot cure|cannot prevent|cannot replace|is dangerous|is harmful|'
    r'increases risk|can be dangerous|can be harmful|not the same thing|'
    r'opposite|instead|differs|differs from)\b',
    re.IGNORECASE,
)

_STOP_WORDS = {
    'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'else', 'when',
    'at', 'by', 'for', 'with', 'about', 'against', 'between', 'into',
    'through', 'during', 'before', 'after', 'above', 'below', 'to', 'from',
    'up', 'down', 'in', 'out', 'on', 'off', 'over', 'under', 'again',
    'further', 'once', 'here', 'there', 'all', 'any', 'both', 'each',
    'few', 'more', 'most', 'other', 'some', 'such', 'only', 'own', 'same',
    'so', 'than', 'too', 'very', 'can', 'will', 'just', 'should', 'now',
    'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do', 'does',
    'did', 'has', 'have', 'had', 'would', 'could', 'might', 'must', 'shall',
    'it', 'its', 'this', 'that', 'these', 'those', 'i', 'we', 'you', 'he',
    'she', 'they', 'them', 'his', 'her', 'their', 'our', 'your', 'my',
    'as', 'of', 'made', 'make', 'makes', 'making',
}


def _tokens(text: str) -> set:
    return set(re.findall(r'[a-z0-9]+(?:/[a-z0-9]+)?', text.lower()))


def _content_tokens(text: str) -> set:
    return {token for token in _tokens(text) if token not in _STOP_WORDS}


def _support_score(claim_text: str, evidence_text: str) -> float:
    claim_tokens = _content_tokens(claim_text)
    evidence_tokens = _content_tokens(evidence_text)
    if not claim_tokens:
        return 0.0
    overlap = claim_tokens.intersection(evidence_tokens)
    if not overlap:
        return 0.0
    score = len(overlap) / len(claim_tokens)
    if claim_text.lower().strip() and claim_text.lower().strip() in evidence_text.lower():
        score = 1.0
    return score


def _has_clear_contradiction(claim_text: str, evidence_text: str) -> bool:
    claim_tokens = _tokens(claim_text)
    evidence_tokens = _tokens(evidence_text)
    shared = claim_tokens.intersection(evidence_tokens)
    if len(shared) < 2:
        return False

    claim_numbers = set(_NUMBER_PATTERN.findall(claim_text))
    evidence_numbers = set(_NUMBER_PATTERN.findall(evidence_text))
    if claim_numbers and evidence_numbers and claim_numbers != evidence_numbers:
        # Only a contradiction if they share at least one number's "context"
        # (i.e., same magnitude class). Avoid false positives on unrelated numbers.
        if claim_numbers & evidence_numbers:
            return False
        return True

    claim_negated = bool(claim_tokens.intersection(_NEGATIONS))
    evidence_negated = bool(evidence_tokens.intersection(_NEGATIONS))
    if claim_negated != evidence_negated:
        return True

    # Logical opposition (different / not the same / far too high / no evidence,
    # etc.) when the claim and evidence share enough context to be about the
    # same thing. This catches paraphrased contradictions the token-negation
    # check would miss.
    if _LOGICAL_OPPOSITION.search(evidence_text) and len(shared) >= 2:
        return True
    if _LOGICAL_OPPOSITION.search(claim_text) and len(shared) >= 2:
        # A hedged/opposite claim word on the claim side alone is weak; only
        # treat as contradiction when the evidence clearly contradicts it.
        if _LOGICAL_OPPOSITION.search(evidence_text):
            return True
    return False


def _numeric_extremes(claim_text: str, evidence_text: str) -> bool:
    """Detect evidence framing a claim's number as too high/low/excessive/far beyond."""
    claim_numbers = _NUMBER_PATTERN.findall(claim_text)
    if not claim_numbers:
        return False
    evidence_low = re.search(
        r'\b(too (high|low|large|small|much)|excessive|far (beyond|too|below)|'
        r'way too (high|low|much)|far too (high|low)|dangerous|unsafe|'
        r'far below|well below)\b',
        evidence_text, re.IGNORECASE,
    )
    if not evidence_low:
        return False
    # The evidence must reference the same numeric magnitude as the claim.
    for num in claim_numbers:
        if re.search(re.escape(num), evidence_text, re.IGNORECASE):
            return True
    return False


def _numerical_inconsistency(claim_text: str, evidence_text: str) -> bool:
    claim_numbers = set(_NUMBER_PATTERN.findall(claim_text))
    evidence_numbers = set(_NUMBER_PATTERN.findall(evidence_text))
    if not claim_numbers or not evidence_numbers:
        return False
    # If the claim's number appears in the evidence but the evidence frames it
    # as excessive/out-of-range, treat as contradictory.
    if _numeric_extremes(claim_text, evidence_text):
        return True
    # Inconsistent if claim asserts a number absent from all evidence.
    return not (claim_numbers & evidence_numbers)


_SPECIFIC_NOT_COVERED = re.compile(
    r'\b(this specific|this (patient|case|condition|person|syndrome|allergy|condition)|'
    r'no evidence (addresses|covers|for|about)|not (addressed|covered|documented|'
    r'studied|evaluated|established|known) (for|in|this|the)|no data on this|'
    r'insufficient (evidence|data)|not documented|unknown for this|'
    r'not covered|does not address)\b',
    re.IGNORECASE,
)


def _is_specific_instance_not_covered(claim_text: str, evidence_text: str) -> bool:
    """Evidence says a specific instance is not covered/insufficient -> unverifiable."""
    return bool(_SPECIFIC_NOT_COVERED.search(evidence_text))


def _paraphrase_supported(claim_text: str, evidence_text: str) -> bool:
    """Conservative paraphrase support: shared numeric + shared topic word(s)."""
    claim_numbers = set(_NUMBER_PATTERN.findall(claim_text))
    evidence_numbers = set(_NUMBER_PATTERN.findall(evidence_text))
    if not claim_numbers or not (claim_numbers & evidence_numbers):
        return False
    claim_content = _content_tokens(claim_text)
    evidence_content = _content_tokens(evidence_text)
    # Require at least two meaningful shared content words (beyond the number).
    shared = claim_content & evidence_content
    return len(shared) >= 2


def _sources_conflict(claim_text: str, evidence_items: List[RetrievedEvidence]) -> bool:
    """True when at least one item supports and at least one item contradicts the claim."""
    supports = 0
    contra = 0
    for item in evidence_items:
        if _has_clear_contradiction(claim_text, item.text) or _numerical_inconsistency(claim_text, item.text):
            contra += 1
        elif _support_score(claim_text, item.text) >= 0.34 or item.relevance_score >= 0.34:
            supports += 1
    return supports > 0 and contra > 0


def _source_reliability(item: RetrievedEvidence) -> float:
    value = getattr(item, 'reliability', 0.7)
    try:
        value = float(value)
    except (TypeError, ValueError):
        value = 0.7
    return max(0.0, min(1.0, value))


def _freshness(item: RetrievedEvidence) -> float:
    if getattr(item, 'publication_date', ''):
        return 1.0
    if getattr(item, 'retrieved_at', ''):
        return 0.8
    return 0.6


def _compute_confidence(
    status: VerificationStatus,
    best_support: float,
    evidence_items: List[RetrievedEvidence],
    contradictions: List[RetrievedEvidence],
) -> float:
    """Heuristic 0-1 confidence. NOT a calibrated probability."""
    if not evidence_items:
        return 0.25
    relevance = max((item.relevance_score for item in evidence_items), default=0.0)
    reliability = sum(_source_reliability(i) for i in evidence_items) / len(evidence_items)
    agreement = sum(1 for i in evidence_items if i.relevance_score >= 0.5) / len(evidence_items)
    completeness = min(1.0, len(evidence_items) / 3.0)
    freshness = sum(_freshness(i) for i in evidence_items) / len(evidence_items)
    consistency = 1.0 if not contradictions else 0.4

    if status == VerificationStatus.SUPPORTED:
        base = 0.6 + 0.25 * best_support
    elif status == VerificationStatus.CONTRADICTED:
        base = 0.75
    elif status == VerificationStatus.UNSUPPORTED:
        base = 0.5
    else:
        base = 0.25

    score = (
        base * 0.45
        + relevance * 0.15
        + reliability * 0.15
        + agreement * 0.10
        + completeness * 0.05
        + freshness * 0.05
        + consistency * 0.05
    )
    return max(0.0, min(0.95, score))


def verify_claim(
    claim: ExtractedClaim,
    evidence_items: List[RetrievedEvidence],
) -> VerificationVerdict:
    """Return a conservative verdict; uncertainty is never treated as false."""
    evidence_ids = [item.evidence_id for item in evidence_items]
    if not evidence_items:
        return VerificationVerdict(
            claim_id=claim.claim_id,
            status=VerificationStatus.UNVERIFIABLE,
            confidence=0.25,
            explanation='No relevant evidence was supplied for this claim.',
            evidence_ids=[],
        )

    accessible = [item for item in evidence_items if item.accessible]
    if not accessible:
        return VerificationVerdict(
            claim_id=claim.claim_id,
            status=VerificationStatus.UNVERIFIABLE,
            confidence=0.25,
            explanation='The relevant evidence source is inaccessible.',
            evidence_ids=evidence_ids,
        )

    contradictions = [
        item for item in accessible
        if _has_clear_contradiction(claim.text, item.text)
        or _numerical_inconsistency(claim.text, item.text)
    ]

    # Evidence that a specific instance is not covered / insufficient -> unverifiable.
    # Takes precedence when the evidence uses specific-instance/insufficient
    # language; this distinguishes "not covered" (unverifiable) from a direct
    # negation of the general efficacy claim (contradicted).
    not_covered = [
        item for item in accessible
        if _is_specific_instance_not_covered(claim.text, item.text)
    ]
    if not_covered:
        return VerificationVerdict(
            claim_id=claim.claim_id,
            status=VerificationStatus.UNVERIFIABLE,
            confidence=0.35,
            explanation='The evidence does not cover this specific instance, so it cannot be verified.',
            evidence_ids=[item.evidence_id for item in not_covered],
        )

    # Directly conflicting evidence (support + contradiction) -> preserve uncertainty.
    if _sources_conflict(claim.text, accessible):
        return VerificationVerdict(
            claim_id=claim.claim_id,
            status=VerificationStatus.UNVERIFIABLE,
            confidence=0.4,
            explanation='Sources conflict on this claim, so the result cannot be resolved reliably.',
            evidence_ids=[item.evidence_id for item in accessible],
        )

    if contradictions:
        confidence = _compute_confidence(
            VerificationStatus.CONTRADICTED, 0.0, accessible, contradictions
        )
        return VerificationVerdict(
            claim_id=claim.claim_id,
            status=VerificationStatus.CONTRADICTED,
            confidence=confidence,
            explanation='Available evidence contains a clear negation or numeric conflict.',
            evidence_ids=[item.evidence_id for item in contradictions],
        )

    support_scores = [_support_score(claim.text, item.text) for item in accessible]
    best_support = max(support_scores) if support_scores else 0.0
    paraphrase_supported = any(
        _support_score(claim.text, item.text) < 0.75
        and _paraphrase_supported(claim.text, item.text)
        for item in accessible
    )
    if best_support >= 0.75 or paraphrase_supported:
        confidence = _compute_confidence(
            VerificationStatus.SUPPORTED, best_support, accessible, []
        )
        return VerificationVerdict(
            claim_id=claim.claim_id,
            status=VerificationStatus.SUPPORTED,
            confidence=confidence,
            explanation='The claim is directly established by the supplied evidence.',
            evidence_ids=evidence_ids,
        )

    # Relevant evidence exists but does not establish the claim.
    if any(item.relevance_score >= 0.3 for item in accessible):
        confidence = _compute_confidence(
            VerificationStatus.UNSUPPORTED, best_support, accessible, []
        )
        return VerificationVerdict(
            claim_id=claim.claim_id,
            status=VerificationStatus.UNSUPPORTED,
            confidence=confidence,
            explanation='Relevant evidence was found, but it does not establish this claim.',
            evidence_ids=evidence_ids,
        )

    return VerificationVerdict(
        claim_id=claim.claim_id,
        status=VerificationStatus.UNVERIFIABLE,
        confidence=0.3,
        explanation='Evidence is present but too weak or ambiguous to verify this claim.',
        evidence_ids=evidence_ids,
    )