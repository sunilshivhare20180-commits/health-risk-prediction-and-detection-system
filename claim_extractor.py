"""Deterministic claim extraction for verification foundation."""

import re
from typing import List

from verification_models import ExtractedClaim


_BULLET_PREFIX = re.compile(r'^\s*(?:[-*+•]|\d+[.)])\s*')
_CLAIM_SPLIT = re.compile(r'(?<=[.!?])\s+(?=[A-Z0-9])')
_SKIP_PREFIXES = (
    'disclaimer:',
    'note:',
    'important:',
    'warning:',
)

# Conversational / opinion / empathy language that must not become factual claims.
_NON_FACTUAL_PATTERNS = (
    r"\b(i'?m sorry|i am sorry|i'm sorry|i feel sorry|my apologies)\b",
    r"\b(sounds? (really |very )?(difficult|hard|rough|stressful|overwhelming|tough))\b",
    r"\b(that must be (hard|difficult|tough|frustrating|overwhelming))\b",
    r"\b(i understand|i hear you|i appreciate|i know how (you|it) feels\b)\b",
    r"\b(i think|i believe|i guess)\b",
    r"\b(i'?m here for you|hang in there|stay strong|take care)\b",
    r"\b(does that (help|make sense|answer your question))\b",
    r"\b(if you? (want|need) to (talk|share|let me know)\b)\b",
    r"\b(would you like to|do you want to (talk|share)|how are you feeling)\b",
    r"\b(let me (know|help|ask)\b)\b",
    r"\b(you'?re not alone|it'?s normal to|be kind to yourself)\b",
)

_NON_FACTUAL_REGEX = [re.compile(pattern, re.IGNORECASE) for pattern in _NON_FACTUAL_PATTERNS]

_CATEGORY_PATTERNS = (
    ('medication', re.compile(
        r"\b(medication|medicine|drug|dosage|dose|tablet|injection|insulin|metformin|aspirin|"
        r"antibiotic|painkiller|prescription|therapeutic|therapeutics)\b", re.IGNORECASE)),
    ('recommendation', re.compile(
        r"\b(should|recommend|suggest|advise|consult|see a (doctor|physician|clinician|healthcare)|"
        r"seek (medical )?care|avoid|limit|increase|decrease|try to|stay hydrated|exercise|"
        r"rest|screening|check (your|them)|follow up|follow-up)\b", re.IGNORECASE)),
    ('statistical', re.compile(
        r"\b(statistic|percent|percentage|prevalence|incidence|mortality|morbidity|"
        r"risk factor|studies?|research|data|percent)\b", re.IGNORECASE)),
    ('numerical', re.compile(
        r"\b\d+(\.\d+)?\s*(mg|mmhg|mmHg|gb?|g|ml|mg/dl|hours?|hrs?|minutes?|days?|weeks?|years?|°c|degrees?|/"
        r"\d+|\b\d+\b)", re.IGNORECASE)),
    ('symptom', re.compile(
        r"\b(symptom|pain|ache|headache|fever|nausea|dizziness|dizziness|cough|fatigue|"
        r"breathlessness|shortness of breath|swelling|rash|numbness|weakness|"
        r"symptomatology|discomfort|itch|congestion|sore)\b", re.IGNORECASE)),
    ('disease', re.compile(
        r"\b(disease|condition|syndrome|disorder|diabetes|hypertension|hypertension|"
        r"high blood pressure|cholesterol|diabetes|cancer|tumor|infection|illness|"
        r"kidney|liver|stroke|heart disease|diabetes|diabetes|hypothyroidism|"
        r"anemia|arthritis|asthma|parkinson|alzheimer)\b", re.IGNORECASE)),
)


def _classify_deterministic(text: str) -> str:
    for category, pattern in _CATEGORY_PATTERNS:
        if pattern.search(text):
            return category
    return 'other'


def _clean_segment(segment: str) -> str:
    segment = _BULLET_PREFIX.sub('', segment.strip())
    segment = re.sub(r'\s+', ' ', segment)
    segment = re.sub(r'\*\*|__|`', '', segment)
    return segment.strip()


def _is_non_factual(text: str) -> bool:
    return any(pattern.search(text) for pattern in _NON_FACTUAL_REGEX)


def _is_claim(text: str) -> bool:
    lower = text.lower()
    if len(text) < 8 or text.endswith('?'):
        return False
    if lower.startswith(_SKIP_PREFIXES):
        return False
    if lower.startswith(('i am an ai', 'this is an ai', 'educational only')):
        return False
    if _is_non_factual(text):
        return False
    return True


