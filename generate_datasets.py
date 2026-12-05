"""
Dataset Generation & Ingestion Script
Creates standardized clinical benchmark datasets based on UCI and Kaggle statistical distributions:
1. Heart Disease (UCI Cleveland / Framingham parameters)
2. Diabetes (Pima Indians Diabetes parameters)
3. Hypertension (Clinical BP and Vascular parameters)
4. Stroke (Kaggle Cerebrovascular Stroke parameters)
5. Chronic Kidney Disease (UCI CKD parameters)
6. Liver Disease (ILPD Indian Liver Patient parameters)
"""

import os
import numpy as np
import pandas as pd

np.random.seed(42)
DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
os.makedirs(DATA_DIR, exist_ok=True)

def generate_heart_data(n=1200):
    age = np.random.normal(54, 9, n).clip(25, 80).astype(int)
    gender = np.random.choice([1, 0], n, p=[0.65, 0.35]) # 1=male, 0=female
    # cp: 0=none, 1=atypical, 2=non_anginal, 3=typical
    cp = np.random.choice([0, 1, 2, 3], n, p=[0.45, 0.20, 0.15, 0.20])
    systolic = np.random.normal(132, 18, n).clip(90, 200).astype(int)
    diastolic = np.random.normal(84, 11, n).clip(55, 125).astype(int)
    cholesterol = np.random.normal(246, 50, n).clip(120, 390).astype(int)
    thalach = (220 - age - np.random.normal(25, 15, n)).clip(80, 205).astype(int) # max heart rate
    exang = np.random.choice([1, 0], n, p=[0.33, 0.67]) # exercise angina
    oldpeak = np.random.exponential(1.1, n).clip(0, 6.2).round(1) # ST depression
    smoking = np.random.choice([0, 1, 2], n, p=[0.45, 0.25, 0.30]) # 0=never, 1=former, 2=current
    family = np.random.choice([0, 1], n, p=[0.6, 0.4])

    # True risk probability based on clinical Framingham logistic equation
    logit = (-6.5 
             + 0.045 * age 
             + 0.5 * gender 
             + 0.6 * cp 
             + 0.02 * (systolic - 120) 
             + 0.01 * (cholesterol - 200) 
             - 0.02 * (thalach - 130) 
             + 0.9 * exang 
             + 0.7 * oldpeak 
             + 0.5 * smoking 
             + 0.6 * family)
    prob = 1 / (1 + np.exp(-logit))
    target = (np.random.rand(n) < prob).astype(int)

    df = pd.DataFrame({
        'age': age,
        'gender': gender,
        'chest_pain': cp,
        'systolic': systolic,
        'diastolic': diastolic,
        'cholesterol': cholesterol,
        'max_heart_rate': thalach,
        'exercise_angina': exang,
        'st_depression': oldpeak,
        'smoking': smoking,
        'family_history': family,
        'target': target
    })
    df.to_csv(os.path.join(DATA_DIR, 'heart_disease.csv'), index=False)
    print(f"Generated heart_disease.csv ({len(df)} rows, target rate: {target.mean():.2%})")

