"""Trusted-source registry and modular search-provider interface for evidence retrieval.

Phase 3 design:
- A configurable registry of vetted medical/public-health sources (WHO, NIH,
  MedlinePlus, CDC, NHS, ...). Each entry carries title, publisher, URL,
  reliability tier and an optional retrieval timestamp.
- A SearchProvider protocol so concrete providers (offline registry, HTTP
  fetcher, Google Search grounding, ...) can be plugged in without changing
  the retriever. The default provider never invents facts: it only returns
  evidence that is actually present in the registry or in supplied context.
- Network access is optional and isolated behind the provider interface; the
  default implementation performs no network calls, so tests stay deterministic.
"""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Protocol


@dataclass
class TrustedSource:
    source_id: str
    title: str
    publisher: str
    url: str
    reliability: float = 0.8
    source_type: str = 'trusted_registry'
    publication_date: str = ''
    accessible: bool = True
    snippet: str = ''
    retrieved_at: str = ''

    def __post_init__(self):
        if not 0 <= self.reliability <= 1:
            raise ValueError('reliability must be between 0 and 1.')
        if not self.retrieved_at:
            self.retrieved_at = datetime.now(timezone.utc).isoformat()

    def to_dict(self) -> Dict[str, Any]:
        return {
            'sourceId': self.source_id,
            'title': self.title,
            'publisher': self.publisher,
            'url': self.url,
            'reliability': round(self.reliability, 3),
            'sourceType': self.source_type,
            'publicationDate': self.publication_date,
            'retrievedAt': self.retrieved_at,
            'accessible': self.accessible,
        }


# Curated, vetted public-health / medical reference sources. URLs are the
# canonical home pages; no fabricated article links are added.
DEFAULT_TRUSTED_SOURCES: List[TrustedSource] = [
    TrustedSource('who', 'World Health Organization', 'WHO',
                 'https://www.who.int', 0.95),
    TrustedSource('nih', 'National Institutes of Health', 'NIH',
                 'https://www.nih.gov', 0.95),
    TrustedSource('medlineplus', 'MedlinePlus', 'U.S. National Library of Medicine',
                 'https://medlineplus.gov', 0.93),
    TrustedSource('cdc', 'Centers for Disease Control and Prevention', 'CDC',
                 'https://www.cdc.gov', 0.95),
    TrustedSource('nhs', 'National Health Service', 'NHS',
                 'https://www.nhs.uk', 0.93),
    TrustedSource('mayo', 'Mayo Clinic', 'Mayo Clinic',
                 'https://www.mayoclinic.org', 0.90),
    TrustedSource('cleveland', 'Cleveland Clinic', 'Cleveland Clinic',
                 'https://my.clevelandclinic.org', 0.90),
]


class SearchProvider(Protocol):
    """Pluggable evidence search provider."""

    def search(self, claim_text: str, max_results: int = 5) -> List[TrustedSource]:
        ...


class RegistrySearchProvider:
    """Offline provider: matches claims against the curated trusted registry.

    No network calls. Returns only sources whose title/publisher/snippet overlap
    the claim; never fabricates content.
    """

    def __init__(self, sources: Optional[List[TrustedSource]] = None):
        self.sources = list(sources) if sources is not None else list(DEFAULT_TRUSTED_SOURCES)

    def search(self, claim_text: str, max_results: int = 5) -> List[TrustedSource]:
        if not claim_text or not claim_text.strip():
            return []
        tokens = set(claim_text.lower().split())
        scored = []
        for source in self.sources:
            haystack = ' '.join([source.title, source.publisher, source.snippet]).lower()
            score = sum(1 for t in tokens if t in haystack)
            if score > 0:
                scored.append((score, source))
        scored.sort(key=lambda item: item[0], reverse=True)
        return [source for _, source in scored[:max_results]]


def build_trusted_registry(sources: Optional[List[Dict[str, Any]]] = None) -> List[TrustedSource]:
    """Build a registry from a list of dicts (configurable)."""
    if not sources:
        return list(DEFAULT_TRUSTED_SOURCES)
    result = []
    for index, item in enumerate(sources, 1):
        if not isinstance(item, dict):
            continue
        try:
            result.append(TrustedSource(
                source_id=str(item.get('source_id') or f'registry-{index:03d}'),
                title=str(item.get('title') or ''),
                publisher=str(item.get('publisher') or ''),
                url=str(item.get('url') or ''),
                reliability=float(item.get('reliability', 0.8)),
                source_type=str(item.get('source_type') or 'trusted_registry'),
                publication_date=str(item.get('publication_date') or ''),
                accessible=bool(item.get('accessible', True)),
                snippet=str(item.get('snippet') or ''),
            ))
        except (TypeError, ValueError):
            continue
    return result if result else list(DEFAULT_TRUSTED_SOURCES)