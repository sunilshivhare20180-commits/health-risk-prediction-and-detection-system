"""Validated data structures for claim-level response verification."""

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Dict, List, Optional, Tuple


CLAIM_CATEGORIES = frozenset({
    'symptom',
    'disease',
    'medication',
    'recommendation',
    'statistical',
    'numerical',
    'other',
})


class VerificationStatus(str, Enum):
    SUPPORTED = 'SUPPORTED'
    CONTRADICTED = 'CONTRADICTED'
    UNSUPPORTED = 'UNSUPPORTED'
    UNVERIFIABLE = 'UNVERIFIABLE'


def _require_text(value: Any, field_name: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f'{field_name} must be non-empty text.')
    return value.strip()


def _bounded_score(value: Any, field_name: str) -> float:
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise ValueError(f'{field_name} must be a number from 0 to 1.')
    score = float(value)
    if not 0 <= score <= 1:
        raise ValueError(f'{field_name} must be a number from 0 to 1.')
    return score


@dataclass
class ExtractedClaim:
    claim_id: str
    text: str
    source_span: Tuple[int, int] = (0, 0)
    claim_type: str = 'statement'
    category: str = 'other'
    ambiguous: bool = False
    needs_context: bool = False

    def __post_init__(self):
        self.claim_id = _require_text(self.claim_id, 'claim_id')
        self.text = _require_text(self.text, 'claim text')
        if not isinstance(self.source_span, tuple) or len(self.source_span) != 2:
            raise ValueError('source_span must contain start and end offsets.')
        if not all(isinstance(offset, int) and offset >= 0 for offset in self.source_span):
            raise ValueError('source_span offsets must be non-negative integers.')
        if self.source_span[1] < self.source_span[0]:
            raise ValueError('source_span end offset cannot precede its start.')
        if self.category not in CLAIM_CATEGORIES:
            raise ValueError(f'Unknown claim category: {self.category}')

    def to_dict(self) -> Dict[str, Any]:
        return {
            'claimId': self.claim_id,
            'text': self.text,
            'sourceSpan': list(self.source_span),
            'claimType': self.claim_type,
            'category': self.category,
            'ambiguous': self.ambiguous,
            'needsContext': self.needs_context,
        }


@dataclass
class RetrievedEvidence:
    evidence_id: str
    claim_id: str
    source_id: str
    text: str
    relevance_score: float
    source_title: str = ''
    source_url: str = ''
    quote: str = ''
    source_type: str = 'provided_context'
    accessible: bool = True
    source_publisher: str = ''
    publication_date: str = ''
    retrieved_at: str = ''
    passage: str = ''
    reliability: float = 0.7

    def __post_init__(self):
        self.evidence_id = _require_text(self.evidence_id, 'evidence_id')
        self.claim_id = _require_text(self.claim_id, 'claim_id')
        self.source_id = _require_text(self.source_id, 'source_id')
        self.text = _require_text(self.text, 'evidence text')
        self.relevance_score = _bounded_score(self.relevance_score, 'relevance_score')
        if not isinstance(self.accessible, bool):
            raise ValueError('accessible must be a boolean.')

    def to_dict(self) -> Dict[str, Any]:
        return {
            'evidenceId': self.evidence_id,
            'claimId': self.claim_id,
            'sourceId': self.source_id,
            'sourceTitle': self.source_title,
            'sourceUrl': self.source_url,
            'sourcePublisher': self.source_publisher,
            'publicationDate': self.publication_date,
            'retrievedAt': self.retrieved_at,
            'sourceType': self.source_type,
            'text': self.text,
            'quote': self.quote,
            'passage': self.passage,
            'relevanceScore': round(self.relevance_score, 3),
            'accessible': self.accessible,
        }


@dataclass
class VerificationVerdict:
    claim_id: str
    status: VerificationStatus
    confidence: float
    explanation: str
    evidence_ids: List[str] = field(default_factory=list)
    citation_ids: List[str] = field(default_factory=list)
    requires_human_review: bool = False

    def __post_init__(self):
        self.claim_id = _require_text(self.claim_id, 'claim_id')
        if isinstance(self.status, str):
            try:
                self.status = VerificationStatus(self.status)
            except ValueError as exc:
                raise ValueError(f'Unknown verification status: {self.status}') from exc
        if not isinstance(self.status, VerificationStatus):
            raise ValueError('status must be a VerificationStatus.')
        self.confidence = _bounded_score(self.confidence, 'confidence')
        self.explanation = _require_text(self.explanation, 'explanation')
        if self.status != VerificationStatus.SUPPORTED:
            self.requires_human_review = True

    def to_dict(self) -> Dict[str, Any]:
        return {
            'claimId': self.claim_id,
            'status': self.status.value,
            'confidence': round(self.confidence, 3),
            'explanation': self.explanation,
            'evidenceIds': list(self.evidence_ids),
            'citationIds': list(self.citation_ids),
            'requiresHumanReview': self.requires_human_review,
        }


