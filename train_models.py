"""
Model Training & Evaluation Pipeline (PBL Machine Learning Engine)
Implements:
1. Data Ingestion & Cleaning (Pandas, NumPy)
2. Train / Test Split (80/20) with Stratification
3. Preprocessing (StandardScaler)
4. Multi-Model Training (Logistic Regression, Decision Tree, Random Forest)
5. Model Comparison & Metrics Evaluation (Accuracy, Precision, Recall, F1, Confusion Matrix)
6. Visualization Generation (Matplotlib)
7. Model Persistence (joblib)
"""

import os
import sys
import json
from inspect import signature
import joblib

# Ensure UTF-8 output on Windows consoles
if hasattr(sys.stdout, 'reconfigure'):
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')

import numpy as np
import pandas as pd
import matplotlib
matplotlib.use('Agg') # Headless rendering for backend
import matplotlib.pyplot as plt

from sklearn.calibration import CalibratedClassifierCV
from sklearn.base import clone
from sklearn.model_selection import StratifiedKFold, cross_val_predict, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import (
    accuracy_score, precision_score, recall_score, f1_score,
    confusion_matrix, ConfusionMatrixDisplay, brier_score_loss,
    precision_recall_curve, roc_auc_score, roc_curve, auc
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, 'data')
MODELS_DIR = os.path.join(BASE_DIR, 'saved_models')
VIZ_DIR = os.path.join(BASE_DIR, 'visualizations')

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(VIZ_DIR, exist_ok=True)

CONDITIONS = [
    {
        'id': 'heart',
        'name': 'Heart Disease',
        'file': 'heart_disease.csv',
        'features': ['age', 'gender', 'chest_pain', 'systolic', 'diastolic', 'cholesterol', 'max_heart_rate', 'exercise_angina', 'st_depression', 'smoking', 'family_history']
    },
    {
        'id': 'diabetes',
        'name': 'Type-2 Diabetes',
        'file': 'diabetes.csv',
        'features': ['age', 'gender', 'bmi', 'glucose', 'hba1c', 'activity', 'symptoms', 'family_history']
    },
    {
        'id': 'hypertension',
        'name': 'Hypertension',
        'file': 'hypertension.csv',
        'features': ['age', 'systolic', 'diastolic', 'heart_rate', 'salt_intake', 'stress', 'sleep_hours', 'family_history']
    },
    {
        'id': 'stroke',
        'name': 'Stroke Risk',
        'file': 'stroke.csv',
        'features': ['age', 'gender', 'hypertension', 'heart_disease', 'avg_glucose', 'bmi', 'smoking', 'numbness']
    },
    {
        'id': 'kidney',
        'name': 'Chronic Kidney Disease',
        'file': 'kidney.csv',
        'features': ['age', 'systolic', 'creatinine', 'bun', 'albumin', 'edema', 'has_diabetes']
    },
    {
        'id': 'liver',
        'name': 'Liver Disease',
        'file': 'liver.csv',
        'features': ['age', 'gender', 'total_bilirubin', 'direct_bilirubin', 'alt', 'ast', 'alcohol', 'jaundice']
    }
]


def make_calibrated_classifier(classifier, cv):
    """Build a sigmoid-calibrated classifier across supported scikit-learn versions."""
    estimator_arg = (
        'estimator'
        if 'estimator' in signature(CalibratedClassifierCV).parameters
        else 'base_estimator'
    )
    return CalibratedClassifierCV(
        method='sigmoid',
        cv=cv,
        **{estimator_arg: classifier}
    )


def select_f1_threshold(y_true, positive_probabilities):
    precision, recall, thresholds = precision_recall_curve(y_true, positive_probabilities)
    if not len(thresholds):
        raise ValueError('A decision threshold cannot be selected without validation scores.')

    f1_scores = 2 * precision[:-1] * recall[:-1] / np.maximum(
        precision[:-1] + recall[:-1],
        np.finfo(float).eps
    )
    best_f1 = float(np.max(f1_scores))
    best_indices = np.flatnonzero(np.isclose(f1_scores, best_f1))
    best_index = max(
        best_indices,
        key=lambda index: (recall[index], -thresholds[index])
    )
    return float(thresholds[best_index]), best_f1, float(recall[best_index])