def extract_claims(response: str, max_claims: int = 50) -> List[ExtractedClaim]:
    """Extract sentence-level claims without calling an external model."""
    if not isinstance(response, str) or not response.strip():
        raise ValueError('response must be non-empty text.')

    segments = []
    for line in response.splitlines():
        line = line.strip()
        if not line:
            continue
        segments.extend(_CLAIM_SPLIT.split(line))

    claims = []
    cursor = 0
    for segment in segments:
        cleaned = _clean_segment(segment)
        if not _is_claim(cleaned):
            continue
        start = response.find(cleaned, cursor)
        if start < 0:
            start = response.find(segment.strip(), cursor)
        if start < 0:
            start = cursor
        end = start + len(cleaned)
        cursor = end
        claims.append(ExtractedClaim(
            claim_id=f'claim-{len(claims) + 1:03d}',
            text=cleaned,
            source_span=(start, end),
            category=_classify_deterministic(cleaned),
        ))
        if len(claims) >= max_claims:
            break

    return claims


# ---------------------------------------------------------------------------
# Phase 2: Gemini-assisted claim extraction with deterministic fallback.
# ---------------------------------------------------------------------------

import json
import os
import urllib.error
import urllib.request
from urllib.parse import quote

from verification_models import CLAIM_CATEGORIES

_LLM_CLAIM_PROMPT = (
    "You are a clinical claim extraction assistant for an educational fact-verification "
    "system. Given an AI-generated response, extract every INDEPENDENT, VERIFIABLE "
    "factual medical assertion. "
    "Rules: "
    "(1) Split compound sentences into separate, independently verifiable claims. "
    "(2) Extract factual assertions about symptoms, diseases, medications, health "
    "recommendations, and clinical statistics/numerical values. "
    "(3) Preserve each claim's original wording and meaning; do not paraphrase or invent "
    "content. Each claim text must be an exact substring of the response (verbatim excerpt). "
    "(4) Do NOT treat opinions, empathy, conversational filler, questions, or disclaimers "
    "as factual claims. "
    "(5) Mark claims that are ambiguous or need additional context as ambiguous=true. "
    "Always assign a category from: symptom, disease, medication, recommendation, "
    "statistical, numerical, other. "
    "Return JSON only with this exact shape: "
    '{"claims": [{"text": string, "category": string, "ambiguous": boolean, '
    '"needs_context": boolean, "reason": string}]}. '
    "If there are no factual claims, return {\"claims\": []}."
)

_LLM_CATEGORY_ALIASES = {
    'symptoms': 'symptom',
    'diseases': 'disease',
    'medications': 'medication',
    'recommendations': 'recommendation',
    'stats': 'statistical',
    'statistics': 'statistical',
    'numbers': 'numerical',
    'numeric': 'numerical',
}


def _classify_category(raw_category):
    if not isinstance(raw_category, str):
        return 'other'
    key = raw_category.strip().lower()
    if key in CLAIM_CATEGORIES:
        return key
    return _LLM_CATEGORY_ALIASES.get(key, 'other')


def _extract_span(response_text, claim_text):
    """Locate a verbatim claim within the response, tolerating whitespace differences."""
    if not claim_text:
        return None
    normalized_claim = ' '.join(claim_text.split())
    normalized_response = ' '.join(response_text.split())
    index = normalized_response.find(normalized_claim)
    if index < 0:
        return None
    # Map normalized offset back to the original response by scanning in order.
    # Fall back to a simple token-based scan when whitespace differs.
    return _span_in_original(response_text, claim_text)


def _span_in_original(original, claim_text):
    """Return (start, end) in `original` for `claim_text` using a whitespace-tolerant scan."""
    claim_tokens = claim_text.split()
    if not claim_tokens:
        return None
    original_tokens = original.split()
    # Build a mapping from original token index to character offset.
    offsets = []
    position = 0
    for token in original.split(' '):
        offsets.append(position)
        position += len(token) + 1
    # Try to greedily match consecutive claim tokens in the original.
    token_set = list(claim_tokens)
    for start in range(0, len(original_tokens) - len(token_set) + 1):
        if original_tokens[start:start + len(token_set)] == token_set:
            start_char = offsets[start]
            end_char = offsets[start + len(token_set) - 1] + len(token_set[-1])
            return (start_char, end_char)
    return None