@dataclass
class CitationInfo:
    citation_id: str
    evidence_id: str
    source_id: str
    source_title: str
    source_url: str
    quote: str
    valid: bool
    validation_error: Optional[str] = None

    def __post_init__(self):
        self.citation_id = _require_text(self.citation_id, 'citation_id')
        self.evidence_id = _require_text(self.evidence_id, 'evidence_id')
        self.source_id = _require_text(self.source_id, 'source_id')
        self.quote = _require_text(self.quote, 'citation quote')
        if not isinstance(self.valid, bool):
            raise ValueError('citation valid flag must be a boolean.')

    def to_dict(self) -> Dict[str, Any]:
        return {
            'citationId': self.citation_id,
            'evidenceId': self.evidence_id,
            'sourceId': self.source_id,
            'sourceTitle': self.source_title,
            'sourceUrl': self.source_url,
            'quote': self.quote,
            'valid': self.valid,
            'validationError': self.validation_error,
        }


@dataclass
class ConfidenceScore:
    claim_id: str
    score: float
    label: str
    explanation: str

    def __post_init__(self):
        self.claim_id = _require_text(self.claim_id, 'claim_id')
        self.score = _bounded_score(self.score, 'score')
        self.label = _require_text(self.label, 'confidence label')
        self.explanation = _require_text(self.explanation, 'confidence explanation')

    def to_dict(self) -> Dict[str, Any]:
        return {
            'claimId': self.claim_id,
            'score': round(self.score, 3),
            'label': self.label,
            'explanation': self.explanation,
        }


@dataclass
class CorrectedAnswer:
    text: str
    changes: List[Dict[str, Any]] = field(default_factory=list)

    def __post_init__(self):
        self.text = _require_text(self.text, 'corrected response')

    def to_dict(self) -> Dict[str, Any]:
        return {'text': self.text, 'changes': list(self.changes)}


@dataclass
class VerificationResult:
    original_response: str
    extracted_claims: List[ExtractedClaim]
    retrieved_evidence: List[RetrievedEvidence]
    verification_verdicts: List[VerificationVerdict]
    citations: List[CitationInfo]
    corrected_answer: CorrectedAnswer
    confidence_scores: List[ConfidenceScore]
    overall_confidence: float
    human_review_claim_ids: List[str]
    unverifiable_claim_ids: List[str]
    citations_by_claim: Dict[str, List[str]] = field(default_factory=dict)
    question: str = ''
    assistant_type: str = ''

    def __post_init__(self):
        self.original_response = _require_text(self.original_response, 'original response')
        self.overall_confidence = _bounded_score(
            self.overall_confidence, 'overall_confidence'
        )

    def to_dict(self) -> Dict[str, Any]:
        return {
            'originalResponse': self.original_response,
            'question': self.question,
            'assistantType': self.assistant_type,
            'extractedClaims': [claim.to_dict() for claim in self.extracted_claims],
            'retrievedEvidence': [
                evidence.to_dict() for evidence in self.retrieved_evidence
            ],
            'verificationVerdicts': [
                verdict.to_dict() for verdict in self.verification_verdicts
            ],
            'citationInformation': [citation.to_dict() for citation in self.citations],
            'correctedResponse': self.corrected_answer.text,
            'correctedAnswer': self.corrected_answer.to_dict(),
            'confidenceScores': [
                confidence.to_dict() for confidence in self.confidence_scores
            ],
            'overallConfidence': round(self.overall_confidence, 3),
            'humanReviewClaimIds': list(self.human_review_claim_ids),
            'unverifiableClaimIds': list(self.unverifiable_claim_ids),
            'citationsByClaim': {k: list(v) for k, v in self.citations_by_claim.items()},
            'requiresHumanReview': bool(self.human_review_claim_ids),
            'verificationStatus': 'completed',
        }
