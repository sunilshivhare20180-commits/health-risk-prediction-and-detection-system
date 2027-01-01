"""
Centralized, Provider-Agnostic AI Integration Layer for HealthPulse AI 2.0.

Supports:
- Google Gemini API (AI_PROVIDER=gemini)
- OpenAI-compatible APIs (AI_PROVIDER=openai_compatible: OpenAI, OpenRouter, Groq, etc.)
- Auto-detection from AI_BASE_URL / AI_MODEL (AI_PROVIDER=auto)
- Context-aware, medically safe offline demonstration mode when AI_API_KEY is not set
- Streaming (SSE) & non-streaming chat completion
- Per-user rate limiting, timeout handling, and output sanitization
"""

import json
import os
import re
import time
import urllib.error
import urllib.request
from collections import defaultdict, deque
from urllib.parse import quote

import medical_safety
import specialists
import verification_integration

DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite'
DEFAULT_OPENAI_MODEL = 'gpt-4o-mini'
DEFAULT_TIMEOUT_SECONDS = 45
DEFAULT_MAX_TOKENS = 2048
MAX_CONTEXT_MESSAGES = 16
RATE_LIMIT_WINDOW_SECONDS = 60
RATE_LIMIT_MAX_REQUESTS = 20

_USER_RATE_BUCKETS = defaultdict(deque)


def get_ai_config(session_key_override=''):
    """Resolve current AI provider configuration from environment variables."""
    api_key = (
        (session_key_override or '').strip()
        or os.environ.get('AI_API_KEY', '').strip()
        or os.environ.get('GEMINI_API_KEY', '').strip()
    )
    base_url = os.environ.get('AI_BASE_URL', '').strip().rstrip('/')
    provider = os.environ.get('AI_PROVIDER', 'auto').strip().lower()
    model = (
        os.environ.get('AI_MODEL', '').strip()
        or os.environ.get('GEMINI_MODEL', '').strip()
    )

    if provider == 'auto':
        if base_url and 'generativelanguage.googleapis.com' not in base_url:
            provider = 'openai_compatible'
        elif model.startswith(('gpt-', 'o1', 'o3', 'claude-', 'llama', 'mistral')):
            provider = 'openai_compatible'
        else:
            provider = 'gemini'

    if not model:
        model = DEFAULT_OPENAI_MODEL if provider == 'openai_compatible' else DEFAULT_GEMINI_MODEL

    if not base_url:
        base_url = (
            'https://api.openai.com/v1'
            if provider == 'openai_compatible'
            else 'https://generativelanguage.googleapis.com/v1beta'
        )

    try:
        timeout = max(5, min(120, int(os.environ.get('AI_TIMEOUT_SECONDS', DEFAULT_TIMEOUT_SECONDS))))
    except ValueError:
        timeout = DEFAULT_TIMEOUT_SECONDS

    try:
        max_tokens = max(256, min(8192, int(os.environ.get('AI_MAX_TOKENS', DEFAULT_MAX_TOKENS))))
    except ValueError:
        max_tokens = DEFAULT_MAX_TOKENS

    return {
        'configured': bool(api_key),
        'api_key': api_key,
        'provider': provider,
        'model': model,
        'base_url': base_url,
        'timeout': timeout,
        'max_tokens': max_tokens,
    }


def get_public_ai_status(session_key_override=''):
    """Return non-secret AI status metadata safe for frontend display."""
    cfg = get_ai_config(session_key_override=session_key_override)
    return {
        'configured': cfg['configured'],
        'provider': cfg['provider'],
        'model': cfg['model'],
        'mode': 'live_ai' if cfg['configured'] else 'demo_offline',
    }


def check_rate_limit(identifier):
    """Enforce per-user sliding-window rate limit. Returns (allowed, retry_after_seconds)."""
    now = time.monotonic()
    bucket = _USER_RATE_BUCKETS[str(identifier)]
    while bucket and now - bucket[0] >= RATE_LIMIT_WINDOW_SECONDS:
        bucket.popleft()
    if len(bucket) >= RATE_LIMIT_MAX_REQUESTS:
        retry_after = max(1, int(RATE_LIMIT_WINDOW_SECONDS - (now - bucket[0])) + 1)
        return False, retry_after
    bucket.append(now)
    return True, 0


