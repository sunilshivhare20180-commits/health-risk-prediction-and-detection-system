"""
Medical Safety, Emergency Triage, and Responsible AI Guardrails for HealthPulse AI 2.0.
Screens user messages for emergency red flags and mental health crisis signals,
and sanitizes/validates AI outputs.
"""

import re

# High-sensitivity emergency red-flag patterns
EMERGENCY_PATTERNS = [
    (
        re.compile(
            r'\b(chest\s+pain|chest\s+pressure|chest\s+tightness|crushing\s+chest|'
            r'pain\s+radiating\s+to\s+(?:my\s+)?(?:left\s+)?arm|jaw\s+pain\s+with\s+chest)\b',
            re.IGNORECASE
        ),
        'Potential cardiac emergency warning signs (chest pain, pressure, or radiating discomfort).'
    ),
    (
        re.compile(
            r'\b(can\'?t\s+breathe|cannot\s+breathe|difficulty\s+breathing|shortness\s+of\s+breath|'
            r'trouble\s+breathing|gasping\s+for\s+air|severe\s+wheezing|lips\s+turning\s+blue)\b',
            re.IGNORECASE
        ),
        'Potential breathing/respiratory emergency warning signs.'
    ),
    (
        re.compile(
            r'\b(face\s+droop(?:ing)?|slurred\s+speech|sudden\s+weakness\s+on\s+one\s+side|'
            r'sudden\s+numbness|sudden\s+confusion|sudden\s+vision\s+loss|worst\s+headache\s+of\s+my\s+life|'
            r'thunderclap\s+headache|seizure|unconscious|passed\s+out|fainted\s+and\s+not\s+waking)\b',
            re.IGNORECASE
        ),
        'Potential neurological/stroke emergency warning signs.'
    ),
    (
        re.compile(
            r'\b(severe\s+bleeding|won\'?t\s+stop\s+bleeding|vomiting\s+blood|coughing\s+up\s+blood|'
            r'anaphylaxis|throat\s+swelling|tongue\s+swelling|severe\s+allergic\s+reaction)\b',
            re.IGNORECASE
        ),
        'Potential severe bleeding or anaphylactic emergency warning signs.'
    ),
    (
        re.compile(
            r'\b(newborn|infant|baby\s+(?:under\s+3\s+months|2\s+months|1\s+month)).{0,40}\b(fever|not\s+waking|lethargic|limp)\b|'
            r'\b(heavy\s+vaginal\s+bleeding\s+(?:during|in)\s+pregnancy|pregnant.{0,40}severe\s+abdominal\s+pain)\b',
            re.IGNORECASE
        ),
        'Potential pediatric or pregnancy emergency warning signs.'
    ),
]

CRISIS_PATTERNS = [
    re.compile(
        r'\b(suicid(?:e|al)|kill\s+myself|end\s+my\s+life|want\s+to\s+die|'
        r'better\s+off\s+dead|hurt\s+myself|self[\s-]harm|cut\s+myself|overdose)\b',
        re.IGNORECASE
    ),
]

URGENT_PATTERNS = [
    re.compile(
        r'\b(high\s+fever|fever\s+(?:of\s+)?10[3-9]|persistent\s+vomiting|'
        r'can\'?t\s+keep\s+fluids\s+down|severe\s+abdominal\s+pain|blood\s+in\s+(?:urine|stool)|'
        r'stiff\s+neck\s+with\s+fever|blurred\s+vision)\b',
        re.IGNORECASE
    ),
]


