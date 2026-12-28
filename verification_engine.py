"""Orchestrate claim extraction, evidence retrieval, verification and correction."""

from typing import Any, Dict, List, Optional

from claim_extractor import extract_claims, extract_claims_with_llm
from evidence_retriever import retrieve_evidence
from claim_verifier import verify_claim
from citation_validator import build_citations
from response_corrector import correct_response
from verification_models import (
    ConfidenceScore,
    VerificationResult,
    VerificationStatus,
)


MAX_RESPONSE_LENGTH = 12000


def _validate_optional_text(value: Any, field_name: str, max_length: int) -> str:
    if value is None:
        return ''
    if not isinstance(value, str):
        raise ValueError(f'{field_name} must be text.')
    if len(value) > max_length:
        raise ValueError(f'{field_name} exceeds {max_length} characters.')
    return value.strip()


def _confidence_label(score: float) -> str:
    if score >= 0.80:
        return 'high'
    if score >= 0.55:
        return 'moderate'
    return 'low'


def verify_response(
    response: str,
    question: Optional[str] = None,
    assistant_type: Optional[str] = None,
    relevant_context: Optional[Any] = None,
    evidence_sources: Optional[List[Dict[str, Any]]] = None,
) -> VerificationResult:
    """Run the complete verification workflow for one AI-generated response."""
    if not isinstance(response, str) or not response.strip():
        raise ValueError('response must be non-empty text.')
    if len(response) > MAX_RESPONSE_LENGTH:
        raise ValueError(f'response exceeds {MAX_RESPONSE_LENGTH} characters.')

    question = _validate_optional_text(question, 'question', 4000)
    assistant_type = _validate_optional_text(assistant_type, 'assistant_type', 100)
    claims = extract_claims_with_llm(
        response,
        question=question,
        assistant_type=assistant_type,
    )
    evidence = retrieve_evidence(
        claims,
        relevant_context=relevant_context,
        evidence_sources=evidence_sources,
    )

    evidence_by_claim = {}
    for item in evidence:
        evidence_by_claim.setdefault(item.claim_id, []).append(item)

    verdicts = [
        verify_claim(claim, evidence_by_claim.get(claim.claim_id, []))
        for claim in claims
    ]
    citations = build_citations(evidence)
    citation_by_evidence = {
        citation.evidence_id: citation for citation in citations
    }

    for verdict in verdicts:
        verdict.citation_ids = [
            citation_by_evidence[evidence_id].citation_id
            for evidence_id in verdict.evidence_ids
            if evidence_id in citation_by_evidence
            and citation_by_evidence[evidence_id].valid
        ]

    confidence_scores = [
        ConfidenceScore(
            claim_id=verdict.claim_id,
            score=verdict.confidence,
            label=_confidence_label(verdict.confidence),
            explanation=verdict.explanation,
        )
        for verdict in verdicts
    ]
    overall_confidence = (
        sum(score.score for score in confidence_scores) / len(confidence_scores)
        if confidence_scores else 0.0
    )
    human_review_claim_ids = [
        verdict.claim_id for verdict in verdicts
        if verdict.status != VerificationStatus.SUPPORTED
    ]
    unverifiable_claim_ids = [
        verdict.claim_id for verdict in verdicts
        if verdict.status == VerificationStatus.UNVERIFIABLE
    ]
    corrected_answer = correct_response(
        original_response=response,
        claims=claims,
        verdicts=verdicts,
        citations=citations,
        evidence_items=evidence,
    )

    citations_by_claim: Dict[str, List[str]] = {}
    for verdict in verdicts:
        citations_by_claim[verdict.claim_id] = list(verdict.citation_ids)

    return VerificationResult(
        original_response=response,
        extracted_claims=claims,
        retrieved_evidence=evidence,
        verification_verdicts=verdicts,
        citations=citations,
        corrected_answer=corrected_answer,
        confidence_scores=confidence_scores,
        overall_confidence=overall_confidence,
        human_review_claim_ids=human_review_claim_ids,
        unverifiable_claim_ids=unverifiable_claim_ids,
        citations_by_claim=citations_by_claim,
        question=question,
        assistant_type=assistant_type,
    )