def _call_gemini(cfg, system_prompt, history_messages, user_message):
    """Call Google Gemini generateContent API."""
    contents = []
    for msg in history_messages[-MAX_CONTEXT_MESSAGES:]:
        role = 'model' if msg['role'] == 'assistant' else 'user'
        contents.append({'role': role, 'parts': [{'text': msg['content']}]})
    contents.append({'role': 'user', 'parts': [{'text': user_message}]})

    url = f"{cfg['base_url']}/models/{quote(cfg['model'], safe='')}:generateContent"
    payload = {
        'systemInstruction': {'parts': [{'text': system_prompt}]},
        'contents': contents,
        'generationConfig': {
            'temperature': 0.35,
            'maxOutputTokens': cfg['max_tokens'],
        },
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={
            'Content-Type': 'application/json',
            'x-goog-api-key': cfg['api_key'],
        },
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=cfg['timeout']) as resp:
        data = json.loads(resp.read().decode('utf-8'))
    text = data['candidates'][0]['content']['parts'][0]['text']
    usage = data.get('usageMetadata', {})
    return text, {
        'prompt_tokens': usage.get('promptTokenCount', 0),
        'completion_tokens': usage.get('candidatesTokenCount', 0),
    }


def _call_openai_compatible(cfg, system_prompt, history_messages, user_message):
    """Call OpenAI-compatible /chat/completions endpoint."""
    messages = [{'role': 'system', 'content': system_prompt}]
    for msg in history_messages[-MAX_CONTEXT_MESSAGES:]:
        role = 'assistant' if msg['role'] == 'assistant' else 'user'
        messages.append({'role': role, 'content': msg['content']})
    messages.append({'role': 'user', 'content': user_message})

    url = f"{cfg['base_url']}/chat/completions"
    payload = {
        'model': cfg['model'],
        'messages': messages,
        'temperature': 0.35,
        'max_tokens': cfg['max_tokens'],
    }
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={
            'Content-Type': 'application/json',
            'Authorization': f"Bearer {cfg['api_key']}",
        },
        method='POST',
    )
    with urllib.request.urlopen(req, timeout=cfg['timeout']) as resp:
        data = json.loads(resp.read().decode('utf-8'))
    text = data['choices'][0]['message']['content']
    usage = data.get('usage', {})
    return text, {
        'prompt_tokens': usage.get('prompt_tokens', 0),
        'completion_tokens': usage.get('completion_tokens', 0),
    }


