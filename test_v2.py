"""Open-access tests for HealthPulse AI specialist and chat behavior."""

import os
import unittest
from unittest.mock import patch

import ai_service
import app as app_module


class HealthPulseOpenAccessTestCase(unittest.TestCase):
    def setUp(self):
        self.app = app_module.app
        self.client = self.app.test_client()
        ai_service._USER_RATE_BUCKETS.clear()

    def test_specialists_and_chat_are_public(self):
        specialists = self.client.get('/api/v2/specialists')
        self.assertEqual(specialists.status_code, 200)
        payload = specialists.get_json()
        self.assertTrue(payload['specialists'])
        self.assertNotIn('system_prompt', payload['specialists'][0])

        with patch.dict(os.environ, {'AI_API_KEY': '', 'GEMINI_API_KEY': ''}, clear=False):
            chat = self.client.post('/api/v2/chat', json={
                'specialistId': 'general_physician',
                'message': 'I have mild fatigue.',
            })
        self.assertEqual(chat.status_code, 200)
        data = chat.get_json()
        self.assertIn('reply', data)
        self.assertEqual(data['saved'], False)

    def test_profile_is_not_account_storage(self):
        get_profile = self.client.get('/api/v2/profile')
        self.assertEqual(get_profile.status_code, 200)
        self.assertNotIn('email', get_profile.get_json())

        put_profile = self.client.put('/api/v2/profile', json={
            'age_group': '25-34',
            'save_conversations': False,
        })
        self.assertEqual(put_profile.status_code, 200)

    def test_dashboard_has_no_fake_guest_identity(self):
        response = self.client.get('/api/v2/dashboard')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertNotIn('user', data)
        self.assertNotIn('profile', data)
        self.assertNotIn('guest', str(data).lower())

    def test_conversation_and_report_history_are_not_server_saved(self):
        conversations = self.client.get('/api/v2/conversations')
        self.assertEqual(conversations.status_code, 200)
        self.assertEqual(conversations.get_json()['conversations'], [])

        create = self.client.post('/api/v2/conversations', json={
            'specialistId': 'general_physician',
        })
        self.assertEqual(create.status_code, 400)

        reports = self.client.get('/api/v2/reports')
        self.assertEqual(reports.status_code, 200)
        self.assertEqual(reports.get_json()['reports'], [])

    def test_account_and_auth_routes_do_not_exist(self):
        for path in (
            '/login',
            '/register',
            '/api/auth/login',
            '/api/auth/register',
            '/api/auth/logout',
            '/api/v2/account/export',
        ):
            response = self.client.get(path)
            self.assertEqual(response.status_code, 404)

    def test_chat_stream_is_public(self):
        response = self.client.post(
            '/api/v2/chat/stream',
            json={
                'specialistId': 'mental_wellness',
                'message': 'I feel a little overwhelmed.',
            },
        )
        self.assertEqual(response.status_code, 200)
        self.assertIn('text/event-stream', response.content_type)


if __name__ == '__main__':
    unittest.main()
