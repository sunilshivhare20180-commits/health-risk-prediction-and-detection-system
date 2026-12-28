"""Tests for the serverless-persistent Redis backend (Phase 9 Vercel fix).

Uses the in-memory Redis fake, so these run without external credentials and
prove the RedisHealthDatabase implements the HealthDatabase contract correctly
(accounts, lockouts, password reset, profiles, predictions, conversations,
reports metadata, export, cascade delete).
"""

import unittest

from redis_store import InMemoryRedis, RedisHealthDatabase


class RedisHealthDatabaseTestCase(unittest.TestCase):
    def setUp(self):
        self.db = RedisHealthDatabase(InMemoryRedis())

    def _create_user(self, name='Test User', email='user@example.com', pw='StrongPass123'):
        from werkzeug.security import generate_password_hash
        return self.db.create_user(name, email, generate_password_hash(pw))

    def test_create_and_get_user(self):
        user = self._create_user()
        self.assertIn('id', user)
        fetched = self.db.get_user_by_email('USER@Example.com')  # case-insensitive
        self.assertIsNotNone(fetched)
        self.assertEqual(fetched['full_name'], 'Test User')
        self.assertEqual(fetched['email'], 'user@example.com')
        # get_user_by_id must NOT include the password hash
        by_id = self.db.get_user_by_id(user['id'])
        self.assertNotIn('password_hash', by_id)
        self.assertEqual(by_id['email'], 'user@example.com')

    def test_duplicate_email_raises(self):
        self._create_user()
        from werkzeug.security import generate_password_hash
        with self.assertRaises(ValueError):
            self.db.create_user('Other', 'user@example.com', generate_password_hash('StrongPass123'))

    def test_change_password(self):
        user = self._create_user()
        ok = self.db.change_password(user['id'], 'newhashvalue')
        self.assertTrue(ok)
        fetched = self.db.get_user_by_email('user@example.com')
        self.assertEqual(fetched['password_hash'], 'newhashvalue')

    def test_delete_user_cascades(self):
        user = self._create_user()
        # Add a prediction and a conversation, then delete and confirm removal.
        self.db.save_prediction('r1', 'heart', 'Heart Disease', 40, 'Moderate', 0.7,
                                'factor', {'a': 1}, {'b': 2}, user_id=user['id'])
        self.db.create_conversation(user['id'], 'general_physician')
        self.assertTrue(self.db.delete_user(user['id']))
        self.assertIsNone(self.db.get_user_by_email('user@example.com'))
        self.assertEqual(self.db.get_user_predictions(user['id']), [])
        self.assertEqual(self.db.list_conversations(user['id']), [])

    # ---- lockouts --------------------------------------------------------
    def test_login_lockout_and_clear(self):
        now_states = []
        for _ in range(5):
            result = self.db.record_login_failure(
                'email', 'e@x.com', 900, 5, 900,
            )
            now_states.append(result)
        # After 5 failures should be locked.
        self.assertIsNotNone(now_states[-1]['locked_until'])
        state = self.db.get_login_attempt_state('email', 'e@x.com', 900)
        self.assertIsNotNone(state['locked_until'])
        self.assertEqual(self.db.get_lockout_remaining('email', 'e@x.com', 900) > 0, True)
        # clear removes it
        self.db.clear_login_failures('email', 'e@x.com')
        self.assertEqual(self.db.get_lockout_remaining('email', 'e@x.com', 900), 0)

    def test_registration_failure_and_clear(self):
        self.db.record_registration_failure('ip@x.com', 900, 5, 900)
        state = self.db.get_registration_attempt_state('ip@x.com', 900)
        self.assertEqual(state['failure_count'], 1)
        self.db.clear_registration_failures('ip@x.com')
        self.assertEqual(self.db.get_registration_attempt_state('ip@x.com', 900)['failure_count'], 0)

    # ---- password reset tokens -------------------------------------------
    def test_password_reset_token_single_use(self):
        user = self._create_user()
        expires = '2099-01-01T00:00:00+00:00'
        self.db.create_password_reset_token(user['id'], 'tok-123', expires)
        self.assertEqual(self.db.consume_password_reset_token('tok-123'), user['id'])
        # Second consume must fail (single use)
        self.assertIsNone(self.db.consume_password_reset_token('tok-123'))
        # Unknown token
        self.assertIsNone(self.db.consume_password_reset_token('nope'))

    # ---- profiles ---------------------------------------------------------
    def test_user_profile_defaults_and_upsert(self):
        user = self._create_user()
        defaults = self.db.get_user_profile(user['id'])
        self.assertTrue(defaults['save_conversations'])
        self.assertIsNone(defaults['updated_at'])
        updated = self.db.upsert_user_profile(user['id'], {
            'ageGroup': '30-40', 'sex': 'female', 'allergies': 'penicillin',
            'dietaryPreference': 'veg', 'saveConversations': False, 'preferredVoice': 'en',
        })
        self.assertEqual(updated['age_group'], '30-40')
        self.assertEqual(updated['save_conversations'], False)
        self.assertEqual(updated['allergies'], 'penicillin')

    # ---- predictions / conversations / reports ----------------------------
    def test_predictions(self):
        self.db.save_prediction('r1', 'heart', 'Heart Disease', 40, 'Moderate', 0.7,
                                'factor', {'a': 1}, {'b': 2})
        self.db.save_prediction('r2', 'diabetes', 'Diabetes', 70, 'High', 0.8,
                                'factor2', {'c': 2}, {'d': 3})
        allp = self.db.get_all_predictions(limit=10)
        self.assertEqual(len(allp), 2)
        self.assertEqual(allp[0]['record_id'], 'r2')  # newest first
        self.assertTrue(self.db.delete_prediction('r1'))
        self.assertEqual(len(self.db.get_all_predictions(limit=10)), 1)
        self.db.clear_all_predictions()
        self.assertEqual(self.db.get_all_predictions(limit=10), [])

    def test_conversations_and_messages(self):
        user = self._create_user()
        conv = self.db.create_conversation(user['id'], 'general_physician', 'Headache')
        self.assertEqual(conv['specialist_id'], 'general_physician')
        # add message via the helper used by app
        msg = self.db.add_conversation_message(
            user['id'], conv['conversation_id'], 'assistant', 'Hello', 'routine', 'chat'
        )
        self.assertIsNotNone(msg)
        msgs = self.db.get_conversation_messages(user['id'], conv['conversation_id'])
        self.assertEqual(len(msgs), 1)
        self.assertEqual(msgs[0]['content'], 'Hello')
        # ownership isolation
        self.assertIsNone(self.db.get_conversation(99999, conv['conversation_id']))
        self.assertEqual(len(self.db.get_conversation_messages(99999, conv['conversation_id'])), 0)
        # list shows message_count
        listed = self.db.list_conversations(user['id'])
        self.assertEqual(listed[0]['message_count'], 1)
        # delete
        self.assertTrue(self.db.delete_conversation(user['id'], conv['conversation_id']))
        self.assertIsNone(self.db.get_conversation(user['id'], conv['conversation_id']))

    def test_medical_reports_metadata(self):
        user = self._create_user()
        self.db.save_medical_report(
            user['id'], 'RPT-1', 'lab.pdf', 'application/pdf', 1024,
            '/tmp/private_uploads/user_1/RPT-1.pdf', 'glucose high', 'summary text',
        )
        reports = self.db.list_medical_reports(user['id'])
        self.assertEqual(len(reports), 1)
        self.assertEqual(reports[0]['report_id'], 'RPT-1')
        self.assertEqual(reports[0]['summary'], 'summary text')
        self.assertEqual(self.db.get_medical_report(user['id'], 'RPT-1')['filename'], 'lab.pdf')
        # isolation
        self.assertIsNone(self.db.get_medical_report(99999, 'RPT-1'))
        self.assertTrue(self.db.delete_medical_report(user['id'], 'RPT-1'))
        self.assertEqual(self.db.list_medical_reports(user['id']), [])

    def test_export_user_data(self):
        user = self._create_user()
        self.db.save_prediction('r1', 'heart', 'Heart Disease', 40, 'Moderate', 0.7,
                                'f', {}, {}, user_id=user['id'])
        self.db.create_conversation(user['id'], 'general_physician')
        export = self.db.export_user_data(user['id'])
        self.assertIsNotNone(export)
        self.assertEqual(export['user']['email'], 'user@example.com')
        self.assertEqual(len(export['predictions']), 1)
        self.assertEqual(len(export['conversations']), 1)
        self.assertEqual(export['profile']['user_id'], user['id'])
        self.assertIsNone(self.db.export_user_data(99999))


if __name__ == '__main__':
    unittest.main()