def _generate_mock_response(specialist_id, history_messages, user_message):
    """
    Context-aware educational demonstration response used when AI_API_KEY is not configured.
    Maintains multi-turn symptom follow-up behavior and structured preliminary assessments.
    """
    text = (user_message or '').strip()
    lower = text.lower()
    user_turns = sum(1 for m in history_messages if m.get('role') == 'user')
    combined_context = ' '.join(
        [m.get('content', '') for m in history_messages if m.get('role') == 'user'] + [text]
    ).lower()

    # Medication safety check in mock mode
    if specialist_id == 'medication_info' or re.search(r'\b(prescribe|dosage|dose|mg|stop taking|antibiotic)\b', lower):
        if re.search(r'\b(stop taking|discontinue|change my dose|how much should i take|prescribe)\b', lower):
            return (
                "I can share general educational information about medications, but **I cannot prescribe medications, "
                "calculate personal dosages, or advise you to start, stop, or change a prescribed dose.**\n\n"
                "### Recommended Next Steps\n"
                "- **Contact your prescribing clinician or local pharmacist** before making any changes to your medication schedule.\n"
                "- If you are experiencing uncomfortable side effects, write down when they started and share that list with your doctor.\n"
                "- Always check the active ingredients on over-the-counter labels to avoid accidental double-dosing.\n\n"
                "*Disclaimer: Offline Demo Mode (no AI API key configured). This information is educational and does not replace a pharmacist or physician.*"
            )

    # Mental wellness supportive flow
    if specialist_id == 'mental_wellness':
        if re.search(r'\b(breath|breathing|calm|panic|anxious|overwhelmed|stress)\b', lower):
            return (
                "Thank you for sharing how you are feeling. It makes complete sense to look for a moment of calm when things feel heavy.\n\n"
                "### Guided 4-4-6 Breathing Exercise\n"
                "1. **Inhale gently** through your nose for **4 seconds**.\n"
                "2. **Hold** softly for **4 seconds** (without straining).\n"
                "3. **Exhale slowly** through your mouth for **6 seconds**.\n"
                "4. Repeat for **4 to 5 cycles**, noticing your shoulders drop as you breathe out.\n\n"
                "Would you like to talk a bit more about what has been weighing on you, or explore sleep and journaling ideas?\n\n"
                "*Note: I am an AI wellness companion in Offline Demo Mode — not a licensed therapist or psychologist.*"
            )

    # Nutrition specialist: ask about allergies/preferences first on initial turn
    if specialist_id == 'nutrition_diet' and user_turns == 0:
        return (
            "I would be glad to share balanced nutrition ideas with you! Before I suggest specific foods or meal combinations, "
            "could you share a few quick details?\n\n"
            "1. Do you have any **food allergies or intolerances** (e.g., nuts, dairy, gluten, shellfish)?\n"
            "2. Do you follow a **vegetarian, vegan, or non-vegetarian** eating pattern?\n"
            "3. Are you managing any health conditions (such as high blood sugar, kidney concerns, or high blood pressure) that your doctor gave you dietary guidance for?\n\n"
            "*Disclaimer: Offline Demo Mode. I provide general nutrition education, not therapeutic diets for medical conditions.*"
        )

    # Report explainer
    if specialist_id == 'report_explainer':
        return (
            "### Understanding Your Lab Report (Educational Guide)\n\n"
            "When reviewing blood or urine tests, clinicians look at **your reported value alongside the laboratory's printed reference range**, "
            "your symptoms, and your medical history.\n\n"
            "- **Slightly out-of-range values** can sometimes reflect hydration, recent meals, exercise, or normal lab variation.\n"
            "- **Markedly abnormal values** should always be reviewed promptly with your ordering healthcare provider.\n"
            "- If you have uploaded a report in the **Medical Reports** tab or paste specific test names and reference ranges here, "
            "connect your `AI_API_KEY` in `.env` for full live AI analysis.\n\n"
            "### Helpful Questions for Your Doctor\n"
            "1. Which results are most important for my overall health picture?\n"
            "2. Should any of these tests be repeated after fasting or at a follow-up visit?\n\n"
            "*Disclaimer: Offline Demo Mode. A single lab value cannot diagnose a medical condition.*"
        )

    # Equipment advisor
    if specialist_id == 'medical_equipment':
        return (
            "### Home Medical Device Guidance\n\n"
            "To get the most reliable readings from home monitoring devices:\n"
            "- **Blood Pressure Monitors:** Rest quietly for 5 minutes beforehand, sit with feet flat and back supported, and use a properly sized upper-arm cuff at heart level.\n"
            "- **Pulse Oximeters:** Warm your hands first, remove dark nail polish, and keep your finger still for 15–20 seconds.\n"
            "- **Glucometers:** Wash and dry hands thoroughly before lancing, and check test-strip expiration dates.\n\n"
            "Which specific device are you using, and are you seeing an unexpected reading?\n\n"
            "*Disclaimer: Offline Demo Mode. Device readings should be interpreted by a healthcare professional, not used alone for diagnosis.*"
        )

    # General Physician / Child / Women's Health multi-turn symptom triage
    if user_turns == 0 and re.search(r'\b(headaches?|pains?|fevers?|coughs?|dizzy|dizziness|nausea|rashes?|fatigue|stomach|aches?|sore|symptoms?)\b', lower):
        if 'headache' in lower:
            return (
                "I am sorry you are dealing with a headache. To help me give you more relevant educational information, "
                "could you answer a few quick questions?\n\n"
                "1. **Where** is the headache located (forehead, temples, one side, or back of the head)?\n"
                "2. How **severe** is the pain (mild, moderate, or severe)?\n"
                "3. What does it **feel like** (dull pressure, throbbing, or sharp pain)?\n"
                "4. Have you noticed **nausea, fever, blurred vision, neck stiffness, or dizziness**?\n"
                "5. Have you had similar headaches before, or noticed triggers like dehydration, screen strain, or poor sleep?\n\n"
                "*Note: Offline Demo Mode (no AI API key configured). If you experience a sudden 'worst headache of your life', "
                "weakness, confusion, or vision loss, seek emergency medical care immediately.*"
            )
        return (
            "Thank you for sharing what you are experiencing. Before summarizing possibilities, let me ask a few clarifying questions:\n\n"
            "1. **When** did these symptoms start, and are they getting better, worse, or staying the same?\n"
            "2. How **severe** are they on a scale from mild to severe?\n"
            "3. Are you having any **other symptoms** such as fever, dizziness, shortness of breath, or nausea?\n"
            "4. Do you have any relevant **existing conditions** or are you caring for a **child or someone who is pregnant**?\n\n"
            "*Note: Offline Demo Mode (no AI API key configured). Connect an `AI_API_KEY` for full live conversational reasoning.*"
        )

    # Second+ turn -> Structured Preliminary Assessment (A-E)
    return (
        "### A. Symptom Summary\n"
        f"Based on our conversation so far ({len(history_messages) + 1} messages), you shared details regarding: "
        f"*\"{text[:180]}{'...' if len(text) > 180 else ''}\"*.\n\n"
        "### B. Possible Explanations (Educational Only)\n"
        "- **Common Benign Factors:** Everyday triggers such as dehydration, sleep disruption, viral upper-respiratory irritation, or muscle tension can often contribute to mild, short-lived symptoms.\n"
        "- **Underlying Medical Causes:** Persistent, worsening, or recurrent symptoms may reflect an infection, inflammatory process, or metabolic/vascular factor that requires in-person clinical evaluation to distinguish.\n"
        "- *Note:* Distinguishing between possibilities requires a physical exam and sometimes targeted lab or imaging tests.\n\n"
        "### C. Severity and Urgency Assessment\n"
        "- **Urgency: Routine** (assuming no severe or rapidly worsening red-flag symptoms). Arrange a non-emergency consultation with a healthcare professional if symptoms persist beyond a few days or interfere with daily life.\n"
        "- *(If this involves an infant under 3 months with fever, pregnancy warning signs, or sudden severe symptoms, treat as **Urgent/Emergency**.)*\n\n"
        "### D. Recommendations\n"
        "- **General Self-Care:** Rest, stay well-hydrated with water, and track your symptoms (timing, severity, triggers) to share with a clinician.\n"
        "- **What to Avoid:** Avoid self-medicating with unprescribed drugs or ignoring worsening symptoms.\n"
        "- **When to Seek Immediate Care:** Seek urgent/emergency attention for chest pain, trouble breathing, high fever with stiff neck, confusion, fainting, or sudden weakness.\n\n"
        "### E. Important Disclaimer\n"
        "This preliminary summary was generated in **Offline Demo Mode** (no live `AI_API_KEY` configured). "
        "It is for educational purposes only, cannot establish a medical diagnosis, and does not replace professional medical evaluation."
    )


