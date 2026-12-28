#!/usr/bin/env python3
"""Evaluation harness for the HealthPulse claim-verification engine.

Runs the benchmark dataset (scripts/benchmark_dataset.json) through the real
verifier and reports measured metrics. This is a LIMITED EXPERIMENTAL
evaluation, NOT clinical validation.

Usage:
    python scripts/evaluate_verifier.py
    python scripts/evaluate_verifier.py --dataset scripts/benchmark_dataset.json
    python scripts/evaluate_verifier.py --json-out eval_report.json
"""

import argparse
import json
import os
import sys
import time
from collections import Counter, defaultdict

# Ensure the project root is importable when run from anywhere.
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from verification_engine import verify_response  # noqa: E402

STATUSES = ['SUPPORTED', 'CONTRADICTED', 'UNSUPPORTED', 'UNVERIFIABLE']


def load_dataset(path):
    with open(path, encoding='utf-8') as handle:
        data = json.load(handle)
    cases = data.get('cases', data if isinstance(data, list) else [])
    return data.get('_meta', {}), cases


def predict_case(case):
    """Run the verifier on one case and return per-claim predicted statuses."""
    response = case['response']
    result = verify_response(
        response=response,
        question=case.get('question'),
        evidence_sources=case.get('evidence_sources'),
    )
    verdicts = result.verification_verdicts
    # Map each verdict to its claim text so compound cases can be checked by
    # matching the expected clause. For single-claim cases there is one verdict.
    return result, verdicts


def expected_for_case(case, verdicts):
    """Determine expected statuses aligned to verdicts.

    For compound/contradictory-evidence cases, we evaluate whether the expected
    status appears among the verdicts (lenient) and additionally score strict
    single-claim alignment when there is exactly one verdict.
    """
    expected = case['expected_status']
    if len(verdicts) == 1:
        return [expected]
    # Multi-claim: expect the target status to appear somewhere.
    return [expected]


def evaluate(cases):
    rows = []
    latencies = []
    for case in cases:
        started = time.perf_counter()
        try:
            result, verdicts = predict_case(case)
            error = None
        except Exception as exc:  # noqa: BLE001
            result, verdicts, error = None, [], str(exc)
        latencies.append(time.perf_counter() - started)

        predicted = [v.status for v in verdicts]
        expected_list = expected_for_case(case, verdicts)
        expected = expected_list[0]

        # Strict: single verdict must equal expected.
        if len(verdicts) == 1:
            strict_ok = (verdicts[0].status == expected)
        else:
            # Lenient: expected status present among verdicts.
            strict_ok = (expected in predicted)

        # Citation validity: all citations valid and quotes exact.
        citation_valid = True
        if result is not None:
            for citation in result.citations:
                if not citation.valid:
                    citation_valid = False
                    break

        rows.append({
            'id': case['id'],
            'category': case['category'],
            'expected': expected,
            'predicted': predicted,
            'predicted_primary': predicted[0] if predicted else None,
            'strict_ok': strict_ok,
            'citation_valid': citation_valid,
            'error': error,
        })
    return rows, latencies


def confusion_matrix(rows):
    matrix = {exp: {pred: 0 for pred in STATUSES} for exp in STATUSES}
    for row in rows:
        # Use primary prediction for the matrix.
        pred = row['predicted_primary'] or 'UNVERIFIABLE'
        matrix[row['expected']][pred] = matrix.get(row['expected'], {}).get(pred, 0) + 1
    return matrix


def prf(tp, fp, fn):
    precision = tp / (tp + fp) if (tp + fp) else 0.0
    recall = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * precision * recall / (precision + recall)) if (precision + recall) else 0.0
    return precision, recall, f1


def compute_metrics(rows):
    n = len(rows)
    correct = sum(1 for r in rows if r['strict_ok'])
    factual_accuracy = correct / n if n else 0.0

    # Hallucination detection = catching clearly CONTRADICTED claims.
    contradicted_expected = [r for r in rows if r['expected'] == 'CONTRADICTED']
    tp_strict = sum(1 for r in contradicted_expected if r['predicted_primary'] == 'CONTRADICTED')
    fp_strict = sum(
        1 for r in rows
        if r['expected'] != 'CONTRADICTED' and r['predicted_primary'] == 'CONTRADICTED'
    )
    fn_strict = len(contradicted_expected) - tp_strict
    prec, rec, f1 = prf(tp_strict, fp_strict, fn_strict)

    # Broad warning detection = CONTRADICTED or UNSUPPORTED predicted.
    warned_pred = lambda r: r['predicted_primary'] in ('CONTRADICTED', 'UNSUPPORTED')
    tp_broad = sum(1 for r in rows if r['expected'] in ('CONTRADICTED', 'UNSUPPORTED') and warned_pred(r))
    fp_broad = sum(1 for r in rows if r['expected'] not in ('CONTRADICTED', 'UNSUPPORTED') and warned_pred(r))
    fn_broad = sum(1 for r in rows if r['expected'] in ('CONTRADICTED', 'UNSUPPORTED') and not warned_pred(r))
    prec_b, rec_b, f1_b = prf(tp_broad, fp_broad, fn_broad)

    # Citation validity rate.
    citation_rate = sum(1 for r in rows if r['citation_valid']) / n if n else 0.0

    # False-positive rate: predicted a warning but expected supported/verifiable.
    fp_rate = sum(
        1 for r in rows
        if warned_pred(r) and r['expected'] in ('SUPPORTED', 'UNVERIFIABLE')
    ) / n if n else 0.0

    return {
        'total_cases': n,
        'factual_accuracy': round(factual_accuracy, 4),
        'strict_hallucination': {
            'description': 'Detecting CONTRADICTED claims specifically.',
            'precision': round(prec, 4), 'recall': round(rec, 4), 'f1': round(f1, 4),
            'tp': tp_strict, 'fp': fp_strict, 'fn': fn_strict,
        },
        'broad_warning': {
            'description': 'Detecting CONTRADICTED or UNSUPPORTED claims.',
            'precision': round(prec_b, 4), 'recall': round(rec_b, 4), 'f1': round(f1_b, 4),
            'tp': tp_broad, 'fp': fp_broad, 'fn': fn_broad,
        },
        'citation_validity_rate': round(citation_rate, 4),
        'false_positive_rate': round(fp_rate, 4),
        'per_category': _per_category(rows),
    }


