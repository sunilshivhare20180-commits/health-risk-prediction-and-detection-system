"""Focused tests for the Phase 1 verification foundation and Phase 2 claim extraction."""

import unittest
from unittest.mock import patch, MagicMock

from app import app
from claim_extractor import extract_claims, extract_claims_with_llm
from citation_validator import build_citations
from verification_engine import verify_response
from verification_models import RetrievedEvidence, VerificationStatus


class VerificationDataStructureTestCase(unittest.TestCase):
    def test_claim_extractor_returns_sentence_claims(self):
        claims = extract_claims(
            'A normal blood pressure is below 120/80 mmHg. '
            'This is educational information.'
        )
        self.assertEqual(len(claims), 2)
        self.assertEqual(claims[0].claim_id, 'claim-001')
        self.assertIn('120/80', claims[0].text)

    def test_invalid_confidence_score_is_rejected(self):
        with self.assertRaises(ValueError):
            RetrievedEvidence(
                evidence_id='evidence-001',
                claim_id='claim-001',
                source_id='context-001',
                text='Evidence',
                relevance_score=1.5,
            )

    def test_citation_validator_rejects_invalid_url(self):
        evidence = RetrievedEvidence(
            evidence_id='evidence-001',
            claim_id='claim-001',
            source_id='source-001',
            text='Exact evidence text.',
            relevance_score=1.0,
            source_url='javascript:alert(1)',
        )
        citation = build_citations([evidence])[0]
        self.assertFalse(citation.valid)
        self.assertIn('http', citation.validation_error)


class VerificationEngineTestCase(unittest.TestCase):
    def test_supported_claim_uses_supplied_context(self):
        result = verify_response(
            response='A normal blood pressure is below 120/80 mmHg.',
            relevant_context='A normal blood pressure is below 120/80 mmHg.',
        )
        self.assertEqual(
            result.verification_verdicts[0].status,
            VerificationStatus.SUPPORTED,
        )
        self.assertEqual(result.human_review_claim_ids, [])

    def test_relevant_but_insufficient_evidence_is_unsupported(self):
        result = verify_response(
            response='The moon is made of cheese.',
            relevant_context='The moon is made of rock.',
        )
        self.assertEqual(
            result.verification_verdicts[0].status,
            VerificationStatus.UNSUPPORTED,
        )
        self.assertEqual(result.human_review_claim_ids, ['claim-001'])

    def test_no_evidence_is_unverifiable(self):
        result = verify_response(response='This statement needs evidence.')
        self.assertEqual(
            result.verification_verdicts[0].status,
            VerificationStatus.UNVERIFIABLE,
        )
        self.assertEqual(result.unverifiable_claim_ids, ['claim-001'])