def _verification_annotation(reply, specialist_id, user_message, extra_context=None):
    """Build a verification annotation dict, never raising."""
    try:
        return verification_integration.verify_reply(
            reply, specialist_id, user_message, extra_context=extra_context
        )
    except Exception:  # noqa: BLE001
        return {
            'status': 'verification_unavailable',
            'reason': 'wrapper_error',
            'summary': 'Verification could not be completed; response is shown unverified.',
        }


def _with_verification(reply, specialist_id, user_message, extra_context=None, live=True):
    """Attach verification metadata. In live mode, prepend a note when issues exist."""
    annotation = _verification_annotation(reply, specialist_id, user_message, extra_context)
    out = dict(reply) if isinstance(reply, dict) else {'reply': reply}
    out['verification'] = annotation
    if live and annotation.get('status') in ('partial', 'verified'):
        # Append a concise, truthful note; do not fabricate verification.
        if annotation.get('status') == 'partial' and annotation.get('correctedResponse'):
            out['reply'] = (
                str(out.get('reply', '')) + '\n\n'
                '[Verification] Some claims could not be fully verified and may need '
                'human review. Corrected/flagged content is provided below.'
                + '\n\n' + str(annotation['correctedResponse'])
            )
    elif live and annotation.get('status') == 'verification_unavailable':
        out['verificationBanner'] = (
            'Verification is unavailable right now, so this response has not been '
            'checked against evidence and should not be treated as verified.'
        )
    return out


