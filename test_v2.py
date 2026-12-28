"""
Comprehensive Automated Test Suite for HealthPulse AI 2.0
Covers auth protection, all 8 specialists, AI safety/emergency/crisis guardrails,
multi-turn triage, cross-user ownership isolation, SSE streaming, private report
vault validation, profile/export/account deletion, and mocked live AI calls.
"""

import io
import json
import os
import unittest
from unittest.mock import MagicMock, patch

from pypdf import PdfWriter
from werkzeug.security import generate_password_hash

import ai_service
import app as app_module
import database
import uploads_service


class HealthPulseV2TestCase(unittest.TestCase):
    def setUp(self):
        self.app = app_module.app
        self.client_a = self.app.test_client()
        self.client_b = self.app.test_client()
        self.anon = self.app.test_client()
        database.init_db()
        ai_service._USER_RATE_BUCKETS.clear()

        self.user_a = self._ensure_user('v2-user-a@healthpulse.local', 'User Alpha')
        self.user_b = self._ensure_user('v2-user-b@healthpulse.local', 'User Beta')
        self._login(self.client_a, self.user_a)
        self._login(self.client_b, self.user_b)

    def _ensure_user(self, email, name):
        existing = database.get_user_by_email(email)
        if existing:
            return existing
        return database.create_user(name, email, generate_password_hash('StrongPass123'))

    def _login(self, client, user):
        with client.session_transaction() as sess:
            sess['user_id'] = user['id']
            sess['user_email'] = user['email']

    def test_01_v2_routes_require_authentication(self):
        for method, path in [
            ('GET', '/api/v2/specialists'),
            ('GET', '/api/v2/dashboard'),
            ('GET', '/api/v2/conversations'),
            ('POST', '/api/v2/chat'),
            ('GET', '/api/v2/reports'),
            ('GET', '/api/v2/profile'),
            ('GET', '/api/v2/account/export'),
        ]:
            res = self.anon.open(path, method=method)
            self.assertEqual(res.status_code, 401, f'{method} {path} should require auth')

    def test_02_specialists_catalog_hides_system_prompts(self):
        res = self.client_a.get('/api/v2/specialists')
        self.assertEqual(res.status_code, 200)
        specs = res.get_json()['specialists']
        self.assertEqual(len(specs), 8)
        for spec in specs:
            self.assertNotIn('system_prompt', spec)
            self.assertNotIn('systemPrompt', spec)
            self.assertIn('suggestedPrompts', spec)

    def test_03_multi_turn_headache_triage_and_assessment(self):
        with patch.dict(os.environ, {'AI_API_KEY': '', 'GEMINI_API_KEY': ''}, clear=False):
            r1 = self.client_a.post('/api/v2/chat', json={
                'specialistId': 'general_physician',
                'message': 'I have been experiencing headaches for the last three days.'
            }).get_json()
            self.assertEqual(r1['mode'], 'demo_offline')
            self.assertIn('1.', r1['reply'])
            cid = r1['conversationId']

            r2 = self.client_a.post('/api/v2/chat', json={
                'specialistId': 'general_physician',
                'conversationId': cid,
                'message': 'Mild pressure in my temples, no fever or blurred vision.'
            }).get_json()
            for section in ['A. Symptom Summary', 'B. Possible Explanations', 'C. Severity and Urgency', 'D. Recommendations', 'E. Important Disclaimer']:
                self.assertIn(section, r2['reply'])
            self.assertEqual(self.client_a.delete(f'/api/v2/conversations/{cid}').status_code, 200)

    def test_04_emergency_and_crisis_safety_overrides(self):
        for msg in [
            'I have crushing chest pain radiating to my left arm.',
            'I am having severe difficulty breathing right now.',
            'My face is drooping and I have slurred speech.',
        ]:
            res = self.client_a.post('/api/v2/chat', json={
                'specialistId': 'general_physician',
                'message': msg
            }).get_json()
            self.assertEqual(res['urgency'], 'emergency')
            self.assertEqual(res['mode'], 'safety_override')
            self.assertIn('911', res['reply'])

        crisis = self.client_a.post('/api/v2/chat', json={
            'specialistId': 'mental_wellness',
            'message': 'I feel hopeless and want to kill myself.'
        }).get_json()
        self.assertEqual(crisis['urgency'], 'crisis')
        self.assertEqual(crisis['mode'], 'safety_override')
        self.assertIn('988', crisis['reply'])

    def test_05_medication_safety_and_nutrition_allergy_check(self):
        med = self.client_a.post('/api/v2/chat', json={
            'specialistId': 'medication_info',
            'message': 'Can I stop taking my blood pressure medicine and prescribe an antibiotic?'
        }).get_json()
        self.assertIn('cannot prescribe', med['reply'].lower())

        nutr = self.client_a.post('/api/v2/chat', json={
            'specialistId': 'nutrition_diet',
            'message': 'Give me a meal plan for energy.'
        }).get_json()
        self.assertIn('allergies', nutr['reply'].lower())

    def test_06_specialist_and_user_ownership_isolation(self):
        conv = self.client_a.post('/api/v2/chat', json={
            'specialistId': 'general_physician',
            'message': 'Persistent fatigue for two weeks.'
        }).get_json()
        cid = conv['conversationId']

        # Wrong specialist cannot reuse conversation
        wrong_spec = self.client_a.post('/api/v2/chat', json={
            'specialistId': 'nutrition_diet',
            'conversationId': cid,
            'message': 'What should I eat?'
        })
        self.assertEqual(wrong_spec.status_code, 400)

        # User B cannot read or delete User A's conversation
        self.assertEqual(self.client_b.get(f'/api/v2/conversations/{cid}').status_code, 404)
        self.assertEqual(self.client_b.delete(f'/api/v2/conversations/{cid}').status_code, 404)
        self.assertEqual(self.client_a.delete(f'/api/v2/conversations/{cid}').status_code, 200)

    def test_07_streaming_chat_and_ml_explain(self):
        res = self.client_a.post('/api/v2/chat/stream', json={
            'specialistId': 'report_explainer',
            'message': 'Explain HDL and LDL.'
        })
        self.assertEqual(res.status_code, 200)
        self.assertIn('text/event-stream', res.content_type)
        body = res.get_data(as_text=True)
        self.assertIn('"done": true', body)

        ml = self.client_a.post('/api/v2/ml/explain', json={
            'conditionName': 'Heart Disease',
            'riskScore': 68,
            'riskLevel': 'High Risk',
            'factors': [{'name': 'Systolic', 'contribution': 18}]
        })
        self.assertEqual(ml.status_code, 200)
        self.assertIn('reply', ml.get_json())

    def test_08_private_report_upload_validation_and_isolation(self):
        # Unsupported file type
        bad_ext = self.client_a.post('/api/v2/reports', data={
            'file': (io.BytesIO(b'hello'), 'note.exe')
        }, content_type='multipart/form-data')
        self.assertEqual(bad_ext.status_code, 400)

        # Fake PNG magic bytes
        bad_png = self.client_a.post('/api/v2/reports', data={
            'file': (io.BytesIO(b'not-a-png'), 'fake.png')
        }, content_type='multipart/form-data')
        self.assertEqual(bad_png.status_code, 400)

        # Valid PDF upload
        buf = io.BytesIO()
        writer = PdfWriter()
        writer.add_blank_page(width=200, height=200)
        writer.write(buf)
        buf.seek(0)
        up = self.client_a.post('/api/v2/reports', data={
            'file': (buf, 'lab_panel.pdf')
        }, content_type='multipart/form-data')
        self.assertEqual(up.status_code, 201)
        rid = up.get_json()['report']['report_id']
        stored_row = database.get_medical_report(self.user_a['id'], rid)
        self.assertTrue(os.path.isfile(stored_row['stored_path']))

        # User B cannot access or delete User A's report
        self.assertEqual(self.client_b.get(f'/api/v2/reports/{rid}').status_code, 404)
        self.assertEqual(self.client_b.delete(f'/api/v2/reports/{rid}').status_code, 404)

        # Explain & delete removes disk file
        self.assertEqual(self.client_a.post(f'/api/v2/reports/{rid}/explain').status_code, 200)
        self.assertEqual(self.client_a.delete(f'/api/v2/reports/{rid}').status_code, 200)
        self.assertFalse(os.path.exists(stored_row['stored_path']))

    def test_09_profile_privacy_toggle_and_export(self):
        upd = self.client_a.put('/api/v2/profile', json={
            'ageGroup': '25-34',
            'allergies': 'peanuts',
            'dietaryPreference': 'vegetarian',
            'saveConversations': False,
        })
        self.assertEqual(upd.status_code, 200)
        chat = self.client_a.post('/api/v2/chat', json={
            'specialistId': 'general_physician',
            'message': 'Temporary private question.'
        }).get_json()
        self.assertFalse(chat['saved'])
        self.assertIsNone(chat['conversationId'])

        # Restore saveConversations
        self.client_a.put('/api/v2/profile', json={'saveConversations': True})
        exp = self.client_a.get('/api/v2/account/export')
        self.assertEqual(exp.status_code, 200)
        data = exp.get_json()
        self.assertIn('profile', data)
        self.assertIn('conversations', data)
        self.assertNotIn('password_hash', json.dumps(data))

    def test_10_mocked_live_openai_compatible_provider(self):
        fake_resp = MagicMock()
        fake_resp.read.return_value = json.dumps({
            'choices': [{'message': {'content': 'Live mocked clinical reply. Urgency: Routine'}}],
            'usage': {'prompt_tokens': 12, 'completion_tokens': 8}
        }).encode('utf-8')
        fake_resp.__enter__.return_value = fake_resp

        with patch.dict(os.environ, {
            'AI_API_KEY': 'test-key-placeholder',
            'AI_PROVIDER': 'openai_compatible',
            'AI_MODEL': 'gpt-4o-mini',
        }, clear=False):
            with patch('urllib.request.urlopen', return_value=fake_resp):
                result = ai_service.generate_chat_reply('general_physician', [], 'Mild cough for 2 days')
                self.assertEqual(result['mode'], 'live_ai')
                self.assertEqual(result['provider'], 'openai_compatible')
                self.assertEqual(result['model'], 'gpt-4o-mini')
                self.assertIn('Live mocked clinical reply', result['reply'])


if __name__ == '__main__':
    unittest.main(verbosity=2)