def train_and_evaluate_condition(config):
    cond_id = config['id']
    cond_name = config['name']
    csv_path = os.path.join(DATA_DIR, config['file'])

    print(f"\n=======================================================")
    print(f"[+] Training ML Models for: {cond_name.upper()} ({cond_id})")
    print(f"=======================================================")

    df = pd.read_csv(csv_path)
    print(f"Dataset Shape: {df.shape} | Missing Values: {df.isnull().sum().sum()}")

    # 1. Feature / Target Split
    X = df[config['features']]
    y = df['target']

    # 2. Train / Test Split (80% train, 20% test, stratified)
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.20, random_state=42, stratify=y
    )

    # 3. Compare candidates using only the training portion of the outer split.
    # Scaling is inside each CV fold to avoid validation-fold leakage.
    class_counts = y_train.value_counts()
    cv_splits = min(5, int(class_counts.min()))
    if cv_splits < 2:
        raise ValueError(f'{cond_name} needs at least two training examples per class for stratified model selection')

    selection_cv = StratifiedKFold(n_splits=cv_splits, shuffle=True, random_state=42)

    # 4. Define Scikit-Learn Classifiers
    models = {
        'Logistic Regression': LogisticRegression(max_iter=1000, class_weight='balanced', random_state=42),
        'Decision Tree': DecisionTreeClassifier(max_depth=6, min_samples_split=10, class_weight='balanced', random_state=42),
        'Random Forest (Ensemble)': RandomForestClassifier(n_estimators=100, max_depth=8, class_weight='balanced', random_state=42)
    }

    selection_results = {}
    for name, classifier in models.items():
        calibrated_classifier = make_calibrated_classifier(classifier, selection_cv)
        oof_probabilities = cross_val_predict(
            make_pipeline(StandardScaler(), calibrated_classifier),
            X_train,
            y_train,
            cv=selection_cv,
            method='predict_proba'
        )
        positive_class_index = int(np.flatnonzero(np.asarray(np.unique(y_train)) == 1)[0])
        oof_positive_probabilities = oof_probabilities[:, positive_class_index]
        decision_threshold, cv_f1, cv_recall = select_f1_threshold(
            y_train,
            oof_positive_probabilities
        )
        selection_results[name] = {
            'f1': cv_f1,
            'recall': cv_recall,
            'decision_threshold': decision_threshold,
            'brier_score': float(brier_score_loss(y_train, oof_positive_probabilities)),
            'roc_auc': float(roc_auc_score(y_train, oof_positive_probabilities))
        }

    # Tune the decision cutoff on training-only out-of-fold probabilities.
    best_model_name = max(
        models,
        key=lambda name: (selection_results[name]['f1'], selection_results[name]['recall'])
    )
    selected_cv = selection_results[best_model_name]
    print(
        f"Selected {best_model_name} by {cv_splits}-fold training CV "
        f"(out-of-fold F1: {selected_cv['f1'] * 100:.2f}%, "
        f"recall: {selected_cv['recall'] * 100:.2f}%, "
        f"decision cutoff: {selected_cv['decision_threshold']:.3f})."
    )

    # 5. Fit preprocessing on the full outer training partition only.
    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    results = {}
    best_model_obj = None
    best_calibrator = None

    print(f"\n{'Algorithm':<28} | {'Accuracy':<10} | {'Precision':<10} | {'Recall':<10} | {'F1-Score':<10}")
    print("-" * 75)

    for name, candidate in models.items():
        clf = clone(candidate)
        clf.fit(X_train_scaled, y_train)
        calibrated_model = make_calibrated_classifier(
            clone(candidate),
            StratifiedKFold(n_splits=cv_splits, shuffle=True, random_state=42)
        )
        calibrated_model.fit(X_train_scaled, y_train)

        decision_threshold = selection_results[name]['decision_threshold']
        positive_class_index = int(np.flatnonzero(calibrated_model.classes_ == 1)[0])
        positive_probabilities = calibrated_model.predict_proba(X_test_scaled)[:, positive_class_index]
        y_pred = (positive_probabilities >= decision_threshold).astype(int)
        acc = accuracy_score(y_test, y_pred)
        prec = precision_score(y_test, y_pred, zero_division=0)
        rec = recall_score(y_test, y_pred, zero_division=0)
        f1 = f1_score(y_test, y_pred, zero_division=0)

        results[name] = {
            'accuracy': round(acc * 100, 2),
            'precision': round(prec * 100, 2),
            'recall': round(rec * 100, 2),
            'f1_score': round(f1 * 100, 2),
            'decision_threshold': round(decision_threshold, 4),
            'brier_score': round(float(brier_score_loss(y_test, positive_probabilities)), 4),
            'roc_auc': round(float(roc_auc_score(y_test, positive_probabilities)) * 100, 2),
            'selection_cv_f1': round(selection_results[name]['f1'] * 100, 2),
            'selection_cv_recall': round(selection_results[name]['recall'] * 100, 2),
            'selection_cv_brier_score': round(selection_results[name]['brier_score'], 4),
            'selection_cv_roc_auc': round(selection_results[name]['roc_auc'] * 100, 2),
            'confusion_matrix': confusion_matrix(y_test, y_pred).tolist()
        }

        print(f"{name:<28} | {acc*100:>8.2f}% | {prec*100:>8.2f}% | {rec*100:>8.2f}% | {f1*100:>8.2f}%")

        if name == best_model_name:
            best_model_obj = clf
            best_calibrator = calibrated_model

    # 6. Extract normalized global feature weights for the selected model.
    feature_importances = []
    if hasattr(best_model_obj, 'feature_importances_'):
        raw_importances = np.asarray(best_model_obj.feature_importances_, dtype=float)
    elif hasattr(best_model_obj, 'coef_'):
        raw_importances = np.abs(np.asarray(best_model_obj.coef_, dtype=float)).reshape(-1)
    else:
        raw_importances = np.zeros(len(config['features']), dtype=float)

    total_importance = float(raw_importances.sum())
    if total_importance > 0:
        for feat, importance in zip(config['features'], raw_importances):
            feature_importances.append({
                'feature': feat,
                'importance': round(float(importance / total_importance) * 100, 2)
            })
        feature_importances = sorted(feature_importances, key=lambda item: item['importance'], reverse=True)

    # 7. Save Matplotlib Visualizations for College Defense
    # A. Model Comparison Bar Chart
    plt.figure(figsize=(9, 4.5))
    model_names = list(results.keys())
    accuracies = [results[m]['accuracy'] for m in model_names]
    f1s = [results[m]['f1_score'] for m in model_names]

    x = np.arange(len(model_names))
    width = 0.35

    plt.bar(x - width/2, accuracies, width, label='Accuracy (%)', color='#1060eb')
    plt.bar(x + width/2, f1s, width, label='F1-Score (%)', color='#00b4d8')

    plt.title(f"{cond_name} - ML Algorithm Performance Comparison", fontsize=13, fontweight='bold', pad=12)
    plt.ylabel('Score (%)', fontsize=11)
    plt.xticks(x, model_names, fontsize=10)
    plt.ylim(50, 105)
    plt.legend(loc='lower right')
    plt.grid(axis='y', linestyle='--', alpha=0.5)
    plt.tight_layout()
    comp_plot_path = os.path.join(VIZ_DIR, f"{cond_id}_comparison.png")
    plt.savefig(comp_plot_path, dpi=150)
    plt.close()

    # B. Confusion Matrix for Champion Model
    plt.figure(figsize=(5, 4))
    cm = np.array(results[best_model_name]['confusion_matrix'])
    disp = ConfusionMatrixDisplay(confusion_matrix=cm, display_labels=['Negative', 'Positive'])
    disp.plot(cmap='Blues', values_format='d', ax=plt.gca(), colorbar=False)
    plt.title(f"{cond_name} - Confusion Matrix\n({best_model_name})", fontsize=11, fontweight='bold')
    plt.tight_layout()
    cm_plot_path = os.path.join(VIZ_DIR, f"{cond_id}_confusion_matrix.png")
    plt.savefig(cm_plot_path, dpi=150)
    plt.close()

    # 8. Save Model Artifacts (including training imputation defaults for serverless runtime)
    categorical_features = {
        'gender', 'chestpain', 'exerciseangina', 'smoking', 'familyhistory',
        'activity', 'symptoms', 'saltintake', 'stress', 'hypertension',
        'heartdisease', 'numbness', 'albumin', 'edema', 'hasdiabetes',
        'alcohol', 'jaundice'
    }
    imputation_values = {}
    for idx, feat in enumerate(config['features']):
        normalized_feat = feat.replace('_', '').lower()
        if normalized_feat in categorical_features:
            imputation_values[normalized_feat] = float(X_train[feat].mode(dropna=True).iloc[0])
        else:
            imputation_values[normalized_feat] = float(scaler.mean_[idx])

    package = {
        'model': best_model_obj,
        'calibrator': best_calibrator,
        'scaler': scaler,
        'features': config['features'],
        'condition_id': cond_id,
        'condition_name': cond_name,
        'model_name': best_model_name,
        'selection_metric': f'{cv_splits}-fold stratified out-of-fold training F1 (recall tie-breaker)',
        'selection_cv_f1': round(selected_cv['f1'] * 100, 2),
        'selection_cv_recall': round(selected_cv['recall'] * 100, 2),
        'decision_threshold': selected_cv['decision_threshold'],
        'probability_calibration': {
            'method': 'sigmoid',
            'cv_folds': cv_splits,
            'fit_scope': 'training partition only'
        },
        'metrics': results,
        'feature_importances': feature_importances,
        'imputation_values': imputation_values
    }
    model_save_path = os.path.join(MODELS_DIR, f"{cond_id}_model.joblib")
    joblib.dump(package, model_save_path)
    print(f"Saved production package -> {model_save_path}")

    return {
        'condition_id': cond_id,
        'condition_name': cond_name,
        'features': config['features'],
        'metrics': results,
        'champion_model': best_model_name,
        'selection_metric': f'{cv_splits}-fold stratified training CV mean F1 (mean recall tie-breaker)',
        'selection_cv_f1': round(selected_cv['f1'] * 100, 2),
        'selection_cv_recall': round(selected_cv['recall'] * 100, 2),
        'decision_threshold': selected_cv['decision_threshold'],
        'probability_calibration': package['probability_calibration'],
        'feature_importances': feature_importances
    }

def main():
    print("=" * 75)
    print(">> STARTING SCIKIT-LEARN BATCH MODEL TRAINING FOR ALL CONDITIONS")
    print("=" * 75)

    all_summaries = {}
    for cfg in CONDITIONS:
        summary = train_and_evaluate_condition(cfg)
        all_summaries[cfg['id']] = summary

    # Save metrics JSON summary
    summary_path = os.path.join(MODELS_DIR, 'metrics_summary.json')
    with open(summary_path, 'w') as f:
        json.dump(all_summaries, f, indent=2)
    print(f"\nAll models trained and verified! Summary written to: {summary_path}")

if __name__ == '__main__':
    main()