def _build_claims_from_payload(payload, response_text):
    """Validate an LLM claim payload and build ExtractedClaim objects."""
    if not isinstance(payload, dict) or not isinstance(payload.get('claims'), list):
        raise ValueError('LLM payload is missing a claims list.')

    claims = []
    seen_texts = set()
    for index, item in enumerate(payload['claims']):
        if not isinstance(item, dict):
            continue
        text = item.get('text')
        if not isinstance(text, str) or not text.strip():
            continue
        # Never invent content: the claim must be a verbatim excerpt of the response.
        span = _span_in_original(response_text, text)
        if span is None:
            continue
        normalized_text = ' '.join(text.split())
        if normalized_text in seen_texts:
            continue
        seen_texts.add(normalized_text)
        ambiguous = bool(item.get('ambiguous', False))
        needs_context = bool(item.get('needs_context', ambiguous))
        claims.append(ExtractedClaim(
            claim_id=f'claim-{len(claims) + 1:03d}',
            text=normalized_text,
            source_span=span,
            claim_type=_classify_category(item.get('category')),
            category=_classify_category(item.get('category')),
            ambiguous=ambiguous,
            needs_context=needs_context,
        ))
        if len(claims) >= 50:
            break
    return claims


def _call_gemini_json(api_key, model, base_url, timeout, prompt, response_text):
    """Call Gemini with JSON output and parse the payload. Raises on any failure."""
    contents = [{'role': 'user', 'parts': [{'text': f"{prompt}\n\nResponse to extract claims from:\n{response_text}"}]}]
    url = f"{base_url}/models/{quote(model, safe='')}:generateContent"
    payload = {
        'contents': contents,
        'generationConfig': {
            'responseMimeType': 'application/json',
            'temperature': 0,
            'maxOutputTokens': 2048,
        },
    }
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json', 'x-goog-api-key': api_key},
        method='POST',
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        body = json.loads(response.read().decode('utf-8'))
    text = body['candidates'][0]['content']['parts'][0]['text']
    return json.loads(text)


def extract_claims_with_llm(
    response: str,
    question=None,
    assistant_type=None,
    api_key=None,
    model=None,
    base_url=None,
    timeout=None,
):
    """
    Extract claims using Gemini when configured, otherwise fall back to the
    deterministic extractor. Returns a list of ExtractedClaim. Never raises for
    LLM failures; it degrades gracefully to the deterministic path.
    """
    if not isinstance(response, str) or not response.strip():
        raise ValueError('response must be non-empty text.')

    cfg = _resolve_llm_config(api_key=api_key, model=model, base_url=base_url, timeout=timeout)
    if not _llm_extraction_enabled(cfg):
        return extract_claims(response)

    try:
        payload = _call_gemini_json(
            api_key=cfg['api_key'],
            model=cfg['model'],
            base_url=cfg['base_url'],
            timeout=cfg['timeout'],
            prompt=_LLM_CLAIM_PROMPT,
            response_text=response,
        )
        claims = _build_claims_from_payload(payload, response)
        if not claims:
            # Model returned nothing usable; fall back rather than invent or drop silently.
            return extract_claims(response)
        return claims
    except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError, ValueError,
            KeyError, IndexError, TypeError, json.JSONDecodeError):
        return extract_claims(response)


def _llm_extraction_enabled(cfg):
    """LLM extraction is opt-in: enabled only when explicitly configured AND a key exists."""
    if not cfg['configured']:
        return False
    flag = os.environ.get('VERIFICATION_LLM_CLAIMS', '').strip().lower()
    return flag in {'1', 'true', 'yes', 'on'}


def _resolve_llm_config(api_key=None, model=None, base_url=None, timeout=None):
    """Resolve Gemini configuration, falling back to environment variables."""
    if api_key is None:
        api_key = os.environ.get('GEMINI_API_KEY', '').strip()
    if model is None:
        model = os.environ.get('GEMINI_MODEL', '').strip() or 'gemini-1.5-flash'
    if base_url is None:
        base_url = os.environ.get('GEMINI_BASE_URL', '').strip() or 'https://generativelanguage.googleapis.com/v1beta'
    if timeout is None:
        try:
            timeout = max(5, min(120, int(os.environ.get('AI_TIMEOUT_SECONDS', 45))))
        except ValueError:
            timeout = 45
    return {
        'configured': bool(api_key),
        'api_key': api_key,
        'model': model,
        'base_url': base_url.rstrip('/'),
        'timeout': timeout,
    }
