"""Retrieve relevant evidence from supplied context and a trusted-source registry.

Phase 3:
- Adds retrieval timestamps, publisher, publication date, passage extraction.
- Integrates a configurable trusted-source registry via a pluggable
  SearchProvider (default: offline RegistrySearchProvider; no network calls).
- Never substitutes the model's internal knowledge: only supplied context and
  registry entries with actual content are returned.
- Handles inaccessible sources, timeouts and empty results gracefully.
"""

import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from verification_models import ExtractedClaim, RetrievedEvidence
from trusted_sources import (
    DEFAULT_TRUSTED_SOURCES,
    RegistrySearchProvider,
    TrustedSource,
    build_trusted_registry,
)


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


_STOP_WORDS = {
    'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'for', 'from', 'has',
    'in', 'is', 'it', 'of', 'on', 'or', 'that', 'the', 'this', 'to', 'was',
    'were', 'with', 'you',
}


def _tokens(text: str) -> set:
    return {
        token for token in re.findall(r'[a-z0-9]+(?:/[a-z0-9]+)?', text.lower())
        if token not in _STOP_WORDS
    }


def _relevance(claim_text: str, evidence_text: str) -> float:
    claim_tokens = _tokens(claim_text)
    evidence_tokens = _tokens(evidence_text)
    if not claim_tokens:
        return 0.0
    overlap = claim_tokens.intersection(evidence_tokens)
    overlap_score = len(overlap) / len(claim_tokens)
    exact_score = 1.0 if claim_text.lower().strip() in evidence_text.lower() else 0.0
    return max(overlap_score, exact_score)


def _extract_passage(claim_text: str, source_text: str, window: int = 240) -> str:
    """Extract the most relevant passage (substring) from source_text for the claim."""
    if not source_text:
        return ''
    lower_source = source_text.lower()
    lower_claim = claim_text.lower().strip()
    if lower_claim and lower_claim in lower_source:
        idx = lower_source.find(lower_claim)
        start = max(0, idx - 40)
        end = min(len(source_text), idx + len(lower_claim) + 40)
        return source_text[start:end].strip()
    # Fallback: first sentence containing the most claim tokens.
    sentences = re.split(r'(?<=[.!?])\s+', source_text)
    best = ''
    best_score = 0
    claim_tokens = _tokens(claim_text)
    for sentence in sentences:
        score = len(_tokens(sentence).intersection(claim_tokens))
        if score > best_score:
            best_score = score
            best = sentence
    if best_score > 0:
        return best.strip()[:window]
    return ''


def _normalise_sources(
    relevant_context: Optional[Any],
    evidence_sources: Optional[List[Dict[str, Any]]],
) -> List[Dict[str, Any]]:
    sources = []
    if isinstance(relevant_context, str) and relevant_context.strip():
        sources.append({
            'source_id': 'context-001',
            'source_title': 'Provided relevant context',
            'source_publisher': '',
            'publication_date': '',
            'text': relevant_context.strip(),
            'source_type': 'provided_context',
            'retrieved_at': _now_iso(),
        })
    elif isinstance(relevant_context, list):
        for index, context in enumerate(relevant_context, 1):
            if isinstance(context, str) and context.strip():
                sources.append({
                    'source_id': f'context-{index:03d}',
                    'source_title': 'Provided relevant context',
                    'source_publisher': '',
                    'publication_date': '',
                    'text': context.strip(),
                    'source_type': 'provided_context',
                    'retrieved_at': _now_iso(),
                })

    if evidence_sources:
        if not isinstance(evidence_sources, list):
            raise ValueError('evidence_sources must be a list.')
        for index, source in enumerate(evidence_sources, 1):
            if not isinstance(source, dict):
                raise ValueError('Each evidence source must be an object.')
            text = source.get('text')
            if not isinstance(text, str) or not text.strip():
                raise ValueError('Each evidence source requires text.')
            sources.append({
                'source_id': str(source.get('source_id') or f'evidence-{index:03d}'),
                'source_title': str(source.get('title') or source.get('source_title') or ''),
                'source_publisher': str(source.get('publisher') or source.get('source_publisher') or ''),
                'publication_date': str(source.get('publication_date') or ''),
                'source_url': str(source.get('url') or source.get('source_url') or ''),
                'source_type': str(source.get('source_type') or 'provided_evidence'),
                'text': text.strip(),
                'quote': str(source.get('quote') or ''),
                'accessible': source.get('accessible', True),
                'retrieved_at': str(source.get('retrieved_at') or _now_iso()),
            })
    return sources