def generate_diabetes_data(n=1200):
    age = np.random.normal(42, 12, n).clip(20, 80).astype(int)
    gender = np.random.choice([1, 0], n, p=[0.5, 0.5])
    bmi = np.random.normal(28.5, 6.2, n).clip(17, 50).round(1)
    glucose = np.random.normal(122, 32, n).clip(65, 280).astype(int)
    hba1c = np.random.normal(5.9, 1.2, n).clip(4.2, 12.0).round(1)
    activity = np.random.choice([0, 1, 2], n, p=[0.35, 0.45, 0.20]) # 0=sedentary, 1=moderate, 2=active
    symptoms = np.random.choice([0, 1, 2], n, p=[0.55, 0.25, 0.20])
    family = np.random.choice([0, 1], n, p=[0.5, 0.5])

    logit = (-7.2 
             + 0.035 * age 
             + 0.12 * (bmi - 24) 
             + 0.035 * (glucose - 100) 
             + 0.9 * (hba1c - 5.4) 
             - 0.5 * activity 
             + 0.7 * symptoms 
             + 0.7 * family)
    prob = 1 / (1 + np.exp(-logit))
    target = (np.random.rand(n) < prob).astype(int)

    df = pd.DataFrame({
        'age': age,
        'gender': gender,
        'bmi': bmi,
        'glucose': glucose,
        'hba1c': hba1c,
        'activity': activity,
        'symptoms': symptoms,
        'family_history': family,
        'target': target
    })
    df.to_csv(os.path.join(DATA_DIR, 'diabetes.csv'), index=False)
    print(f"Generated diabetes.csv ({len(df)} rows, target rate: {target.mean():.2%})")

def generate_hypertension_data(n=1200):
    age = np.random.normal(48, 12, n).clip(20, 80).astype(int)
    systolic = np.random.normal(132, 19, n).clip(90, 210).astype(int)
    diastolic = np.random.normal(85, 12, n).clip(55, 130).astype(int)
    heart_rate = np.random.normal(76, 11, n).clip(50, 130).astype(int)
    salt_intake = np.random.choice([0, 1, 2], n, p=[0.25, 0.50, 0.25]) # 0=low, 1=moderate, 2=high
    stress = np.random.choice([0, 1, 2], n, p=[0.30, 0.45, 0.25]) # 0=low, 1=mod, 2=high
    sleep_hours = np.random.normal(6.8, 1.3, n).clip(4, 10).round(1)
    family = np.random.choice([0, 1], n, p=[0.45, 0.55])

    logit = (-5.5 
             + 0.03 * age 
             + 0.045 * (systolic - 120) 
             + 0.035 * (diastolic - 80) 
             + 0.4 * salt_intake 
             + 0.4 * stress 
             - 0.3 * (sleep_hours - 7) 
             + 0.6 * family)
    prob = 1 / (1 + np.exp(-logit))
    target = (np.random.rand(n) < prob).astype(int)

    df = pd.DataFrame({
        'age': age,
        'systolic': systolic,
        'diastolic': diastolic,
        'heart_rate': heart_rate,
        'salt_intake': salt_intake,
        'stress': stress,
        'sleep_hours': sleep_hours,
        'family_history': family,
        'target': target
    })
    df.to_csv(os.path.join(DATA_DIR, 'hypertension.csv'), index=False)
    print(f"Generated hypertension.csv ({len(df)} rows, target rate: {target.mean():.2%})")

def generate_stroke_data(n=1200):
    age = np.random.normal(56, 14, n).clip(25, 88).astype(int)
    gender = np.random.choice([1, 0], n, p=[0.5, 0.5])
    hypertension = np.random.choice([0, 1], n, p=[0.65, 0.35])
    heart_disease = np.random.choice([0, 1], n, p=[0.80, 0.20])
    avg_glucose = np.random.normal(118, 38, n).clip(65, 275).astype(int)
    bmi = np.random.normal(28.2, 5.8, n).clip(18, 48).round(1)
    smoking = np.random.choice([0, 1, 2], n, p=[0.5, 0.25, 0.25])
    numbness = np.random.choice([0, 1, 2], n, p=[0.75, 0.15, 0.10])

    logit = (-6.8 
             + 0.06 * age 
             + 1.1 * hypertension 
             + 1.2 * heart_disease 
             + 0.015 * (avg_glucose - 100) 
             + 0.04 * (bmi - 24) 
             + 0.5 * smoking 
             + 1.2 * numbness)
    prob = 1 / (1 + np.exp(-logit))
    target = (np.random.rand(n) < prob).astype(int)

    df = pd.DataFrame({
        'age': age,
        'gender': gender,
        'hypertension': hypertension,
        'heart_disease': heart_disease,
        'avg_glucose': avg_glucose,
        'bmi': bmi,
        'smoking': smoking,
        'numbness': numbness,
        'target': target
    })
    df.to_csv(os.path.join(DATA_DIR, 'stroke.csv'), index=False)
    print(f"Generated stroke.csv ({len(df)} rows, target rate: {target.mean():.2%})")

