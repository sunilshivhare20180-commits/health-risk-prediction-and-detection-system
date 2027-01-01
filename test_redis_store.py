"""Tests for the open-access Redis prediction backend."""

import unittest

from redis_store import InMemoryRedis, RedisHealthDatabase


class RedisHealthDatabaseTestCase(unittest.TestCase):
    def setUp(self):
        self.db = RedisHealthDatabase(InMemoryRedis())

    def test_predictions(self):
        self.db.save_prediction(
            'r1', 'heart', 'Heart Disease', 40, 'Moderate',
            0.7, 'factor', {'a': 1}, {'b': 2},
        )
        self.db.save_prediction(
            'r2', 'diabetes', 'Diabetes', 70, 'High',
            0.8, 'factor2', {'c': 2}, {'d': 4},
        )
        rows = self.db.get_all_predictions(limit=10)
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0]['record_id'], 'r2')
        self.assertTrue(self.db.delete_prediction('r1'))
        self.assertEqual(len(self.db.get_all_predictions(limit=10)), 1)
        self.db.clear_all_predictions()
        self.assertEqual(self.db.get_all_predictions(limit=10), [])

    def test_prediction_json_with_special_characters(self):
        self.db.save_prediction(
            'r-special', 'heart', 'Heart / Cardiac',
            40, 'Moderate', 0.75, 'Chest pain & stress',
            {'note': 'é & # / ?'}, {'detail': 'A/B C+D'},
        )
        row = self.db.get_all_predictions(limit=1)[0]
        self.assertEqual(row['record_id'], 'r-special')
        self.assertEqual(row['condition_title'], 'Heart / Cardiac')

    def test_delete_missing_record_and_clear(self):
        self.db.save_prediction(
            'r1', 'heart', 'Heart', 40, 'Moderate',
            0.7, 'factor', {}, {},
        )
        self.assertFalse(self.db.delete_prediction('missing'))
        self.assertEqual(len(self.db.get_all_predictions(limit=10)), 1)
        self.db.clear_all_predictions()
        self.assertEqual(self.db.get_all_predictions(limit=10), [])


if __name__ == '__main__':
    unittest.main()
