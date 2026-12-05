/**
 * Health Condition Definitions & Clinical Evaluation Catalog
 * Supports independent evaluation for:
 * 1. Heart Disease / Cardiovascular Risk
 * 2. Type-2 Diabetes & Metabolic Risk
 * 3. Hypertension (High Blood Pressure) Risk
 * 4. Stroke Risk
 * 5. Chronic Kidney Disease (CKD) Risk
 * 6. Liver Disease (Hepatic Function) Risk
 */

const HealthConditions = {
  heart: {
    id: 'heart',
    title: 'Heart & Cardiovascular Disease',
    badge: 'Cardiology',
    icon: '❤️',
    themeColor: '#ef4444',
    bgGradient: 'linear-gradient(135deg, #ef4444, #b91c1c)',
    summary: 'A learning demo using common cardiovascular readings and health-history inputs.',
    description: 'Explore how a demonstration model uses blood pressure, cholesterol, symptoms, and other entered values.',
    presets: {
      healthy: {
        age: 28,
        gender: 'male',
        chestPain: 'none',
        systolic: 116,
        diastolic: 76,
        cholesterol: 168,
        maxHeartRate: 155,
        exerciseAngina: 'no',
        stDepression: 0.2,
        smoking: 'never',
        familyHistory: 'no'
      },
      high_risk: {
        age: 62,
        gender: 'male',
        chestPain: 'typical',
        systolic: 158,
        diastolic: 96,
        cholesterol: 265,
        maxHeartRate: 112,
        exerciseAngina: 'yes',
        stDepression: 2.4,
        smoking: 'current',
        familyHistory: 'yes'
      }
    },
    fields: [
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 30, unit: 'yrs', hint: 'Adult age in years' },
      { id: 'gender', label: 'Biological Gender', type: 'select', default: 'male', options: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }] },
      { 
        id: 'chestPain', 
        label: 'Chest Discomfort / Angina Type', 
        type: 'select', 
        default: 'none', 
        options: [
          { value: 'none', label: 'No chest pain (Asymptomatic)' },
          { value: 'atypical', label: 'Atypical chest discomfort (sharp / brief)' },
          { value: 'non_anginal', label: 'Non-cardiac chest ache' },
          { value: 'typical', label: 'Typical angina (pressure / tightness on exertion)' }
        ] 
      },
      { id: 'systolic', label: 'Resting Systolic BP', type: 'number', min: 80, max: 220, default: 130, unit: 'mmHg', hint: 'Normal < 120' },
      { id: 'diastolic', label: 'Resting Diastolic BP', type: 'number', min: 50, max: 130, default: 84, unit: 'mmHg', hint: 'Normal < 80' },
      { id: 'cholesterol', label: 'Total Serum Cholesterol', type: 'number', min: 100, max: 400, default: 210, unit: 'mg/dL', hint: 'Desirable < 200' },
      { id: 'maxHeartRate', label: 'Maximum Heart Rate Achieved', type: 'number', min: 60, max: 220, default: 140, unit: 'bpm', hint: 'During physical exertion' },
      { 
        id: 'exerciseAngina', 
        label: 'Exercise-Induced Angina', 
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No pain during physical exertion' },
          { value: 'yes', label: 'Yes, chest tightness/pain during exertion' }
        ] 
      },
      { id: 'stDepression', label: 'ST Depression (ECG Stress Marker)', type: 'number', step: '0.1', min: 0, max: 6, default: 0.8, unit: 'mm', hint: 'Normal < 1.0 mm' },
      { 
        id: 'smoking', 
        label: 'Tobacco / Smoking Habit', 
        type: 'select', 
        default: 'never', 
        options: [
          { value: 'never', label: 'Never Smoked' },
          { value: 'former', label: 'Former Smoker' },
          { value: 'current', label: 'Current Active Smoker' }
        ] 
      },
      { 
        id: 'familyHistory', 
        label: 'Family History of Early Heart Disease', 
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No direct family history' },
          { value: 'yes', label: 'Yes (Parent or sibling had heart attack/bypass)' }
        ] 
      }
    ]
  },

  diabetes: {
    id: 'diabetes',
    title: 'Type-2 Diabetes & Metabolic Risk',
    badge: 'Endocrinology',
    icon: '🩸',
    themeColor: '#f59e0b',
    bgGradient: 'linear-gradient(135deg, #0a1322, #1d4ed8)',
    summary: 'A learning demo using blood-sugar, body-size, lifestyle, and history inputs.',
    description: 'Explore how a demonstration model uses glucose, HbA1c, BMI, and other entered values; it does not identify pre-diabetes.',
    presets: {
      healthy: {
        age: 26,
        gender: 'female',
        height: 168,
        weight: 62,
        glucose: 88,
        hba1c: 5.1,
        activity: 'active',
        symptoms: 'none',
        familyHistory: 'no'
      },
      high_risk: {
        age: 52,
        gender: 'male',
        height: 172,
        weight: 96,
        glucose: 164,
        hba1c: 7.4,
        activity: 'sedentary',
        symptoms: 'frequent',
        familyHistory: 'yes'
      }
    },
    fields: [
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 42, unit: 'yrs', hint: 'Age in years' },
      { id: 'gender', label: 'Gender', type: 'select', default: 'female', options: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }] },
      { id: 'height', label: 'Height', type: 'number', min: 100, max: 230, default: 168, unit: 'cm', hint: 'Required for BMI' },
      { id: 'weight', label: 'Weight', type: 'number', min: 30, max: 200, default: 74, step: '0.5', unit: 'kg', hint: 'Required for BMI' },
      { id: 'glucose', label: 'Fasting Blood Glucose', type: 'number', min: 50, max: 350, default: 114, unit: 'mg/dL', hint: 'Normal < 100 mg/dL' },
      { id: 'hba1c', label: 'HbA1c (Glycated Hemoglobin)', type: 'number', step: '0.1', min: 4, max: 15, default: 5.8, unit: '%', hint: 'Normal < 5.7%' },
      {

        id: 'activity', 
        label: 'Weekly Physical Activity', 
        type: 'select', 
        default: 'moderate', 
        options: [
          { value: 'sedentary', label: 'Sedentary (Desk work, no exercise)' },
          { value: 'moderate', label: 'Moderate (1-3 days exercise/week)' },
          { value: 'active', label: 'Active (4+ days regular exercise)' }
        ] 
      },
      { 
        id: 'symptoms', 
        label: 'Frequent Thirst or Excessive Urination', 
        type: 'select', 
        default: 'none', 
        options: [
          { value: 'none', label: 'None' },
          { value: 'mild', label: 'Occasional dry mouth / mild thirst' },
          { value: 'frequent', label: 'Frequent thirst, dry mouth & nighttime urination' }
        ] 
      },
      { 
        id: 'familyHistory', 
        label: 'Family History of Diabetes', 
        type: 'select', 
        default: 'yes', 
        options: [
          { value: 'no', label: 'No direct relatives' },
          { value: 'yes', label: 'Yes (Mother, father, or sibling)' }
        ] 
      }
    ]
  },

  hypertension: {
    id: 'hypertension',
    title: 'Hypertension (High Blood Pressure)',
    badge: 'Vascular Health',
    icon: '⚡',
    themeColor: '#8b5cf6',
    bgGradient: 'linear-gradient(135deg, #8b5cf6, #6d28d9)',
    summary: 'A learning demo using blood-pressure readings and related history inputs.',
    description: 'Explore how a demonstration model uses blood pressure, pulse, and selected lifestyle inputs; it does not diagnose hypertension.',
    presets: {
      healthy: {
        age: 29,
        systolic: 114,
        diastolic: 74,
        heartRate: 68,
        saltIntake: 'low',
        stress: 'low',
        sleepHours: 8,
        familyHistory: 'no'
      },
      high_risk: {
        age: 58,
        systolic: 154,
        diastolic: 98,
        heartRate: 88,
        saltIntake: 'high',
        stress: 'high',
        sleepHours: 5,
        familyHistory: 'yes'
      }
    },
    fields: [
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 46, unit: 'yrs', hint: 'Age in years' },
      { id: 'systolic', label: 'Systolic Blood Pressure', type: 'number', min: 80, max: 230, default: 136, unit: 'mmHg', hint: 'Upper reading (AHA Stage 1 > 130)' },
      { id: 'diastolic', label: 'Diastolic Blood Pressure', type: 'number', min: 50, max: 140, default: 88, unit: 'mmHg', hint: 'Lower reading (AHA Stage 1 > 80)' },
      { id: 'heartRate', label: 'Resting Pulse Rate', type: 'number', min: 45, max: 160, default: 78, unit: 'bpm', hint: 'Resting heart rate' },
      { 
        id: 'saltIntake', 
        label: 'Dietary Salt / Sodium Preference', 
        type: 'select', 
        default: 'moderate', 
        options: [
          { value: 'low', label: 'Low salt (rare processed food, no extra salt)' },
          { value: 'moderate', label: 'Average standard diet' },
          { value: 'high', label: 'High salt (frequent pickles, snacks, salted meals)' }
        ] 
      },
      { 
        id: 'stress', 
        label: 'Daily Psychological Stress Level', 
        type: 'select', 
        default: 'moderate', 
        options: [
          { value: 'low', label: 'Low / Manageable stress' },
          { value: 'moderate', label: 'Moderate workload pressure' },
          { value: 'high', label: 'Chronic high stress / anxiety' }
        ] 
      },
      { id: 'sleepHours', label: 'Average Nightly Sleep', type: 'number', min: 3, max: 12, default: 6.5, step: '0.5', unit: 'hrs', hint: 'Recommended: 7-9 hours' },
      { 
        id: 'familyHistory', 
        label: 'Family History of High Blood Pressure', 
        type: 'select', 
        default: 'yes', 
        options: [
          { value: 'no', label: 'No immediate family history' },
          { value: 'yes', label: 'Yes (Parents or siblings take BP medicine)' }
        ] 
      }
    ]
  },

  stroke: {
    id: 'stroke',
    title: 'Stroke & Cerebrovascular Risk',
    badge: 'Neurology',
    icon: '🧠',
    themeColor: '#ec4899',
    bgGradient: 'linear-gradient(135deg, #ec4899, #be185d)',
    summary: 'A learning demo exploring selected inputs associated with stroke prevention.',
    description: 'Explore how a demonstration model uses age, blood pressure, glucose, smoking, and other inputs; it is not a 10-year forecast.',
    presets: {
      healthy: {
        age: 32,
        gender: 'female',
        hypertension: 'no',
        heartDisease: 'no',
        avgGlucose: 92,
        bmi: 22.4,
        smoking: 'never',
        numbness: 'no'
      },
      high_risk: {
        age: 67,
        gender: 'male',
        hypertension: 'yes',
        heartDisease: 'yes',
        avgGlucose: 172,
        bmi: 31.8,
        smoking: 'current',
        numbness: 'yes'
      }
    },
    fields: [
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 56, unit: 'yrs', hint: 'Stroke risk increases notably after 55' },
      { id: 'gender', label: 'Biological Gender', type: 'select', default: 'male', options: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }] },
      { 
        id: 'hypertension', 
        label: 'Diagnosed with Hypertension?', 
        type: 'select', 
        default: 'yes', 
        options: [
          {  value: 'no', label: 'No / Normal BP' },
          {  value: 'yes', label: 'Yes, diagnosed high blood pressure' }
        ] 
      },
      { 
        id: 'heartDisease', 
        label: 'Pre-existing Heart Disease or Atrial Fibrillation', 
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No cardiac history' },
          { value: 'yes', label: 'Yes (Arrhythmia, coronary disease, or valve issue)' }
        ] 
      },
      { id: 'avgGlucose', label: 'Average Serum Glucose', type: 'number', min: 60, max: 320, default: 118, unit: 'mg/dL', hint: 'Normal < 100 mg/dL' },
      { id: 'bmi', label: 'Body Mass Index (BMI)', type: 'number', min: 15, max: 55, default: 27.5, step: '0.1', unit: 'kg/m²', hint: 'Normal: 18.5 - 24.9' },
      { 
        id: 'smoking', 
        label: 'Smoking Status', 
        type: 'select', 
        default: 'former', 
        options: [
          { value: 'never', label: 'Never Smoked' },
          { value: 'former', label: 'Former Smoker' },
          { value: 'current', label: 'Current Smoker' }
        ] 
      },
      { 
        id: 'numbness', 
        label: 'Sudden Numbness, Weakness, or Vision Blur (TIA Signs)', 
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No episodes' },
          { value: 'occasional', label: 'Rare tingling in fingers/face' },
          { value: 'yes', label: 'Yes, transient arm/leg weakness or slurred speech' }
        ] 
      }
    ]
  },

  kidney: {
    id: 'kidney',
    title: 'Chronic Kidney Disease (CKD)',
    badge: 'Nephrology',
    icon: '🫘',
    themeColor: '#06b6d4',
    bgGradient: 'linear-gradient(135deg, #06b6d4, #0e7490)',
    summary: 'A learning demo using selected kidney-related laboratory and history inputs.',
    description: 'Explore how a demonstration model uses creatinine, BUN, urine albumin, and other entered values; it does not measure kidney function.',
    presets: {
      healthy: {
        age: 30,
        systolic: 118,
        creatinine: 0.9,
        bun: 14,
        albumin: 'negative',
        edema: 'no',
        hasDiabetes: 'no'
      },
      high_risk: {
        age: 64,
        systolic: 152,
        creatinine: 2.6,
        bun: 38,
        albumin: 'positive_high',
        edema: 'yes_severe',
        hasDiabetes: 'yes'
      }
    },
    fields: [
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 50, unit: 'yrs', hint: 'Age in years' },
      { id: 'systolic', label: 'Systolic Blood Pressure', type: 'number', min: 80, max: 220, default: 138, unit: 'mmHg', hint: 'Kidney glomeruli sensitive to high BP' },
      { id: 'creatinine', label: 'Serum Creatinine', type: 'number', step: '0.1', min: 0.3, max: 10, default: 1.3, unit: 'mg/dL', hint: 'Normal: 0.6 - 1.2 mg/dL' },
      { id: 'bun', label: 'Blood Urea Nitrogen (BUN)', type: 'number', min: 4, max: 90, default: 22, unit: 'mg/dL', hint: 'Normal: 7 - 20 mg/dL' },
      { 
        id: 'albumin', 
        label: 'Urine Albumin / Protein Level', 
        type: 'select', 
        default: 'trace', 
        options: [
          { value: 'negative', label: 'Negative (Normal, no protein in urine)' },
          { value: 'trace', label: 'Trace / Microalbuminuria' },
          { value: 'positive_moderate', label: 'Moderate (+1 / +2)' },
          { value: 'positive_high', label: 'High Proteinuria (+3 or more)' }
        ] 
      },
      { 
        id: 'edema', 
        label: 'Swelling in Feet, Ankles, or Puffy Eyes (Edema)', 
        type: 'select', 
        default: 'mild', 
        options: [
          { value: 'no', label: 'No noticeable swelling' },
          { value: 'mild', label: 'Mild ankle puffiness by evening' },
          { value: 'yes_severe', label: 'Significant swelling in legs / morning facial puffiness' }
        ] 
      },
      { 
        id: 'hasDiabetes', 
        label: 'Diagnosed with Type 1 or Type 2 Diabetes', 
        type: 'select', 
        default: 'yes', 
        options: [
          { value: 'no', label: 'No' },
          { value: 'yes', label: 'Yes (Diabetic nephropathy risk)' }
        ] 
      }
    ]
  },

  liver: {
    id: 'liver',
    title: 'Liver Health & Hepatic Function',
    badge: 'Hepatology',
    icon: '🧪',
    themeColor: '#f59e0b',
    bgGradient: 'linear-gradient(135deg, #f59e0b, #b45309)',
    summary: 'A learning demo using selected liver-related laboratory and history inputs.',
    description: 'Explore how a demonstration model uses bilirubin, ALT, AST, and other entered values; it does not diagnose liver disease.',
    presets: {
      healthy: {
        age: 28,
        gender: 'male',
        totalBilirubin: 0.8,
        directBilirubin: 0.2,
        alt: 24,
        ast: 22,
        alcohol: 'none',
        jaundice: 'no'
      },
      high_risk: {
        age: 54,
        gender: 'male',
        totalBilirubin: 3.2,
        directBilirubin: 1.4,
        alt: 88,
        ast: 96,
        alcohol: 'heavy',
        jaundice: 'yes'
      }
    },
    fields: [
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 44, unit: 'yrs', hint: 'Age in years' },
      { id: 'gender', label: 'Biological Gender', type: 'select', default: 'male', options: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }] },
      { id: 'totalBilirubin', label: 'Total Bilirubin', type: 'number', step: '0.1', min: 0.1, max: 20, default: 1.3, unit: 'mg/dL', hint: 'Normal: 0.2 - 1.2 mg/dL' },
      { id: 'directBilirubin', label: 'Direct (Conjugated) Bilirubin', type: 'number', step: '0.1', min: 0.0, max: 10, default: 0.4, unit: 'mg/dL', hint: 'Normal: 0.0 - 0.3 mg/dL' },
      { id: 'alt', label: 'ALT / SGPT Liver Enzyme', type: 'number', min: 5, max: 350, default: 48, unit: 'U/L', hint: 'Normal: 7 - 56 U/L' },
      { id: 'ast', label: 'AST / SGOT Liver Enzyme', type: 'number', min: 5, max: 350, default: 42, unit: 'U/L', hint: 'Normal: 10 - 40 U/L' },
      { 
        id: 'alcohol', 
        label: 'Alcohol Consumption Habits', 
        type: 'select', 
        default: 'occasional', 
        options: [
          { value: 'none', label: 'None / Non-drinker' },
          { value: 'occasional', label: 'Occasional / Social (1-2 drinks/week)' },
          { value: 'regular', label: 'Regular (3-7 drinks/week)' },
          { value: 'heavy', label: 'Heavy / Daily drinker' }
        ] 
      },
      { 
        id: 'jaundice', 
        label: 'Yellowing of Eyes/Skin, Dark Urine, or Persistent Fatigue', 
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No symptoms' },
          { value: 'mild_fatigue', label: 'Unexplained sluggishness / upper right belly ache' },
          { value: 'yes', label: 'Yes, visible yellow tint in sclera/eyes or very dark tea urine' }
        ] 
      }
    ]
  }
};

window.HealthConditions = HealthConditions;
