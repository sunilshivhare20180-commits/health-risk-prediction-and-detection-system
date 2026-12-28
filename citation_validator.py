"""Validate citations without fabricating URLs or quotations."""

from urllib.parse import urlsplit
from typing import List

from verification_models import CitationInfo, RetrievedEvidence

_FABRICATED_MARKERS = ('model_knowledge', 'fabricated', 'invented', 'synthetic')


def _validate_url(url: str):
    if not url:
        return None
    try:
        parsed = urlsplit(url)
        if parsed.scheme not in {'http', 'https'} or not parsed.hostname:
            return 'URL must use http or https and include a hostname.'
        if parsed.username or parsed.password:
            return 'URL must not contain embedded credentials.'
        if parsed.scheme in {'javascript', 'data', 'file', 'vbscript'}:
            return 'URL scheme is not allowed.'
    except ValueError:
        return 'URL is malformed.'
    return None


def _is_fabricated_source(evidence: RetrievedEvidence) -> bool:
    source_type = (evidence.source_type or '').lower()
    source_id = (evidence.source_id or '').lower()
    if source_type in _FABRICATED_MARKERS or any(m in source_id for m in _FABRICATED_MARKERS):
        return True
    # A citation claiming a URL that is actually empty/None is fabricated.
    if evidence.source_url and not evidence.source_url.startswith(('http://', 'https://')):
        return True
    return False


def build_citations(evidence_items: List[RetrievedEvidence]) -> List[CitationInfo]:
    """Build exact-quote citations and validate supplied source URLs."""
    citations = []
    for index, evidence in enumerate(evidence_items, 1):
        quote = evidence.quote or evidence.passage or evidence.text
        errors = []
        if not quote or quote not in evidence.text:
            errors.append('Citation quote is not an exact excerpt of the evidence.')
        url_error = _validate_url(evidence.source_url)
        if url_error:
            errors.append(url_error)
        if _is_fabricated_source(evidence):
            errors.append('Citation source appears fabricated or inaccessible.')
        if not evidence.accessible:
            errors.append('Evidence source is inaccessible.')
        citations.append(CitationInfo(
            citation_id=f'C{index}',
            evidence_id=evidence.evidence_id,
            source_id=evidence.source_id,
            source_title=evidence.source_title,
            source_url=evidence.source_url,
            quote=quote,
            valid=not errors,
            validation_error=' '.join(errors) or None,
        ))
    return citations
