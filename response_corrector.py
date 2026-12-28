"""Generate an accurate corrected response grounded strictly in retrieved evidence.

Phase 5 requirements:
- Preserve SUPPORTED claims (with valid citations).
- Correct CONTRADICTED claims using retrieved contradicting evidence.
- Qualify/remove UNSUPPORTED claims without inventing facts.
- Clearly communicate UNVERIFIABLE claims.
- Attach only citations that come from actual retrieved evidence and match the
  evidence content; never attach unrelated citations.
- Keep verified information clearly distinct from unresolved information.
- Never introduce new unverified medical claims.
"""

from typing import Dict, List

from verification_models import (
    CitationInfo,
    CorrectedAnswer,
    ExtractedClaim,
    RetrievedEvidence,
    VerificationStatus,
    VerificationVerdict,
)

_UNRESOLVED_FMT = (
    "[{status_text} {claim_id}: {claim_text} — human review required.]"
)

_STATUS_TEXT = {
    VerificationStatus.SUPPORTED: 'Verified',
    VerificationStatus.CONTRADICTED: 'Corrected',
    VerificationStatus.UNSUPPORTED: 'Qualified',
    VerificationStatus.UNVERIFIABLE: 'Unresolved',
}


def _quote_for(citation: CitationInfo, evidence: RetrievedEvidence) -> str:
    """Return an exact quote from the retrieved evidence, or empty if none."""
    candidates = []
    if citation.quote:
        candidates.append(citation.quote)
    if evidence.quote:
        candidates.append(evidence.quote)
    if evidence.passage:
        candidates.append(evidence.passage)
    for candidate in candidates:
        if candidate and candidate in evidence.text:
            return candidate
    # Fall back to a verbatim excerpt from the evidence.
    lower_text = evidence.text.lower()
    lower_claim = citation.quote.lower() if citation.quote else ''
    if lower_claim and lower_claim in lower_text:
        return citation.quote
    return ''


def _citation_for_claim(
    claim: ExtractedClaim,
    verdict: VerificationVerdict,
    evidence_by_id: Dict[str, RetrievedEvidence],
    citation_by_evidence: Dict[str, CitationInfo],
) -> List[CitationInfo]:
    """Return valid citations tied to this claim's supporting evidence."""
    valid = []
    for evidence_id in verdict.evidence_ids:
        citation = citation_by_evidence.get(evidence_id)
        evidence = evidence_by_id.get(evidence_id)
        if citation is None or evidence is None:
            continue
        if not citation.valid:
            continue
        if not evidence.accessible:
            continue
        if not _quote_for(citation, evidence):
            # Do not attach a citation whose quote does not match the source.
            continue
        valid.append(citation)
    return valid


def _supersedes_text(claim: ExtractedClaim, verdict: VerificationVerdict,
                     evidence_by_id: Dict[str, RetrievedEvidence],
                     citations: List[CitationInfo]) -> str:
    """Build a corrected sentence for a contradicted claim using retrieved evidence."""
    contradicting = [
        evidence_by_id[eid] for eid in verdict.evidence_ids
        if eid in evidence_by_id and evidence_by_id[eid].accessible
    ]
    citation_by_evidence = {c.evidence_id: c for c in citations}
    if not contradicting:
        return _UNRESOLVED_FMT.format(
            status_text=_STATUS_TEXT.get(verdict.status, 'Unresolved'),
            claim_id=claim.claim_id,
            claim_text=claim.text,
        )
    quoted_parts = []
    citation_ids = []
    for evidence in contradicting:
        citation = citation_by_evidence.get(evidence.evidence_id)
        quote = _quote_for(citation, evidence) if citation else ''
        if not quote:
            quote = evidence.passage or evidence.text
        quoted_parts.append(quote[:240])
        if citation and citation.valid:
            citation_ids.append(citation.citation_id)
    citation_ids_str = ','.join(citation_ids) if citation_ids else 'no-verified-citation'
    quoted = '; '.join(quoted_parts)
    return (
        f'[Corrected: the original statement "{claim.text}" conflicts with the '
        f'retrieved evidence. Verified evidence states: {quoted} '
        f'[{citation_ids_str}] — human review required before presenting as fact.]'
    )


def correct_response(
    original_response: str,
    claims: List[ExtractedClaim],
    verdicts: List[VerificationVerdict],
    citations: List[CitationInfo],
    evidence_items: List[RetrievedEvidence] = None,
) -> CorrectedAnswer:
    """Build a corrected answer with verified vs unresolved sections."""
    evidence_items = evidence_items or []
    evidence_by_id = {item.evidence_id: item for item in evidence_items}
    citation_by_evidence = {citation.evidence_id: citation for citation in citations}
    verdict_map = {verdict.claim_id: verdict for verdict in verdicts}

    verified_parts: List[str] = []
    corrected_parts: List[str] = []
    qualified_parts: List[str] = []
    unresolved_parts: List[str] = []
    changes: List[Dict] = []

    # Group original text for reconstruction by matching claim texts.
    for claim in claims:
        verdict = verdict_map.get(claim.claim_id)
        if verdict is None:
            continue

        if verdict.status == VerificationStatus.SUPPORTED:
            valid_citations = _citation_for_claim(
                claim, verdict, evidence_by_id, citation_by_evidence
            )
            citation_ids = ','.join(c.citation_id for c in valid_citations)
            if valid_citations:
                verified_parts.append(f'{claim.text} [{citation_ids}]')
                action = 'citation_added'
            else:
                verified_parts.append(claim.text)
                action = 'citation_unavailable'
            changes.append({
                'claimId': claim.claim_id,
                'status': verdict.status.value,
                'action': action,
            })

        elif verdict.status == VerificationStatus.CONTRADICTED:
            corrected = _supersedes_text(claim, verdict, evidence_by_id, citations)
            corrected_parts.append(corrected)
            changes.append({
                'claimId': claim.claim_id,
                'status': verdict.status.value,
                'action': 'corrected_with_citation',
            })

        elif verdict.status == VerificationStatus.UNSUPPORTED:
            qualified = (
                f'[Qualified: "{claim.text}" is not established by the retrieved '
                f'evidence and should not be treated as fact. Human review required.]'
            )
            qualified_parts.append(qualified)
            changes.append({
                'claimId': claim.claim_id,
                'status': verdict.status.value,
                'action': 'qualified',
            })

        else:  # UNVERIFIABLE
            unresolved = (
                f'[Unresolved: "{claim.text}" could not be verified with the '
                f'available evidence. Human review required.]'
            )
            unresolved_parts.append(unresolved)
            changes.append({
                'claimId': claim.claim_id,
                'status': verdict.status.value,
                'action': 'flagged_unresolved',
            })

    sections = []
    if verified_parts:
        sections.append('Verified:\n- ' + '\n- '.join(verified_parts))
    if corrected_parts:
        sections.append('Corrected:\n- ' + '\n- '.join(corrected_parts))
    if qualified_parts:
        sections.append('Qualified (not established):\n- ' + '\n- '.join(qualified_parts))
    if unresolved_parts:
        sections.append('Unresolved (needs human review):\n- ' + '\n- '.join(unresolved_parts))

    if sections:
        corrected_text = (
            f'Verified information vs. unresolved information\n\n'
            + '\n\n'.join(sections)
        )
        # If nothing changed, keep the original response intact.
        if not (corrected_parts or qualified_parts or unresolved_parts):
            corrected_text = original_response
    else:
        corrected_text = original_response

    return CorrectedAnswer(text=corrected_text, changes=changes)