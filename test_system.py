"""
Automated Test Suite for Disease Risk Prediction System
Tests:
- Model Loading & Scaler Consistency
- Flask API Endpoints (/api/health, /api/predict, /api/explain, /api/history)
- Low Risk vs High Risk Detection
- SQLite Database Ingestion & Retrieval
- Error Handling
"""

import os
import sys
import json
import base64
import re
import io
import unittest
from unittest.mock import patch

# Ensure UTF-8 output
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

import app as app_module
from app import app
import database

class HealthSystemTestCase(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        database.init_db()
        test_email = 'test-runner@healthpulse.local'
        if not database.get_user_by_email(test_email):
            from werkzeug.security import generate_password_hash
            database.create_user('Test Runner', test_email, generate_password_hash('TestPass123'))
        user = database.get_user_by_email(test_email)
        with self.client.session_transaction() as sess:
            sess['user_id'] = user['id']
            sess['user_email'] = user['email']

    def test_01_health_endpoint(self):
        res = self.client.get('/api/health')
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertEqual(data['status'], 'healthy')
        self.assertIn('heart', data['loaded_conditions'])
        self.assertIn('diabetes', data['loaded_conditions'])
        self.assertTrue(data['capabilities']['partial_input_imputation'])
        self.assertTrue(data['capabilities']['server_history'])
        print("[PASS] Test 1: Health endpoint is healthy and models loaded.")

    def test_02_heart_healthy_prediction(self):
        payload = {
            'condition': 'heart',
            'data': {
                'age': 28,
                'gender': 'male',
                'chestPain': 'none',
                'systolic': 115,
                'diastolic': 75,
                'cholesterol': 165,
                'maxHeartRate': 160,
                'exerciseAngina': 'no',
                'stDepression': 0.1,
                'smoking': 'never',
                'familyHistory': 'no'
            }
        }
        res = self.client.post('/api/predict', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertIn('riskScore', data)
        self.assertTrue(data['serverHistoryStored'])
        self.assertTrue(data['recordId'])
        self.assertLess(data['riskScore'], 45, "Young healthy person should have lower risk")
        self.assertEqual(data['riskLevel'], 'Low Risk')
        print(f"[PASS] Test 2: Heart Normal profile assessed correctly (Score: {data['riskScore']}%, {data['riskLevel']})")

    def test_03_heart_high_risk_prediction(self):
        payload = {
            'condition': 'heart',
            'data': {
                'age': 65,
                'gender': 'male',
                'chestPain': 'typical',
                'systolic': 165,
                'diastolic': 98,
                'cholesterol': 280,
                'maxHeartRate': 110,
                'exerciseAngina': 'yes',
                'stDepression': 2.8,
                'smoking': 'current',
                'familyHistory': 'yes'
            }
        }
        res = self.client.post('/api/predict', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertGreater(data['riskScore'], 60, "Severe symptom profile should have high risk")
        self.assertEqual(data['riskLevel'], 'High Risk')
        print(f"[PASS] Test 3: Heart High Risk profile assessed correctly (Score: {data['riskScore']}%, {data['riskLevel']})")

    def test_04_diabetes_prediction(self):
        payload = {
            'condition': 'diabetes',
            'data': {
                'age': 52,
                'gender': 'male',
                'bmi': 32.5,
                'glucose': 168,
                'hba1c': 7.6,
                'activity': 'sedentary',
                'symptoms': 'frequent',
                'familyHistory': 'yes'
            }
        }
        res = self.client.post('/api/predict', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertIn('factors', data)
        self.assertGreater(len(data['factors']), 0)
        print(f"[PASS] Test 4: Diabetes prediction evaluated (Score: {data['riskScore']}%, {data['riskLevel']})")

    def test_05_ai_explanation(self):
        payload = {
            'condition': 'heart',
            'input': {'age': 65, 'systolic': 165},
            'prediction': {'riskScore': 78, 'riskLevel': 'High Risk', 'confidence': 92.4, 'factors': [{'name': 'Systolic BP'}]}
        }
        res = self.client.post('/api/explain', json=payload)
        self.assertEqual(res.status_code, 200)
        data = res.get_json()
        self.assertIn('narrative', data)
        self.assertIn('keyTakeaways', data)
        print("[PASS] Test 5: AI Explanation generated plain-English narrative.")

    def test_06_database_history(self):
        res = self.client.get('/api/history')
        self.assertEqual(res.status_code, 200)
        rows = res.get_json()
        self.assertIsInstance(rows, list)
        print(f"[PASS] Test 6: SQLite history holds {len(rows)} logged assessments.")

    def test_07_every_condition_maps_form_values_to_model_columns(self):
        fixtures = {
            'heart': (
                {'age': 40, 'gender': 'male', 'chestPain': 'typical', 'systolic': 132, 'diastolic': 84,
                 'cholesterol': 214, 'maxHeartRate': 150, 'exerciseAngina': 'yes', 'stDepression': 1.4,
                 'smoking': 'former', 'familyHistory': 'yes'},
                [40, 1, 3, 132, 84, 214, 150, 1, 1.4, 1, 1]
            ),
            'diabetes': (
                {'age': 45, 'gender': 'female', 'height': 160, 'weight': 64, 'glucose': 120, 'hba1c': 6.2,
                 'activity': 'moderate', 'symptoms': 'mild', 'familyHistory': 'yes'},
                [45, 0, 25, 120, 6.2, 1, 1, 1]
            ),
            'hypertension': (
                {'age': 48, 'systolic': 138, 'diastolic': 88, 'heartRate': 76, 'saltIntake': 'high',
                 'stress': 'low', 'sleepHours': 8, 'familyHistory': 'no'},
                [48, 138, 88, 76, 2, 0, 8, 0]
            ),
            'stroke': (
                {'age': 67, 'gender': 'female', 'hypertension': 'yes', 'heartDisease': 'no',
                 'avgGlucose': 154, 'bmi': 29, 'smoking': 'current', 'numbness': 'occasional'},
                [67, 0, 1, 0, 154, 29, 2, 1]
            ),
            'kidney': (
                {'age': 55, 'systolic': 140, 'creatinine': 1.6, 'bun': 26, 'albumin': 'positive_moderate',
                 'edema': 'mild', 'hasDiabetes': 'yes'},
                [55, 140, 1.6, 26, 2, 1, 1]
            ),
            'liver': (
                {'age': 44, 'gender': 'male', 'totalBilirubin': 1.7, 'directBilirubin': 0.4,
                 'alt': 68, 'ast': 46, 'alcohol': 'regular', 'jaundice': 'mild_fatigue'},
                [44, 1, 1.7, 0.4, 68, 46, 2, 1]
            )
        }

        class CapturingScaler:
            def __init__(self):
                self.frame = None

            def transform(self, frame):
                self.frame = frame.copy()
                return frame.to_numpy()

        class FixedModel:
            def predict_proba(self, _values):
                return [[0.25, 0.75]]

        for condition, (inputs, expected_values) in fixtures.items():
            with self.subTest(condition=condition):
                features = app_module.CONDITION_FEATURES[condition]
                scaler = CapturingScaler()
                package = {
                    'model': FixedModel(),
                    'scaler': scaler,
                    'features': features,
                    'condition_name': condition.title(),
                    'feature_importances': []
                }
                with patch.dict(app_module.LOADED_PACKAGES, {condition: package}), \
                     patch.object(app_module.database, 'save_prediction'):
                    response = self.client.post('/api/predict', json={
                        'condition': condition,
                        'data': inputs
                    })

                self.assertEqual(response.status_code, 200, response.get_json())
                self.assertEqual(list(scaler.frame.columns), features)
                self.assertFalse(response.get_json()['probabilityCalibrated'])
                actual_values = scaler.frame.iloc[0].tolist()
                self.assertEqual(len(actual_values), len(expected_values))
                for actual, expected in zip(actual_values, expected_values):
                    self.assertAlmostEqual(actual, expected)

    def test_07_calibrated_model_probability_is_used_for_positive_class(self):
        class FixedModel:
            classes_ = [0, 1]

            def predict_proba(self, _values):
                return [[0.9, 0.1]]

        class FixedCalibrator:
            classes_ = [1, 0]

            def __init__(self, probabilities):
                self.probabilities = probabilities

            def predict_proba(self, _values):
                return [self.probabilities]

        inputs = {
            'age': 40, 'gender': 'male', 'chestPain': 'none', 'systolic': 120,
            'diastolic': 80, 'cholesterol': 190, 'maxHeartRate': 150,
            'exerciseAngina': 'no', 'stDepression': 0.5, 'smoking': 'never',
            'familyHistory': 'no'
        }
        for probabilities, expected_score in [([0.72, 0.28], 72), ([1, 0], 100), ([0, 1], 0)]:
            package = {
                'model': FixedModel(),
                'calibrator': FixedCalibrator(probabilities),
                'scaler': type('Scaler', (), {'transform': lambda self, frame: frame.to_numpy()})(),
                'features': app_module.CONDITION_FEATURES['heart'],
                'condition_name': 'Heart',
                'model_name': 'Logistic Regression',
                'feature_importances': []
            }
            with self.subTest(expected_score=expected_score), \
                 patch.dict(app_module.LOADED_PACKAGES, {'heart': package}), \
                 patch.object(app_module.database, 'save_prediction'):
                response = self.client.post('/api/predict', json={
                    'condition': 'heart',
                    'data': inputs
                })

            self.assertEqual(response.status_code, 200, response.get_json())
            result = response.get_json()
            self.assertEqual(result['riskScore'], expected_score)
            self.assertTrue(result['probabilityCalibrated'])

    def test_08_backend_rejects_out_of_range_and_unknown_category_values(self):
        package = {
            'model': type('Model', (), {'predict_proba': lambda self, _values: [[0.5, 0.5]]})(),
            'scaler': type('Scaler', (), {'transform': lambda self, frame: frame.to_numpy()})(),
            'features': app_module.CONDITION_FEATURES['heart'],
            'condition_name': 'Heart',
            'feature_importances': []
        }
        valid = {
            'age': 40, 'gender': 'male', 'chestPain': 'none', 'systolic': 120, 'diastolic': 80,
            'cholesterol': 190, 'maxHeartRate': 150, 'exerciseAngina': 'no', 'stDepression': 0.5,
            'smoking': 'never', 'familyHistory': 'no'
        }
        cases = [
            ({**valid, 'systolic': 900}, 'must be between'),
            ({**valid, 'smoking': 'sometimes'}, 'valid option'),
            ({**valid, 'age': float('nan')}, 'finite number')
        ]
        with patch.dict(app_module.LOADED_PACKAGES, {'heart': package}), \
             patch.object(app_module.database, 'save_prediction'):
            for payload, message in cases:
                with self.subTest(message=message):
                    response = self.client.post('/api/predict', json={'condition': 'heart', 'data': payload})
                    self.assertEqual(response.status_code, 400)
                    self.assertIn(message, response.get_json()['error'])

    def test_09_partial_assessments_impute_missing_inputs_for_every_condition(self):
        class CapturingScaler:
            def __init__(self):
                self.frame = None

            def transform(self, frame):
                self.frame = frame.copy()
                return frame.to_numpy()

        class FixedModel:
            def predict_proba(self, _values):
                return [[0.4, 0.6]]

        for condition, features in app_module.CONDITION_FEATURES.items():
            imputation_values = {}
            for feature in features:
                normalized = app_module.normalize_feature_name(feature)
                categories = app_module.FEATURE_CATEGORIES.get(normalized)
                if categories:
                    value = next(iter(categories.values()))
                else:
                    minimum, maximum = app_module.FEATURE_RANGES.get(normalized, (0, 100))
                    value = (minimum + maximum) / 2
                imputation_values[normalized] = value

            scaler = CapturingScaler()
            package = {
                'model': FixedModel(),
                'scaler': scaler,
                'features': features,
                'condition_name': condition.title(),
                'feature_importances': [],
                'imputation_values': imputation_values
            }
            with self.subTest(condition=condition), \
                 patch.dict(app_module.LOADED_PACKAGES, {condition: package}), \
                 patch.object(app_module.database, 'save_prediction'):
                response = self.client.post('/api/predict', json={
                    'condition': condition,
                    'data': {'age': 40}
                })

            self.assertEqual(response.status_code, 200, response.get_json())
            result = response.get_json()
            self.assertEqual(result['providedInputCount'], 1)
            self.assertEqual(result['totalModelInputs'], len(features))
            self.assertEqual(len(result['imputedInputs']), len(features) - 1)
            self.assertEqual(list(scaler.frame.columns), features)

    def test_10_loaded_models_impute_missing_inputs_for_every_condition(self):
        with patch.object(app_module, 'DATA_DIR', os.path.join(app_module.BASE_DIR, '__missing_data_dir__')), \
             patch.object(app_module.database, 'save_prediction'):
            for condition, features in app_module.CONDITION_FEATURES.items():
                with self.subTest(condition=condition):
                    response = self.client.post('/api/predict', json={
                        'condition': condition,
                        'data': {'age': 40}
                    })

                    self.assertEqual(response.status_code, 200, response.get_json())
                    result = response.get_json()
                    self.assertEqual(result['providedInputCount'], 1)
                    self.assertEqual(result['totalModelInputs'], len(features))
                    self.assertEqual(len(result['imputedInputs']), len(features) - 1)

    def test_10_partial_assessment_requires_at_least_one_value(self):
        with patch.dict(app_module.LOADED_PACKAGES, {'heart': {
            'model': type('Model', (), {'predict_proba': lambda self, _values: [[0.5, 0.5]]})(),
            'scaler': type('Scaler', (), {'transform': lambda self, frame: frame.to_numpy()})(),
            'features': app_module.CONDITION_FEATURES['heart'],
            'condition_name': 'Heart',
            'feature_importances': [],
            'imputation_values': {}
        }}):
            response = self.client.post('/api/predict', json={'condition': 'heart', 'data': {}})
        self.assertEqual(response.status_code, 400)
        self.assertIn('at least one', response.get_json()['error'])

    def test_11_missing_model_returns_actionable_not_found(self):
        with patch.dict(app_module.LOADED_PACKAGES, {}, clear=True):
            response = self.client.post('/api/predict', json={
                'condition': 'heart',
                'data': {}
            })
        self.assertEqual(response.status_code, 404)
        self.assertIn('not available', response.get_json()['error'])

    def test_12_health_endpoint_reports_missing_models(self):
        with patch.dict(app_module.LOADED_PACKAGES, {}, clear=True):
            response = self.client.get('/api/health')
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data['status'], 'degraded')
        self.assertEqual(set(data['missing_conditions']), set(app_module.CONDITION_FEATURES))

    def test_11_extract_report_endpoint(self):
        model_result = {
            'is_medical_report': True,
            'fields': {
                'systolic': {'value': 150, 'confidence': 0.99, 'evidence': 'Blood Pressure: 150/92 mmHg'},
                'diastolic': {'value': 92, 'confidence': 0.99, 'evidence': 'Blood Pressure: 150/92 mmHg'},
                'cholesterol': {'value': 240, 'confidence': 0.97, 'evidence': 'Total Cholesterol 240 mg/dL'},
                'glucose': {'value': 135, 'confidence': 0.97, 'evidence': 'Fasting Blood Glucose 135 mg/dL'},
                'age': {'value': 58, 'confidence': 0.98, 'evidence': 'Age: 58'},
                'gender': {'value': 'male', 'confidence': 0.99, 'evidence': 'Gender: Male'},
                'creatinine': {'value': 2, 'confidence': 0.99, 'evidence': 'Creatinine: 2'}
            }
        }
        with patch.object(app_module, '_gemini_extract_document', return_value=(model_result, None)):
            response = self.client.post('/api/extract_report', json={
                'condition': 'heart',
                'text': (
                    'Clinical laboratory report. Blood Pressure: 150/92 mmHg. '
                    'Total Cholesterol 240 mg/dL. Fasting Blood Glucose 135 mg/dL. '
                    'Age: 58. Gender: Male. Creatinine: 2 mg/dL.'
                ),
                'filename': 'clinic.txt'
            })
        self.assertEqual(response.status_code, 200)
        data = response.get_json()
        self.assertEqual(data['status'], 'success')
        self.assertEqual(data['extracted']['systolic'], 150)
        self.assertEqual(data['extracted']['diastolic'], 92)
        self.assertEqual(data['extracted']['cholesterol'], 240)
        self.assertNotIn('glucose', data['extracted'])
        self.assertNotIn('creatinine', data['extracted'])
        self.assertEqual(data['extracted']['age'], 58)
        self.assertEqual(data['extracted']['gender'], 'male')
        self.assertIn('stDepression', data['missing'])

    def test_12_report_extraction_requires_gemini_configuration(self):
        with patch.dict(os.environ, {'GEMINI_API_KEY': ''}):
            response = self.client.post('/api/extract_report', json={
                'condition': 'heart',
                'text': 'Medical laboratory report. Fasting glucose: 120 mg/dL.'
            })
        self.assertEqual(response.status_code, 503)
        self.assertIn('GEMINI_API_KEY', response.get_json()['error'])

    def test_13_report_extraction_rejects_nonmedical_documents_without_filling(self):
        with patch.object(app_module, '_gemini_extract_document', return_value=({
            'is_medical_report': False,
            'fields': {'age': {'value': 35, 'confidence': 0.99, 'evidence': 'Question 1: Age 35'}}
        }, None)) as extract:
            response = self.client.post('/api/extract_report', json={
                'condition': 'heart', 'text': 'Mathematics examination paper', 'filename': 'exam.txt'
            })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['status'], 'not_medical')
        self.assertEqual(response.get_json()['extracted'], {})
        extract.assert_not_called()

    def test_14_report_extraction_filters_confidence_ranges_and_select_values(self):
        result = app_module._validate_extracted_report({
            'is_medical_report': True,
            'fields': {
                'age': {'value': 42, 'confidence': 0.95, 'evidence': 'Age: 42'},
                'systolic': {'value': 500, 'confidence': 0.99, 'evidence': 'Systolic BP: 500'},
                'gender': {'value': 'probably male', 'confidence': 0.99, 'evidence': 'Sex uncertain'},
                'smoking': {'value': 'current', 'confidence': 0.5, 'evidence': 'Maybe current smoker'},
                'glucose': {'value': 120, 'confidence': 0.99, 'evidence': 'Glucose: 120'}
            }
        }, 'heart', 'report.pdf', (
            'Patient clinical laboratory report. Age: 42. Systolic BP: 500. '
            'Sex uncertain. Maybe current smoker. Glucose: 120.'
        ))
        self.assertEqual(result['extracted'], {'age': 42})
        self.assertIn('systolic', result['ignored'])
        self.assertIn('gender', result['ignored'])
        self.assertIn('smoking', result['ignored'])
        self.assertNotIn('glucose', result['ignored'])
        diabetes_result = app_module._validate_extracted_report({
            'is_medical_report': True,
            'fields': {'weight': {'value': 85.5, 'confidence': 0.99, 'evidence': 'Weight: 85.5 kg'}}
        }, 'diabetes', 'report.pdf', 'Clinical laboratory report. Weight: 85.5 kg.')
        self.assertEqual(diabetes_result['extracted'], {'weight': 85.5})

    def test_15_report_synonyms_and_condition_field_catalog_are_complete(self):
        expected = set()
        for condition in app_module.REPORT_FIELDS_BY_CONDITION.values():
            expected.update(condition)
        self.assertEqual(expected, set(app_module.REPORT_FIELD_SYNONYMS))
        self.assertEqual(expected, set(app_module.REPORT_FIELD_OPTIONS) | set(app_module.REPORT_FIELD_RANGES))
        with open(os.path.join(os.path.dirname(__file__), 'js', 'conditions.js'), encoding='utf-8') as catalog:
            javascript_field_ids = set(re.findall(r"\bid:\s*'([^']+)'", catalog.read()))
        javascript_field_ids.difference_update(set(app_module.REPORT_FIELDS_BY_CONDITION) - expected)
        self.assertEqual(javascript_field_ids, expected)

    def test_16_multipart_report_upload_reaches_gemini_adapter(self):
        model_result = {
            'is_medical_report': True,
            'fields': {'hba1c': {'value': 6.4, 'confidence': 0.98, 'evidence': 'HbA1c: 6.4%'}}
        }
        with patch.object(app_module, '_gemini_extract_document', return_value=(model_result, None)) as extract:
            response = self.client.post('/api/extract_report', data={
                'condition': 'diabetes',
                'file': (io.BytesIO(b'Clinical laboratory report. HbA1c: 6.4%.'), 'lab.txt')
            }, content_type='multipart/form-data')
        self.assertEqual(response.status_code, 200, response.get_json())
        self.assertEqual(response.get_json()['extracted'], {'hba1c': 6.4})
        self.assertEqual(extract.call_args.args[1:3], ('text/plain', 'diabetes'))

        response = self.client.post('/api/extract_report', data={
            'condition': 'diabetes',
            'file': (io.BytesIO(b'question paper'), 'exam.docx')
        }, content_type='multipart/form-data')
        self.assertEqual(response.status_code, 400)

    def test_17_report_extraction_rejects_evidence_not_present_in_source(self):
        result = app_module._validate_extracted_report({
            'is_medical_report': True,
            'fields': {
                'age': {'value': 58, 'confidence': 0.99, 'evidence': 'Patient age: 58'}
            }
        }, 'heart', 'report.txt', 'Clinical laboratory report. Patient age: 48. Blood pressure: 120/80.')
        self.assertEqual(result['status'], 'no_values')
        self.assertEqual(result['extracted'], {})
        self.assertIn('age', result['ignored'])

    def test_18_extract_report_rejects_non_object_json_payloads(self):
        malformed_payloads = [
            [],
            ['text', 'clinical report'],
            'clinical laboratory report',
            42,
            True,
            None
        ]
        with patch.object(app_module, '_gemini_extract_document') as extract:
            for payload in malformed_payloads:
                with self.subTest(payload=payload):
                    if payload is None:
                        response = self.client.post(
                            '/api/extract_report',
                            data='null',
                            content_type='application/json'
                        )
                    else:
                        response = self.client.post('/api/extract_report', json=payload)
                    self.assertEqual(response.status_code, 400)
                    self.assertIn('JSON object', response.get_json()['error'])
            extract.assert_not_called()

    def test_19_image_report_uses_gemini_transcription_and_checks_evidence(self):
        model_result = {
            'is_medical_report': True,
            'document_text': 'Clinical laboratory report. HbA1c: 6.4%.',
            'fields': {
                'hba1c': {'value': 6.4, 'confidence': 0.99, 'evidence': 'HbA1c: 6.4%'}
            }
        }
        image_bytes = b'\x89PNG\r\n\x1a\nfixture'
        with patch.object(app_module, '_gemini_extract_document', return_value=(model_result, None)) as extract:
            response = self.client.post('/api/extract_report', data={
                'condition': 'diabetes',
                'file': (io.BytesIO(image_bytes), 'lab.png')
            }, content_type='multipart/form-data')
        self.assertEqual(response.status_code, 200, response.get_json())
        result = response.get_json()
        self.assertEqual(result['extracted'], {'hba1c': 6.4})
        self.assertEqual(result['verificationMethod'], 'ai_vision_transcription')
        self.assertIn('not independently verified', result['reviewWarning'])
        self.assertEqual(extract.call_args.args[:3], (image_bytes, 'image/png', 'diabetes'))

    def test_20_scanned_pdf_uses_gemini_transcription(self):
        model_result = {
            'is_medical_report': True,
            'document_text': 'Clinical laboratory report. Creatinine: 1.2 mg/dL.',
            'fields': {
                'creatinine': {'value': 1.2, 'confidence': 0.98, 'evidence': 'Creatinine: 1.2 mg/dL'}
            }
        }
        pdf_bytes = b'%PDF-1.4 scanned fixture'
        with patch.object(app_module, '_extract_pdf_text', return_value=''), \
             patch.object(app_module, '_gemini_extract_document', return_value=(model_result, None)) as extract:
            response = self.client.post('/api/extract_report', data={
                'condition': 'kidney',
                'file': (io.BytesIO(pdf_bytes), 'scan.pdf')
            }, content_type='multipart/form-data')
        self.assertEqual(response.status_code, 200, response.get_json())
        result = response.get_json()
        self.assertEqual(result['extracted'], {'creatinine': 1.2})
        self.assertEqual(result['verificationMethod'], 'ai_vision_transcription')
        self.assertEqual(extract.call_args.args[:3], (pdf_bytes, 'application/pdf', 'kidney'))

    def test_21_image_value_not_in_transcription_is_ignored(self):
        model_result = {
            'is_medical_report': True,
            'document_text': 'Clinical laboratory report. HbA1c: 6.4%.',
            'fields': {
                'hba1c': {'value': 6.9, 'confidence': 0.99, 'evidence': 'HbA1c: 6.9%'}
            }
        }
        with patch.object(app_module, '_gemini_extract_document', return_value=(model_result, None)):
            response = self.client.post('/api/extract_report', data={
                'condition': 'diabetes',
                'file': (io.BytesIO(b'\x89PNG\r\n\x1a\nfixture'), 'lab.png')
            }, content_type='multipart/form-data')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.get_json()['status'], 'no_values')
        self.assertEqual(response.get_json()['extracted'], {})

    def test_22_image_without_transcription_returns_clear_error(self):
        with patch.object(app_module, '_gemini_extract_document', return_value=({
            'is_medical_report': True,
            'fields': {}
        }, None)):
            response = self.client.post('/api/extract_report', data={
                'condition': 'diabetes',
                'file': (io.BytesIO(b'\x89PNG\r\n\x1a\nfixture'), 'lab.png')
            }, content_type='multipart/form-data')
        self.assertEqual(response.status_code, 422)
        self.assertIn('could not be transcribed', response.get_json()['error'])

    def test_23_gemini_request_includes_image_bytes_for_vision(self):
        model_result = {
            'is_medical_report': True,
            'document_text': 'Clinical laboratory report. HbA1c: 6.4%.',
            'fields': {}
        }
        response_payload = {
            'candidates': [{
                'content': {'parts': [{'text': json.dumps(model_result)}]}
            }]
        }
        with patch.dict(os.environ, {'GEMINI_API_KEY': 'test-key'}), \
             patch.dict(app_module.app.config, {'GEMINI_SESSION_API_KEY': ''}), \
             patch.object(app_module.urllib.request, 'urlopen') as urlopen:
            urlopen.return_value.__enter__.return_value.read.return_value = json.dumps(
                response_payload
            ).encode('utf-8')
            result, error = app_module._gemini_extract_document(
                b'\x89PNG\r\n\x1a\nimage-bytes',
                'image/png',
                'diabetes'
            )

        self.assertIsNone(error)
        self.assertEqual(result['document_text'], model_result['document_text'])
        request = urlopen.call_args.args[0]
        request_payload = json.loads(request.data)
        inline_data = request_payload['contents'][0]['parts'][1]['inline_data']
        self.assertEqual(inline_data['mime_type'], 'image/png')
        self.assertEqual(
            base64.b64decode(inline_data['data']),
            b'\x89PNG\r\n\x1a\nimage-bytes'
        )
        self.assertEqual(request.get_header('X-goog-api-key'), 'test-key')

    def test_24_api_accepts_same_origin_and_rejects_foreign_origin(self):
        same_origin = self.client.get('/api/health', headers={'Origin': 'http://localhost'})
        foreign_origin = self.client.get('/api/health', headers={'Origin': 'https://attacker.test'})
        self.assertEqual(same_origin.status_code, 200)
        self.assertEqual(foreign_origin.status_code, 403)

    def test_26_public_proxy_requests_do_not_store_or_expose_server_history(self):
        headers = {'Host': 'healthpulse.example', 'Origin': 'https://healthpulse.example'}
        local_proxy = {'REMOTE_ADDR': '127.0.0.1'}
        login_res = self.client.post(
            '/api/auth/login',
            json={'email': 'test-runner@healthpulse.local', 'password': 'TestPass123'},
            headers=headers,
            environ_overrides=local_proxy
        )
        self.assertEqual(login_res.status_code, 200)
        with patch.object(app_module.database, 'save_prediction') as save_prediction:
            response = self.client.post(
                '/api/predict',
                json={'condition': 'heart', 'data': {'age': 40}},
                headers=headers,
                environ_overrides=local_proxy
            )
        self.assertEqual(response.status_code, 200, response.get_json())
        result = response.get_json()
        self.assertFalse(result['serverHistoryStored'])
        self.assertNotIn('recordId', result)
        save_prediction.assert_not_called()

        history = self.client.get(
            '/api/history',
            headers=headers,
            environ_overrides=local_proxy
        )
        self.assertEqual(history.status_code, 403)

    def test_25_select_value_must_appear_in_its_verified_evidence(self):
        result = app_module._validate_extracted_report({
            'is_medical_report': True,
            'fields': {
                'gender': {'value': 'male', 'confidence': 0.99, 'evidence': 'Clinical laboratory report'}
            }
        }, 'heart', 'report.txt', 'Clinical laboratory report. Blood pressure not listed. No gender listed.')
        self.assertEqual(result['extracted'], {})
        self.assertIn('gender', result['ignored'])

    def test_21_text_pdf_evidence_is_verified_against_extracted_pdf_text(self):
        from pypdf import PdfWriter
        from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

        writer = PdfWriter()
        page = writer.add_blank_page(width=612, height=792)
        font = DictionaryObject({
            NameObject('/Type'): NameObject('/Font'),
            NameObject('/Subtype'): NameObject('/Type1'),
            NameObject('/BaseFont'): NameObject('/Helvetica')
        })
        font_ref = writer._add_object(font)
        page[NameObject('/Resources')] = DictionaryObject({
            NameObject('/Font'): DictionaryObject({NameObject('/F1'): font_ref})
        })
        text_stream = DecodedStreamObject()
        text_stream.set_data(
            b'BT /F1 12 Tf 72 720 Td (Clinical laboratory report. HbA1c: 6.4%.) Tj ET'
        )
        page[NameObject('/Contents')] = writer._add_object(text_stream)
        pdf_file = io.BytesIO()
        writer.write(pdf_file)

        model_result = {
            'is_medical_report': True,
            'fields': {
                'hba1c': {'value': 6.4, 'confidence': 0.99, 'evidence': 'HbA1c: 6.4%'}
            }
        }
        with patch.object(app_module, '_gemini_extract_document', return_value=(model_result, None)) as extract:
            response = self.client.post('/api/extract_report', data={
                'condition': 'diabetes',
                'file': (io.BytesIO(pdf_file.getvalue()), 'lab.pdf')
            }, content_type='multipart/form-data')
        self.assertEqual(response.status_code, 200, response.get_json())
        self.assertEqual(response.get_json()['extracted'], {'hba1c': 6.4})
        self.assertEqual(extract.call_args.args[1:3], ('application/pdf', 'diabetes'))

    def test_22_numeric_evidence_must_match_the_field_label(self):
        result = app_module._validate_extracted_report({
            'is_medical_report': True,
            'fields': {
                'age': {'value': 58, 'confidence': 0.99, 'evidence': 'Blood pressure: 58'}
            }
        }, 'heart', 'report.txt', (
            'Clinical laboratory report. Blood pressure: 58. Patient age: 40.'
        ))
        self.assertEqual(result['extracted'], {})
        self.assertIn('age', result['ignored'])

    def test_23_numeric_evidence_is_associated_with_its_field_across_all_conditions(self):
        for condition, field_ids in app_module.REPORT_FIELDS_BY_CONDITION.items():
            for field_id in field_ids:
                if field_id not in app_module.REPORT_FIELD_RANGES:
                    continue
                with self.subTest(condition=condition, field=field_id):
                    minimum, maximum = app_module.REPORT_FIELD_RANGES[field_id]
                    value = round((minimum + maximum) / 2, 2)
                    label = app_module.REPORT_FIELD_SYNONYMS[field_id][0]
                    evidence = f'{label}: {value:g}'
                    source = f'Patient clinical laboratory report. {evidence}.'
                    self.assertTrue(
                        app_module._evidence_matches_source(field_id, value, evidence, source)
                    )
                    self.assertFalse(
                        app_module._evidence_matches_source(field_id, value + 1.125, evidence, source)
                    )

    def test_24_blood_pressure_pair_preserves_systolic_and_diastolic_order(self):
        for evidence in ('Blood pressure: 150/92 mmHg', 'BP: 150/92 mmHg', 'B.P. 150/92 mmHg'):
            with self.subTest(evidence=evidence):
                source = f'Patient clinical report. {evidence}.'
                self.assertTrue(app_module._evidence_matches_source('systolic', 150, evidence, source))
                self.assertTrue(app_module._evidence_matches_source('diastolic', 92, evidence, source))
                self.assertFalse(app_module._evidence_matches_source('systolic', 92, evidence, source))
                self.assertFalse(app_module._evidence_matches_source('diastolic', 150, evidence, source))

    def test_25_all_select_values_require_their_explicit_unnegated_evidence(self):
        for field_id, options in app_module.REPORT_FIELD_OPTIONS.items():
            label = app_module.REPORT_FIELD_SYNONYMS[field_id][0]
            for option, aliases in options.items():
                with self.subTest(field=field_id, option=option):
                    evidence = f'{label}: {aliases[0]}'
                    source = f'Patient clinical report. {evidence}.'
                    self.assertTrue(
                        app_module._evidence_matches_source(field_id, option, evidence, source)
                    )
            option_values = list(options)
            if len(option_values) > 1:
                conflicting_option = option_values[-1]
                evidence = f'{label}: {options[conflicting_option][0]}'
                source = f'Patient clinical report. {evidence}.'
                self.assertFalse(
                    app_module._evidence_matches_source(field_id, option_values[0], evidence, source)
                )

        evidence = 'Smoking status: never smoker'
        source = f'Patient clinical report. {evidence}.'
        self.assertTrue(app_module._evidence_matches_source('smoking', 'never', evidence, source))
        self.assertFalse(app_module._evidence_matches_source('smoking', 'current', evidence, source))

        evidence = 'Smoking status: former smoker'
        source = f'Patient clinical report. {evidence}.'
        self.assertTrue(app_module._evidence_matches_source('smoking', 'former', evidence, source))
        self.assertFalse(app_module._evidence_matches_source('smoking', 'current', evidence, source))

    def test_27_pwa_assets_and_manifest_routes_return_200(self):
        for route in ('/', '/index.html', '/manifest.json', '/sw.js', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png'):
            with self.subTest(route=route):
                with self.client.get(route) as resp:
                    self.assertEqual(resp.status_code, 200)
        with self.client.get('/sw.js') as sw_resp:
            self.assertEqual(sw_resp.headers.get('Service-Worker-Allowed'), '/')
        with self.client.get('/manifest.json') as manifest_resp:
            manifest = manifest_resp.get_json()
            self.assertEqual(len(manifest['icons']), 3)

    def test_28_database_serverless_and_custom_path_resolution(self):
        import tempfile
        with patch.dict(os.environ, {'VERCEL': '1', 'HEALTHPULSE_DB_PATH': ''}, clear=False):
            resolved = app_module.database.resolve_db_path()
            self.assertEqual(
                os.path.dirname(resolved),
                os.path.abspath(tempfile.gettempdir())
            )
            self.assertTrue(resolved.endswith('healthpulse_predictions.db'))

        with tempfile.TemporaryDirectory() as tmpdir:
            custom_db = os.path.join(tmpdir, 'nested', 'custom.db')
            with patch.dict(os.environ, {'HEALTHPULSE_DB_PATH': custom_db}, clear=False):
                self.assertEqual(app_module.database.resolve_db_path(), custom_db)
                with patch.object(app_module.database, 'DB_PATH', custom_db):
                    app_module.database.init_db()
                    app_module.database.save_prediction(
                        'rec-vercel-test', 'heart', 'Heart Disease', 22, 'Low Risk', 0.9, 'Age', {'age': 35}, {'score': 22}
                    )
                    rows = app_module.database.get_all_predictions(limit=5)
                    self.assertEqual(len(rows), 1)
                    self.assertEqual(rows[0]['record_id'], 'rec-vercel-test')
                    self.assertTrue(app_module.database.delete_prediction('rec-vercel-test'))
                    self.assertEqual(app_module.database.get_all_predictions(limit=5), [])

    def test_29_auth_registration_login_logout_and_protected_access(self):
        import tempfile
        import uuid

        with tempfile.TemporaryDirectory() as tmpdir:
            auth_db = os.path.join(tmpdir, 'auth_test.db')
            with patch.object(app_module.database, 'DB_PATH', auth_db):
                app_module.database.init_db()
                unauth = app.test_client()

                # 1. Protected pages redirect to /login and protected APIs return 401
                for page_route in ('/', '/index.html'):
                    with unauth.get(page_route) as resp:
                        self.assertEqual(resp.status_code, 302)
                        self.assertIn('/login', resp.headers.get('Location', ''))

                with unauth.post('/api/predict', json={'condition': 'heart', 'data': {'age': 40}}) as api_resp:
                    self.assertEqual(api_resp.status_code, 401)

                # 2. Login and Register pages are publicly accessible
                for auth_page in ('/login', '/register'):
                    with unauth.get(auth_page) as resp:
                        self.assertEqual(resp.status_code, 200)

                # 3. Validation checks on registration
                bad_reg = unauth.post('/api/auth/register', json={
                    'fullName': 'Alice Smith',
                    'email': 'alice@example.com',
                    'password': 'Password1',
                    'confirmPassword': 'Mismatch1'
                })
                self.assertEqual(bad_reg.status_code, 400)

                # 4. Successful registration stores hashed password & prevents duplicate email
                email = f'alice.{uuid.uuid4().hex[:8]}@example.com'
                raw_pw = 'SecurePass123'
                reg_resp = unauth.post('/api/auth/register', json={
                    'fullName': 'Alice Smith',
                    'email': email,
                    'password': raw_pw,
                    'confirmPassword': raw_pw
                })
                self.assertEqual(reg_resp.status_code, 201, reg_resp.get_json())
                stored = app_module.database.get_user_by_email(email)
                self.assertIsNotNone(stored)
                self.assertNotEqual(stored['password_hash'], raw_pw)

                dup_resp = unauth.post('/api/auth/register', json={
                    'fullName': 'Alice Clone',
                    'email': email,
                    'password': raw_pw,
                    'confirmPassword': raw_pw
                })
                self.assertEqual(dup_resp.status_code, 409)

                # 5. Authenticated access succeeds on protected page
                with unauth.get('/') as home_resp:
                    self.assertEqual(home_resp.status_code, 200)

                # 6. Logout terminates the session and restores protection
                logout_resp = unauth.post('/api/auth/logout')
                self.assertEqual(logout_resp.status_code, 200)
                with unauth.get('/api/auth/me') as me_after_logout:
                    self.assertEqual(me_after_logout.status_code, 401)
                with unauth.get('/') as home_after_logout:
                    self.assertEqual(home_after_logout.status_code, 302)

                # 7. Invalid login rejected; valid login with rememberMe restores access
                bad_login = unauth.post('/api/auth/login', json={
                    'email': email,
                    'password': 'WrongPassword9',
                    'rememberMe': False
                })
                self.assertEqual(bad_login.status_code, 401)

                good_login = unauth.post('/api/auth/login', json={
                    'email': email,
                    'password': raw_pw,
                    'rememberMe': True
                })
                self.assertEqual(good_login.status_code, 200, good_login.get_json())
                with unauth.get('/api/auth/me') as me_after_login:
                    self.assertEqual(me_after_login.status_code, 200)
                    self.assertEqual(me_after_login.get_json()['user']['email'], email)
                with unauth.get('/') as home_after_login:
                    self.assertEqual(home_after_login.status_code, 200)

    def test_30_login_redirect_and_rate_limit_hardening(self):
        import tempfile
        import uuid

        from werkzeug.security import generate_password_hash

        with tempfile.TemporaryDirectory() as tmpdir:
            auth_db = os.path.join(tmpdir, 'auth_hardening.db')
            with patch.object(app_module.database, 'DB_PATH', auth_db):
                app_module.database.init_db()
                email = f'hardened.{uuid.uuid4().hex[:8]}@example.com'
                app_module.database.create_user(
                    'Hardened User',
                    email,
                    generate_password_hash('SecurePass123')
                )
                client = app.test_client()

                invalid_remember = client.post('/api/auth/login', json={
                    'email': email,
                    'password': 'SecurePass123',
                    'rememberMe': 'false'
                })
                self.assertEqual(invalid_remember.status_code, 400)

                for _attempt in range(app_module.auth.LOGIN_MAX_FAILURES):
                    failed = client.post('/api/auth/login', json={
                        'email': email,
                        'password': 'WrongPassword9',
                        'rememberMe': False
                    })
                    self.assertEqual(failed.status_code, 401)

                locked = client.post('/api/auth/login', json={
                    'email': email,
                    'password': 'SecurePass123',
                    'rememberMe': False
                })
                self.assertEqual(locked.status_code, 429)
                self.assertEqual(locked.headers.get('Retry-After'), '900')

        self.assertEqual(app_module.auth._safe_next_url('/\\evil.com'), '/')
        self.assertEqual(app_module.auth._safe_next_url('/%5c%5cevil.com'), '/')
        self.assertEqual(app_module.auth._safe_next_url('/safe?next=1'), '/safe?next=1')

if __name__ == '__main__':
    unittest.main()