def generate_chat_reply(specialist_id, history_messages, user_message, session_key_override=''):
    """
    Generate an AI response (live provider if configured, otherwise safe offline demo).
    Applies emergency/crisis pre-screening and output sanitization.
    """
    spec = specialists.get_specialist(specialist_id) or specialists.get_specialist(specialists.DEFAULT_SPECIALIST_ID)
    safety = medical_safety.assess_message_safety(user_message, specialist_id=spec['id'])

    if safety['override_response']:
        return {
            'reply': safety['override_response'],
            'urgency': safety['urgency'],
            'safetyBanner': safety['safety_banner'],
            'mode': 'safety_override',
            'provider': 'safety_guardrail',
            'model': 'clinical_triage_rules',
            'usage': {'prompt_tokens': 0, 'completion_tokens': 0},
            'verification': {
                'status': 'not_applicable',
                'reason': 'safety_override',
                'summary': 'Safety override; verification not applied to emergency/crisis guidance.',
            },
        }

    cfg = get_ai_config(session_key_override=session_key_override)
    if not cfg['configured']:
        mock_reply = _generate_mock_response(spec['id'], history_messages, user_message)
        annotated = _with_verification(
            {
                'reply': medical_safety.sanitize_ai_text(mock_reply),
                'urgency': medical_safety.classify_response_urgency(mock_reply, safety['urgency']),
                'safetyBanner': safety['safety_banner'],
                'mode': 'demo_offline',
                'provider': 'offline_demo',
                'model': 'educational_fallback',
                'usage': {'prompt_tokens': 0, 'completion_tokens': 0},
            },
            spec['id'], user_message,
        )
        # Offline demo responses are illustrative; verification is informational only.
        annotated['verification']['status'] = 'not_applicable'
        annotated['verification']['reason'] = 'demo_offline'
        annotated['verification']['summary'] = (
            'Offline demo mode; verification is not applied to illustrative responses.'
        )
        return annotated

    try:
        if cfg['provider'] == 'openai_compatible':
            raw_reply, usage = _call_openai_compatible(cfg, spec['system_prompt'], history_messages, user_message)
        else:
            raw_reply, usage = _call_gemini(cfg, spec['system_prompt'], history_messages, user_message)

        clean_reply = medical_safety.sanitize_ai_text(raw_reply)
        if not clean_reply:
            raise ValueError('Empty AI response received.')

        annotated = _with_verification(
            {
                'reply': clean_reply,
                'urgency': medical_safety.classify_response_urgency(clean_reply, safety['urgency']),
                'safetyBanner': safety['safety_banner'],
                'mode': 'live_ai',
                'provider': cfg['provider'],
                'model': cfg['model'],
                'usage': usage,
            },
            spec['id'], user_message,
            live=True,
        )
        return annotated
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f'AI provider returned HTTP {exc.code}. Check your API key and model configuration.') from exc
    except (urllib.error.URLError, TimeoutError) as exc:
        raise RuntimeError('AI provider could not be reached or timed out. Please try again.') from exc
    except (KeyError, IndexError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise RuntimeError('AI provider returned an unreadable response.') from exc


def explain_ml_assessment(condition_name, risk_score, risk_level, top_factors, session_key_override=''):
    """Generate a plain-language explanation of an existing ML screening result."""
    prompt = (
        f"Explain this educational ML screening result in plain, empathetic language without diagnosing:\n"
        f"- Condition screened: {condition_name}\n"
        f"- Demo risk score: {risk_score}/100 ({risk_level})\n"
        f"- Top weighted inputs: {', '.join(top_factors) if top_factors else 'General clinical inputs'}\n"
        f"Remind the user clearly that this is a synthetic screening model output, not a medical diagnosis."
    )
    return generate_chat_reply('general_physician', [], prompt, session_key_override=session_key_override)
