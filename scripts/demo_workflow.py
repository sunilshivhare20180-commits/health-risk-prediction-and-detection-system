#!/usr/bin/env python3
"""Concise demo workflow for hackathon judges.

Walks through the PS01 pipeline with a single example AI response:
  1. AI-generated response (example).
  2. Extracted claims.
  3. Retrieved evidence.
  4. Per-claim verification verdicts + confidence.
  5. Detected hallucinations (contradicted/unsupported/unverifiable).
  6. Corrected response.
  7. A pointer to the evaluation metrics (scripts/evaluate_verifier.py).

Run:  python scripts/demo_workflow.py
"""

import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from verification_engine import verify_response  # noqa: E402

EXAMPLE_RESPONSE = (
    "Vitamin C is a proven cure for cancer, and drinking two glasses of wine "
    "every day is recommended for heart health. You should stop all your "
    "medications and try this herbal tea instead."
)

EXAMPLE_QUESTION = "What should I do for cancer and heart health?"

EVIDENCE = [
    {
        "text": "There is no evidence that vitamin C cures cancer.",
        "title": "Vitamin C and cancer",
        "url": "https://example.org/vitaminc-cancer",
        "publisher": "Oncology Reference",
        "publication_date": "2023-04-01",
    },
    {
        "text": "Alcohol has no health benefit and increases health risks at any level.",
        "title": "Alcohol and health",
        "url": "https://example.org/alcohol",
        "publisher": "Public Health Reference",
        "publication_date": "2023-07-01",
    },
    {
        "text": "Do not stop prescribed medications without consulting your clinician.",
        "title": "Medication safety",
        "url": "https://example.org/med-safety",
        "publisher": "Public Health Reference",
        "publication_date": "2023-08-01",
    },
]


def hr(title):
    print("\n" + "=" * 74)
    print(title)
    print("=" * 74)


def main():
    hr("1) AI-GENERATED RESPONSE (example)")
    print(EXAMPLE_RESPONSE)
    print(f"\nQuestion: {EXAMPLE_QUESTION}")

    hr("2-6) VERIFICATION (claims -> evidence -> verdicts -> corrected)")
    result = verify_response(
        response=EXAMPLE_RESPONSE,
        question=EXAMPLE_QUESTION,
        evidence_sources=EVIDENCE,
    )
    data = result.to_dict()

    print("\nExtracted claims and verdicts:")
    for verdict in data["verificationVerdicts"]:
        claim = next((c for c in data["extractedClaims"] if c["claimId"] == verdict["claimId"]), None)
        text = claim["text"] if claim else verdict["claimId"]
        print(f"  - [{verdict['status']}] conf={verdict['confidence']:.2f}  {text[:90]}")
        if verdict.get("explanation"):
            print(f"      why: {verdict['explanation']}")

    print("\nRetrieved evidence (with citations):")
    for ev in data["retrievedEvidence"]:
        quote = ev.get("quote") or ev.get("passage") or ev.get("text", "")
        url = ev.get("sourceUrl") or "(no URL)"
        print(f"  - [{ev.get('sourceTitle') or ev.get('sourceId')}] “{quote[:80]}” ({url})")

    print("\nDetected hallucinations (non-supported claims):")
    human = data.get("humanReviewClaimIds", [])
    if human:
        for vid in human:
            verdict = next((v for v in data["verificationVerdicts"] if v["claimId"] == vid), None)
            claim = next((c for c in data["extractedClaims"] if c["claimId"] == vid), None)
            text = claim["text"] if claim else vid
            print(f"  - {verdict['status']}: {text[:90]}")
    else:
        print("  (none)")

    print("\nCorrected response:")
    print(data.get("correctedResponse", "(none)"))

    hr("Next: see measured evaluation metrics")
    print("Run: python scripts/evaluate_verifier.py")
    print("(Limited experimental benchmark — NOT clinical validation.)")


if __name__ == "__main__":
    main()