def _trusted_source_to_source_dict(source: TrustedSource) -> Dict[str, Any]:
    return {
        'source_id': source.source_id,
        'source_title': source.title,
        'source_publisher': source.publisher,
        'publication_date': source.publication_date,
        'source_url': source.url,
        'source_type': source.source_type,
        'text': source.snippet or source.title,
        'quote': source.snippet,
        'accessible': source.accessible,
        'reliability': source.reliability,
        'retrieved_at': source.retrieved_at,
    }


def retrieve_evidence(
    claims: List[ExtractedClaim],
    relevant_context: Optional[Any] = None,
    evidence_sources: Optional[List[Dict[str, Any]]] = None,
    max_evidence_per_claim: int = 3,
    trusted_registry: Optional[List[TrustedSource]] = None,
    search_provider: Optional[Any] = None,
    use_trusted_registry: bool = True,
) -> List[RetrievedEvidence]:
    """Retrieve evidence from supplied context + trusted registry.

    No network calls are made by default. The search_provider is pluggable;
    when None, the offline RegistrySearchProvider is used. Empty results and
    inaccessible sources are handled gracefully.
    """
    sources = _normalise_sources(relevant_context, evidence_sources)

    # Add trusted-registry matches when a snippet/content is available.
    if use_trusted_registry:
        registry = trusted_registry if trusted_registry is not None else DEFAULT_TRUSTED_SOURCES
        provider = search_provider if search_provider is not None else RegistrySearchProvider(registry)
        for claim in claims:
            try:
                matches = provider.search(claim.text, max_results=max_evidence_per_claim)
            except Exception:
                matches = []
            for match in matches:
                if not isinstance(match, TrustedSource):
                    continue
                if not match.snippet and not match.title:
                    continue
                sources.append(_trusted_source_to_source_dict(match))

    evidence = []
    evidence_number = 1
    retrieved_at = _now_iso()

    for claim in claims:
        ranked = []
        for source in sources:
            if source.get('accessible', True) is False:
                continue
            text = source.get('text', '')
            if not isinstance(text, str) or not text.strip():
                continue
            score = _relevance(claim.text, text)
            if score >= 0.10:
                ranked.append((score, source))
        ranked.sort(key=lambda item: item[0], reverse=True)

        if not ranked:
            # No evidence found: record nothing (caller treats as unverifiable).
            continue

        for score, source in ranked[:max_evidence_per_claim]:
            passage = _extract_passage(claim.text, source.get('text', ''))
            evidence.append(RetrievedEvidence(
                evidence_id=f'evidence-{evidence_number:03d}',
                claim_id=claim.claim_id,
                source_id=source.get('source_id', ''),
                source_title=source.get('source_title', ''),
                source_url=source.get('source_url', ''),
                source_type=source.get('source_type', 'provided_context'),
                text=source.get('text', ''),
                quote=source.get('quote', ''),
                passage=passage,
                relevance_score=score,
                accessible=source.get('accessible', True),
                source_publisher=source.get('source_publisher', ''),
                publication_date=source.get('publication_date', ''),
                retrieved_at=source.get('retrieved_at', retrieved_at),
                reliability=float(source.get('reliability', 0.7)),
            ))
            evidence_number += 1

    return evidence