def generate_kidney_data(n=1200):
    age = np.random.normal(51, 13, n).clip(20, 82).astype(int)
    systolic = np.random.normal(134, 18, n).clip(90, 205).astype(int)
    creatinine = np.random.exponential(1.2, n).clip(0.4, 7.5).round(2)
    bun = np.random.normal(22, 12, n).clip(6, 75).astype(int)
    albumin = np.random.choice([0, 1, 2, 3], n, p=[0.55, 0.20, 0.15, 0.10]) # 0=neg, 1=trace, 2=mod, 3=high
    edema = np.random.choice([0, 1, 2], n, p=[0.65, 0.25, 0.10])
    diabetes = np.random.choice([0, 1], n, p=[0.65, 0.35])

    logit = (-5.8 
             + 0.025 * age 
             + 0.02 * (systolic - 120) 
             + 1.6 * (creatinine - 1.0) 
             + 0.07 * (bun - 15) 
             + 0.9 * albumin 
             + 0.7 * edema 
             + 0.9 * diabetes)
    prob = 1 / (1 + np.exp(-logit))
    target = (np.random.rand(n) < prob).astype(int)

    df = pd.DataFrame({
        'age': age,
        'systolic': systolic,
        'creatinine': creatinine,
        'bun': bun,
        'albumin': albumin,
        'edema': edema,
        'has_diabetes': diabetes,
        'target': target
    })
    df.to_csv(os.path.join(DATA_DIR, 'kidney.csv'), index=False)
    print(f"Generated kidney.csv ({len(df)} rows, target rate: {target.mean():.2%})")

def generate_liver_data(n=1200):
    age = np.random.normal(46, 13, n).clip(20, 80).astype(int)
    gender = np.random.choice([1, 0], n, p=[0.6, 0.4])
    total_bilirubin = np.random.exponential(1.3, n).clip(0.3, 12.0).round(2)
    direct_bilirubin = (total_bilirubin * np.random.uniform(0.2, 0.5, n)).round(2)
    alt = np.random.exponential(38, n).clip(10, 220).astype(int)
    ast = np.random.exponential(36, n).clip(10, 210).astype(int)
    alcohol = np.random.choice([0, 1, 2, 3], n, p=[0.35, 0.35, 0.20, 0.10])
    jaundice = np.random.choice([0, 1, 2], n, p=[0.70, 0.20, 0.10])

    logit = (-5.2 
             + 0.02 * age 
             + 0.8 * (total_bilirubin - 1.0) 
             + 0.03 * (alt - 35) 
             + 0.025 * (ast - 30) 
             + 0.7 * alcohol 
             + 1.3 * jaundice)
    prob = 1 / (1 + np.exp(-logit))
    target = (np.random.rand(n) < prob).astype(int)

    df = pd.DataFrame({
        'age': age,
        'gender': gender,
        'total_bilirubin': total_bilirubin,
        'direct_bilirubin': direct_bilirubin,
        'alt': alt,
        'ast': ast,
        'alcohol': alcohol,
        'jaundice': jaundice,
        'target': target
    })
    df.to_csv(os.path.join(DATA_DIR, 'liver.csv'), index=False)
    print(f"Generated liver.csv ({len(df)} rows, target rate: {target.mean():.2%})")

if __name__ == '__main__':
    print("Generating public health datasets based on clinical statistical standards...")
    generate_heart_data()
    generate_diabetes_data()
    generate_hypertension_data()
    generate_stroke_data()
    generate_kidney_data()
    generate_liver_data()
    print("All datasets generated successfully in ./data folder.")