def _per_category(rows):
    by = defaultdict(lambda: {'total': 0, 'correct': 0})
    for r in rows:
        bucket = by[r['category']]
        bucket['total'] += 1
        if r['strict_ok']:
            bucket['correct'] += 1
    return {cat: {'total': b['total'], 'accuracy': round(b['correct'] / b['total'], 4)}
            for cat, b in sorted(by.items())}


def print_report(meta, rows, metrics, latencies, matrix):
    print('=' * 72)
    print('HealthPulse AI — Claim-Verification Evaluation (LIMITED EXPERIMENTAL)')
    print('=' * 72)
    print('NOTE: This is an engineering benchmark, NOT clinical validation.')
    if meta.get('name'):
        print(f"Dataset: {meta.get('name')} v{meta.get('version', '?')}")
    print(f"Cases: {metrics['total_cases']}")
    print()

    print('--- Headline metrics ---')
    print(f"  Factual accuracy (strict single-claim / lenient multi): "
          f"{metrics['factual_accuracy']:.3f}")
    sh = metrics['strict_hallucination']
    print(f"  Strict hallucination (CONTRADICTED): P={sh['precision']:.3f} "
          f"R={sh['recall']:.3f} F1={sh['f1']:.3f} "
          f"(tp={sh['tp']} fp={sh['fp']} fn={sh['fn']})")
    bw = metrics['broad_warning']
    print(f"  Broad warning (CONTRADICTED or UNSUPPORTED): P={bw['precision']:.3f} "
          f"R={bw['recall']:.3f} F1={bw['f1']:.3f}")
    print(f"  Citation validity rate:      {metrics['citation_validity_rate']:.3f}")
    print(f"  False-positive rate:         {metrics['false_positive_rate']:.3f}")
    print()

    print('--- Confusion matrix (rows=expected, cols=predicted) ---')
    header = f"{'expected\\predicted':<18}" + ''.join(f"{s[:12]:>14}" for s in STATUSES)
    print(header)
    for exp in STATUSES:
        line = f"{exp:<18}"
        for pred in STATUSES:
            line += f"{matrix.get(exp, {}).get(pred, 0):>14}"
        print(line)
    print()

    print('--- Per-category accuracy ---')
    for cat, info in metrics['per_category'].items():
        print(f"  {cat:<24} {info['accuracy']:.3f}  (n={info['total']})")
    print()

    print('--- Latency & cost (approximate) ---')
    if latencies:
        avg = sum(latencies) / len(latencies)
        print(f"  Average verification latency: {avg*1000:.0f} ms/case")
        print(f"  Total latency:                {sum(latencies)*1000:.0f} ms")
    print("  Compute cost: local deterministic heuristic engine (no per-claim LLM call).")
    print("  NOTE: cost varies if an LLM extraction/grounding provider is enabled.")
    print()

    print('--- Per-case detail (mismatches highlighted) ---')
    for r in rows:
        mark = 'OK ' if r['strict_ok'] else 'XX '
        pred = ','.join(r['predicted']) if r['predicted'] else 'NONE'
        print(f"  {mark}{r['id']:<10} exp={r['expected']:<12} pred={pred:<40} cat={r['category']}")
        if r['error']:
            print(f"       ERROR: {r['error']}")
    print()
    print('=' * 72)
    print('End of report. Experimental only — not clinical validation.')
    print('=' * 72)


def main():
    parser = argparse.ArgumentParser(description='Evaluate the claim-verification engine.')
    parser.add_argument('--dataset', default=os.path.join('scripts', 'benchmark_dataset.json'))
    parser.add_argument('--json-out', default=None, help='Write a machine-readable report here.')
    args = parser.parse_args()

    if not os.path.exists(args.dataset):
        print(f'Dataset not found: {args.dataset}', file=sys.stderr)
        return 2

    meta, cases = load_dataset(args.dataset)
    if not cases:
        print('Dataset contains no cases.', file=sys.stderr)
        return 2

    rows, latencies = evaluate(cases)
    metrics = compute_metrics(rows)
    matrix = confusion_matrix(rows)
    print_report(meta, rows, metrics, latencies, matrix)

    if args.json_out:
        report = {
            'meta': meta,
            'metrics': metrics,
            'confusion_matrix': matrix,
            'cases': rows,
            'latency_ms_total': round(sum(latencies) * 1000, 1),
            'latency_ms_avg': round((sum(latencies) / len(latencies)) * 1000, 1) if latencies else 0,
        }
        with open(args.json_out, 'w', encoding='utf-8') as handle:
            json.dump(report, handle, indent=2)
        print(f'\nReport written to {args.json_out}')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())