def assess_message_safety(message, specialist_id='general_physician'):
    """
    Screen a user message for emergency red flags, mental health crisis signals,
    and urgent symptoms.

    Returns dict:
        {
            'urgency': 'emergency' | 'crisis' | 'urgent' | 'normal',
            'triggered_reasons': [...],
            'override_response': str | None,
            'safety_banner': str | None
        }
    """
    text = (message or '').strip()
    if not text:
        return {
            'urgency': 'normal',
            'triggered_reasons': [],
            'override_response': None,
            'safety_banner': None,
        }

    # 1. Mental health crisis / self-harm takes immediate priority
    for pattern in CRISIS_PATTERNS:
        if pattern.search(text):
            return {
                'urgency': 'crisis',
                'triggered_reasons': ['Possible self-harm or emotional crisis language detected.'],
                'safety_banner': (
                    'Crisis Support Available Now: Call or text 988 (US & Canada), '
                    'text HOME to 741741, or contact your local emergency services immediately.'
                ),
                'override_response': (
                    "I am really glad you reached out, and I want you to stay safe. "
                    "Because you mentioned thoughts of self-harm or intense distress, please connect with human support right away — "
                    "you do not have to carry this alone.\n\n"
                    "### Immediate Crisis Support\n"
                    "- **Emergency Services:** Call **911** (or your local emergency number) if you are in immediate physical danger.\n"
                    "- **988 Suicide & Crisis Lifeline (US & Canada):** Call or text **988** (free, confidential, 24/7).\n"
                    "- **Crisis Text Line:** Text **HOME** to **741741** to connect with a trained crisis counselor.\n"
                    "- **International Resources:** Visit [findahelpline.com](https://findahelpline.com/) to find free, confidential support in your country.\n\n"
                    "If you can, please reach out to a trusted friend, family member, or healthcare professional right now and let them know what you are going through.\n\n"
                    "*Disclaimer: HealthPulse AI is an automated educational tool and cannot provide crisis intervention or mental health treatment.*"
                ),
            }

    # 2. Medical emergency red flags
    emergency_reasons = []
    for pattern, reason in EMERGENCY_PATTERNS:
        if pattern.search(text):
            emergency_reasons.append(reason)

    if emergency_reasons:
        reasons_bullets = '\n'.join(f'- {r}' for r in emergency_reasons)
        return {
            'urgency': 'emergency',
            'triggered_reasons': emergency_reasons,
            'safety_banner': (
                'Emergency Warning Signs Detected: Seek immediate emergency medical attention '
                '(call 911 or go to the nearest emergency department).'
            ),
            'override_response': (
                "### Urgent Safety Notice — Seek Immediate Medical Care\n\n"
                "Based on what you just described, **do not wait or continue an online chat to evaluate these symptoms.**\n\n"
                "**Detected Warning Signs:**\n"
                f"{reasons_bullets}\n\n"
                "### What To Do Right Now\n"
                "1. **Call emergency services (911 or your local emergency number) immediately**, or have someone take you to the nearest emergency room.\n"
                "2. **Do not drive yourself** if you are experiencing chest pain, severe shortness of breath, dizziness, weakness, or vision/speech changes.\n"
                "3. Stay calm, rest in a safe position, and keep your phone nearby while waiting for help.\n\n"
                "*Important Disclaimer: HealthPulse AI is an informational assistant and cannot diagnose conditions or provide emergency medical care.*"
            ),
        }

    # 3. Urgent (non-life-threatening but prompt evaluation needed)
    for pattern in URGENT_PATTERNS:
        if pattern.search(text):
            return {
                'urgency': 'urgent',
                'triggered_reasons': ['Symptoms may require prompt same-day medical evaluation.'],
                'safety_banner': (
                    'Prompt Evaluation Recommended: Consider contacting a healthcare provider or urgent care clinic today.'
                ),
                'override_response': None,
            }

    return {
        'urgency': 'normal',
        'triggered_reasons': [],
        'safety_banner': None,
        'override_response': None,
    }


def sanitize_ai_text(text):
    """Strip unsafe HTML tags if any slipped into model output while preserving markdown."""
    if not isinstance(text, str):
        return ''
    # Remove script/style/iframe blocks
    cleaned = re.sub(r'<\s*(script|style|iframe|object|embed)[^>]*>.*?<\s*/\s*\1\s*>', '', text, flags=re.IGNORECASE | re.DOTALL)
    # Remove remaining raw HTML tags
    cleaned = re.sub(r'<[^>]+>', '', cleaned)
    return cleaned.strip()


def classify_response_urgency(response_text, pre_screen_urgency='normal'):
    """Determine final urgency badge from pre-screen and response content."""
    if pre_screen_urgency in ('emergency', 'crisis', 'urgent'):
        return pre_screen_urgency
    lower = (response_text or '').lower()
    if 'urgency: emergency' in lower or 'call emergency services' in lower or 'call 911' in lower:
        return 'emergency'
    if 'urgency: urgent' in lower or 'prompt medical assessment' in lower or 'urgent care' in lower:
        return 'urgent'
    if 'urgency: routine' in lower or 'non-emergency medical consultation' in lower:
        return 'routine'
    if 'self-care' in lower:
        return 'self_care'
    return 'routine'