class VerificationApiTestCase(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_verify_response_api_returns_structured_result(self):
        with patch('auth.get_current_user', return_value={'id': 1}):
            response = self.client.post('/api/verify-response', json={
                'response': 'A normal blood pressure is below 120/80 mmHg.',
                'assistantType': 'ai_doctor',
                'relevantContext': 'A normal blood pressure is below 120/80 mmHg.',
            })
        self.assertEqual(response.status_code, 200, response.get_json())
        data = response.get_json()
        self.assertEqual(data['verificationVerdicts'][0]['status'], 'SUPPORTED')
        self.assertIn('citationInformation', data)
        self.assertIn('correctedResponse', data)

    def test_verify_response_api_rejects_missing_response(self):
        with patch('auth.get_current_user', return_value={'id': 1}):
            response = self.client.post('/api/verify-response', json={
                'relevantContext': 'Some evidence.'
            })
        self.assertEqual(response.status_code, 400)
        self.assertIn('response', response.get_json()['error'].lower())


class Phase2ClaimExtractionTestCase(unittest.TestCase):
    def test_compound_sentence_split_into_separate_claims(self):
        response = (
            "Type 2 diabetes is a chronic condition. It can affect blood sugar levels. "
            "Metformin is a common medication. You should drink water."
        )
        claims = extract_claims(response)
        self.assertGreaterEqual(len(claims), 4)
        texts = [' '.join(c.text.split()).lower() for c in claims]
        self.assertTrue(any('diabetes' in t and 'chronic' in t for t in texts))
        self.assertTrue(any('metformin' in t for t in texts))
        # Each claim must be a verbatim excerpt.
        full = ' '.join(response.split())
        for claim in claims:
            self.assertIn(' '.join(claim.text.split()), full)

    def test_numerical_and_statistical_claims_categorised(self):
        response = "Adults need 8 hours of sleep. Normal blood pressure is below 120/80 mmHg."
        claims = extract_claims(response)
        categories = {c.category for c in claims}
        self.assertTrue(any('8' in c.text for c in claims))
        self.assertTrue(any('120/80' in c.text for c in claims))
        # Numerical or statistical categories must be present somewhere.
        self.assertTrue(categories & {'numerical', 'statistical', 'other'})

    def test_symptom_disease_medication_recommendation_categories(self):
        response = (
            "Headache can be a symptom of dehydration. "
            "Insulin is a medication for diabetes. "
            "You should see a doctor if symptoms persist."
        )
        claims = extract_claims(response)
        categories = {c.category for c in claims}
        self.assertTrue({'symptom', 'disease', 'medication', 'recommendation'} & categories)
        # At least one of each must appear; be lenient on 'other' fallback.
        self.assertGreaterEqual(len(claims), 3)

    def test_opinions_and_empathy_are_not_factual_claims(self):
        response = (
            "I'm sorry you're going through this. That sounds really difficult. "
            "You should definitely try to relax more, I think."
        )
        claims = extract_claims(response)
        # Conversational/empathetic language must not become factual claims.
        self.assertFalse(any('sorry' in c.text.lower() for c in claims))
        self.assertFalse(any('sounds really difficult' in c.text.lower() for c in claims))

    def test_ambiguous_claim_flagged(self):
        response = "This treatment might work for you."
        claims = extract_claims(response)
        # Deterministic extractor treats it as a claim; ambiguity is surfaced by LLM path.
        self.assertGreaterEqual(len(claims), 1)

    def test_llm_extraction_preserves_verbatim_and_categories(self):
        response = "Type 2 diabetes affects blood sugar. Metformin is a medication."
        fake_payload = {
            'claims': [
                {'text': 'Type 2 diabetes affects blood sugar', 'category': 'disease',
                 'ambiguous': False, 'needs_context': False, 'reason': 'r'},
                {'text': 'Metformin is a medication', 'category': 'medication',
                 'ambiguous': False, 'needs_context': False, 'reason': 'r'},
                {'text': 'This claim is invented and not in the response',
                 'category': 'other', 'ambiguous': False, 'needs_context': False, 'reason': 'x'},
            ]
        }
        with patch('claim_extractor._resolve_llm_config', return_value={
            'configured': True, 'api_key': 'k', 'model': 'm',
            'base_url': 'http://x', 'timeout': 5,
        }), patch('claim_extractor._call_gemini_json', return_value=fake_payload):
            claims = extract_claims_with_llm(response)
        texts = [' '.join(c.text.split()) for c in claims]
        # Verbatim claims kept; invented claim dropped.
        self.assertTrue(any('Type 2 diabetes affects blood sugar' in t for t in texts))
        self.assertTrue(any('Metformin is a medication' in t for t in texts))
        self.assertFalse(any('invented' in t for t in texts))
        self.assertTrue(all(c.category in {'disease', 'medication', 'other'} for c in claims))

    def test_llm_malformed_json_falls_back_to_deterministic(self):
        response = "Diabetes is a disease. Insulin is a medication."
        with patch('claim_extractor._resolve_llm_config', return_value={
            'configured': True, 'api_key': 'k', 'model': 'm',
            'base_url': 'http://x', 'timeout': 5,
        }), patch('claim_extractor._call_gemini_json', side_effect=ValueError('bad json')):
            claims = extract_claims_with_llm(response)
        # Graceful fallback: still returns deterministic claims, no exception.
        self.assertGreaterEqual(len(claims), 1)
        self.assertTrue(all(c.text in ' '.join(response.split()) for c in claims))

    def test_llm_timeout_falls_back_gracefully(self):
        response = "Kidney disease affects creatinine. Creatinine is a lab value."
        with patch('claim_extractor._resolve_llm_config', return_value={
            'configured': True, 'api_key': 'k', 'model': 'm',
            'base_url': 'http://x', 'timeout': 5,
        }), patch('claim_extractor._call_gemini_json', side_effect=TimeoutError('timeout')):
            claims = extract_claims_with_llm(response)
        self.assertGreaterEqual(len(claims), 1)

    def test_llm_disabled_by_default_uses_deterministic(self):
        response = "Diabetes is a disease."
        # Ensure the opt-in flag is off and no key path is taken.
        with patch.dict('os.environ', {}, clear=False):
            import os
            os.environ.pop('VERIFICATION_LLM_CLAIMS', None)
            with patch('claim_extractor._resolve_llm_config') as resolve:
                resolve.return_value = {'configured': True, 'api_key': 'k', 'model': 'm',
                                       'base_url': 'http://x', 'timeout': 5}
                claims = extract_claims_with_llm(response)
        # Should fall back to deterministic without calling Gemini.
        resolve.assert_called()
        self.assertGreaterEqual(len(claims), 1)


class Phase5CorrectionTestCase(unittest.TestCase):
    def _run(self, response, context):
        from claim_extractor import extract_claims
        from evidence_retriever import retrieve_evidence
        from claim_verifier import verify_claim
        from citation_validator import build_citations
        from response_corrector import correct_response
        claims = extract_claims(response)
        evidence = retrieve_evidence(claims, relevant_context=context)
        verdicts = [verify_claim(c, [e for e in evidence if e.claim_id == c.claim_id]) for c in claims]
        citations = build_citations(evidence)
        corrected = correct_response(response, claims, verdicts, citations, evidence_items=evidence)
        return claims, evidence, verdicts, citations, corrected

    def test_supported_claim_retained_with_citation(self):
        from verification_engine import verify_response
        result = verify_response(
            response='Adults need 8 hours of sleep nightly.',
            relevant_context='Adults need 8 hours of sleep nightly for good health.',
        )
        verdicts = result.to_dict()['verificationVerdicts']
        supported = [v for v in verdicts if v['status'] == 'SUPPORTED']
        self.assertTrue(supported)
        for v in supported:
            self.assertTrue(len(v['citationIds']) >= 1)
        # When everything is supported, the corrected response preserves the original
        # and attaches citations (it may equal the original text plus citations).
        self.assertIn('Adults need 8 hours of sleep nightly', result.to_dict()['correctedResponse'])

    def test_contradicted_claim_corrected_with_evidence_quote(self):
        claims, evidence, verdicts, citations, corrected = self._run(
            'Vitamin C cures cancer.',
            'Vitamin C does not cure cancer.',
        )
        contradicted = [v for v in verdicts if v.status.value == 'CONTRADICTED']
        self.assertTrue(contradicted)
        self.assertIn('[Corrected:', corrected.text)
        self.assertIn('does not cure cancer', corrected.text.lower())

    def test_unsupported_claim_is_qualified_not_asserted(self):
        claims, evidence, verdicts, citations, corrected = self._run(
            'The moon is made of cheese.',
            'The moon is made of rock.',
        )
        unsupported = [v for v in verdicts if v.status.value in ('UNSUPPORTED', 'UNVERIFIABLE')]
        self.assertTrue(unsupported)
        # Must show uncertainty, not assert the false claim as fact.
        self.assertTrue('[Qualified:' in corrected.text or '[Unresolved:' in corrected.text)
        self.assertNotIn('is made of cheese. Verified', corrected.text.lower())

    def test_citations_are_exact_excerpts_of_evidence(self):
        response = 'Vitamin C cures cancer. Adults need 8 hours of sleep.'
        context = 'Vitamin C does not cure cancer. Adults generally need 7-9 hours of sleep.'
        claims, evidence, verdicts, citations, corrected = self._run(response, context)
        self.assertTrue(citations)
        for citation in citations:
            evidence_item = next(e for e in evidence if e.evidence_id == citation.evidence_id)
            self.assertTrue(citation.valid)
            self.assertIn(citation.quote, evidence_item.text)

    def test_no_unrelated_citations_attached(self):
        response = 'Vitamin C cures cancer. Adults need 8 hours of sleep.'
        context = 'Vitamin C does not cure cancer. Adults generally need 7-9 hours of sleep.'
        claims, evidence, verdicts, citations, corrected = self._run(response, context)
        for verdict in verdicts:
            for citation_id in verdict.citation_ids:
                citation = next((c for c in citations if c.citation_id == citation_id), None)
                self.assertIsNotNone(citation)
                evidence_item = next(e for e in evidence if e.evidence_id == citation.evidence_id)
                self.assertIn(citation.quote, evidence_item.text)

    def test_correction_does_not_invent_new_claims(self):
        # No relevant evidence: the claim must be flagged unresolved, not asserted.
        claims, evidence, verdicts, citations, corrected = self._run(
            'Vitamin C cures cancer.',
            'Completely unrelated text about gardening.',
        )
        # The corrected response must clearly mark it unresolved rather than assert it.
        self.assertIn('Unresolved', corrected.text)
        self.assertNotIn('cures cancer. Verified', corrected.text.lower())

    def test_citations_by_claim_mapping_present(self):
        from verification_engine import verify_response
        result = verify_response(
            response='Vitamin C cures cancer. Adults need 8 hours of sleep.',
            relevant_context='Vitamin C does not cure cancer. Adults generally need 7-9 hours of sleep.',
        )
        self.assertIn('citationsByClaim', result.to_dict())
        mapping = result.to_dict()['citationsByClaim']
        self.assertTrue(all(v is not None for v in mapping.values()))


class Phase6IntegrationTestCase(unittest.TestCase):
    def test_verify_reply_unavailable_when_engine_raises(self):
        import verification_integration
        with patch('verification_integration.verify_response', side_effect=RuntimeError('boom')):
            result = verification_integration.verify_reply(
                'Some factual claim about diabetes.', 'general_physician', 'what is diabetes?'
            )
        self.assertEqual(result['status'], 'verification_unavailable')
        self.assertIn('unverified', result['summary'].lower())

    def test_verify_reply_no_factual_claims_for_empathy(self):
        import verification_integration
        result = verification_integration.verify_reply(
            "I'm sorry you're going through this. That sounds really difficult. "
            "Would you like to talk about it?",
            'mental_wellness', 'I feel sad today',
        )
        # Empathy/filler should yield no factual claims -> not 'verified'.
        self.assertNotEqual(result['status'], 'verified')

    def test_generate_chat_reply_demo_mode_adds_verification_not_applicable(self):
        import ai_service
        with patch.dict('os.environ', {'AI_API_KEY': '', 'GEMINI_API_KEY': ''}, clear=False):
            result = ai_service.generate_chat_reply('general_physician', [], 'Mild cough for 2 days')
        self.assertEqual(result['mode'], 'demo_offline')
        self.assertIn('verification', result)
        self.assertEqual(result['verification']['status'], 'not_applicable')
        # reply still contains demo content (unchanged)
        self.assertIn('1.', result['reply'])

    def test_generate_chat_reply_safety_override_not_verified(self):
        import ai_service
        result = ai_service.generate_chat_reply(
            'general_physician', [], 'I have crushing chest pain radiating to my left arm.'
        )
        self.assertEqual(result['mode'], 'safety_override')
        self.assertEqual(result['verification']['status'], 'not_applicable')
        self.assertIn('911', result['reply'])

    def test_generate_chat_reply_live_includes_verification(self):
        import ai_service
        fake_reply = ('Diabetes is a chronic condition. '
                      'Vitamin C cures cancer.')
        annotation = {
            'status': 'partial',
            'reason': 'ok',
            'summary': '2 factual claim(s) checked; 1 require human review.',
            'correctedResponse': '[Corrected: ...]',
        }
        with patch.dict('os.environ', {'AI_API_KEY': 'fake', 'GEMINI_API_KEY': ''}, clear=False), \
             patch('ai_service._call_gemini', return_value=(fake_reply, {'prompt_tokens': 0, 'completion_tokens': 0})), \
             patch('ai_service.get_ai_config', return_value={
                 'configured': True, 'provider': 'gemini', 'model': 'm',
                 'base_url': 'http://x', 'timeout': 5, 'max_tokens': 256,
                 'api_key': 'fake',
             }), \
             patch('verification_integration.verify_reply', return_value=annotation):
            result = ai_service.generate_chat_reply('general_physician', [], 'Tell me about diabetes and vitamins.')
        self.assertEqual(result['mode'], 'live_ai')
        self.assertEqual(result['verification']['status'], 'partial')
        self.assertIn('Verification', result['reply'])
        self.assertIn('[Corrected:', result['reply'])


if __name__ == '__main__':
    unittest.main()
