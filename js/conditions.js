/**
 * Health topics and example answers used by the learning demo.
 */

const HealthConditions = {
  heart: {
    id: 'heart',
    title: 'Heart health',
    badge: 'Heart and blood vessels',
    icon: '❤️',
    themeColor: '#ef4444',
    bgGradient: 'linear-gradient(135deg, #ef4444, #b91c1c)',
    summary: 'Learn how the demo uses heart-related answers and readings.',
    description: 'This learning demo uses some heart-related readings and answers. It cannot tell whether you have heart disease.',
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
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 30, unit: 'years', hint: 'Your age in years' },
      { id: 'gender', label: 'Sex', type: 'select', default: 'male', hint: 'Choose the option shown in your health records, if known.', options: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }] },
      { 
        id: 'chestPain', 
        label: 'Chest pain or discomfort',
        type: 'select', 
        default: 'none', 
        options: [
          { value: 'none', label: 'No chest pain' },
          { value: 'atypical', label: 'Sharp or brief discomfort' },
          { value: 'non_anginal', label: 'Aching pain' },
          { value: 'typical', label: 'Pressure or tightness during activity' }
        ] 
      },
      { id: 'systolic', label: 'Blood pressure — top number (systolic)', type: 'number', min: 80, max: 220, default: 130, unit: 'mmHg', hint: 'For example, the 120 in a reading of 120/80' },
      { id: 'diastolic', label: 'Blood pressure — bottom number (diastolic)', type: 'number', min: 50, max: 130, default: 84, unit: 'mmHg', hint: 'For example, the 80 in a reading of 120/80' },
      { id: 'cholesterol', label: 'Total cholesterol', type: 'number', min: 100, max: 400, default: 210, unit: 'mg/dL', hint: 'Use the total cholesterol number from your blood test' },
      { id: 'maxHeartRate', label: 'Heart rate during an exercise test', type: 'number', min: 60, max: 220, default: 140, unit: 'bpm', hint: 'Only enter this if it is listed on a supervised exercise test report' },
      { 
        id: 'exerciseAngina', 
        label: 'Chest pain or tightness during activity?',
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No pain during activity' },
          { value: 'yes', label: 'Yes, chest pain or tightness during activity' }
        ] 
      },
      { id: 'stDepression', label: 'Reading from a heart exercise-test report (ECG)', type: 'number', step: '0.1', min: 0, max: 6, default: 0.8, unit: 'mm', hint: 'Only enter this if it appears on your report; if you are unsure which number to use, leave it blank' },
      { 
        id: 'smoking', 
        label: 'Do you smoke or have you smoked in the past?',
        type: 'select', 
        default: 'never', 
        options: [
          { value: 'never', label: 'No, never' },
          { value: 'former', label: 'I used to, but quit' },
          { value: 'current', label: 'Yes, currently' }
        ] 
      },
      { 
        id: 'familyHistory', 
        label: 'Close family member with early heart disease?',
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No' },
          { value: 'yes', label: 'Yes (a parent or sibling had a heart attack or bypass)' }
        ] 
      }
    ]
  },

  diabetes: {
    id: 'diabetes',
    title: 'Blood sugar (type 2 diabetes)',
    badge: 'Blood sugar',
    icon: '🩸',
    themeColor: '#f59e0b',
    bgGradient: 'linear-gradient(135deg, #0a1322, #1d4ed8)',
    summary: 'Learn how the demo uses blood-sugar readings and other answers.',
    description: 'This learning demo uses blood-sugar readings and other answers. It cannot diagnose diabetes or pre-diabetes.',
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
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 42, unit: 'years', hint: 'Your age in years' },
      { id: 'gender', label: 'Sex', type: 'select', default: 'female', hint: 'Choose the option shown in your health records, if known.', options: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }] },
      { id: 'height', label: 'Height', type: 'number', min: 100, max: 230, default: 168, unit: 'cm', hint: 'Used with your weight to work out body mass index (BMI)' },
      { id: 'weight', label: 'Weight', type: 'number', min: 30, max: 200, default: 74, step: '0.5', unit: 'kg', hint: 'Used with your height to work out body mass index (BMI)' },
      { id: 'glucose', label: 'Fasting blood sugar', type: 'number', min: 50, max: 350, default: 114, unit: 'mg/dL', hint: 'Use the result marked fasting on your blood test' },
      { id: 'hba1c', label: 'HbA1c (average blood sugar test)', type: 'number', step: '0.1', min: 4, max: 15, default: 5.8, unit: '%', hint: 'This test shows your average blood sugar over about 2–3 months' },
      {

        id: 'activity', 
        label: 'How often are you physically active?',
        type: 'select', 
        default: 'moderate', 
        options: [
          { value: 'sedentary', label: 'Rarely or never' },
          { value: 'moderate', label: 'About 1–3 days a week' },
          { value: 'active', label: '4 or more days a week' }
        ] 
      },
      { 
        id: 'symptoms', 
        label: 'Have you been unusually thirsty or urinating more often?',
        type: 'select', 
        default: 'none', 
        options: [
          { value: 'none', label: 'None' },
          { value: 'mild', label: 'Sometimes thirsty or have a dry mouth' },
          { value: 'frequent', label: 'Often thirsty or urinating more, including at night' }
        ] 
      },
      { 
        id: 'familyHistory', 
        label: 'Close family member with diabetes?',
        type: 'select', 
        default: 'yes', 
        options: [
          { value: 'no', label: 'No' },
          { value: 'yes', label: 'Yes (parent, brother, or sister)' }
        ] 
      }
    ]
  },

  hypertension: {
    id: 'hypertension',
    title: 'High blood pressure',
    badge: 'Blood pressure',
    icon: '⚡',
    themeColor: '#8b5cf6',
    bgGradient: 'linear-gradient(135deg, #8b5cf6, #6d28d9)',
    summary: 'Learn how the demo uses blood-pressure readings and other answers.',
    description: 'This learning demo uses blood-pressure readings and other answers. It cannot diagnose high blood pressure.',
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
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 46, unit: 'years', hint: 'Your age in years' },
      { id: 'systolic', label: 'Blood pressure — top number (systolic)', type: 'number', min: 80, max: 230, default: 136, unit: 'mmHg', hint: 'For example, the 120 in a reading of 120/80' },
      { id: 'diastolic', label: 'Blood pressure — bottom number (diastolic)', type: 'number', min: 50, max: 140, default: 88, unit: 'mmHg', hint: 'For example, the 80 in a reading of 120/80' },
      { id: 'heartRate', label: 'Resting pulse', type: 'number', min: 45, max: 160, default: 78, unit: 'bpm', hint: 'Your pulse while resting' },
      { 
        id: 'saltIntake', 
        label: 'How much salty or packaged food do you usually eat?',
        type: 'select', 
        default: 'moderate', 
        options: [
          { value: 'low', label: 'Little or no added salt; rarely eat packaged foods' },
          { value: 'moderate', label: 'Some salty or packaged foods' },
          { value: 'high', label: 'Often eat salty or packaged foods' }
        ] 
      },
      { 
        id: 'stress', 
        label: 'How stressed do you usually feel?',
        type: 'select', 
        default: 'moderate', 
        options: [
          { value: 'low', label: 'A little or manageable stress' },
          { value: 'moderate', label: 'Some stress on many days' },
          { value: 'high', label: 'A lot of stress most days' }
        ] 
      },
      { id: 'sleepHours', label: 'Hours of sleep on a usual night', type: 'number', min: 3, max: 12, default: 6.5, step: '0.5', unit: 'hours', hint: 'Enter the number of hours you usually sleep' },
      { 
        id: 'familyHistory', 
        label: 'Close family member with high blood pressure?',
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
    title: 'Stroke-related health factors',
    badge: 'Stroke',
    icon: '🧠',
    themeColor: '#ec4899',
    bgGradient: 'linear-gradient(135deg, #ec4899, #be185d)',
    summary: 'Learn about some health factors linked with stroke.',
    description: 'This learning demo uses a few health details. It is not a forecast and cannot tell whether you will have a stroke.',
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
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 56, unit: 'years', hint: 'Your age in years' },
      { id: 'gender', label: 'Sex', type: 'select', default: 'male', hint: 'Choose the option shown in your health records, if known.', options: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }] },
      { 
        id: 'hypertension', 
        label: 'Have you been told by a healthcare professional that you have high blood pressure?',
        type: 'select', 
        default: 'yes', 
        options: [
          {  value: 'no', label: 'No' },
          {  value: 'yes', label: 'Yes' }
        ] 
      },
      { 
        id: 'heartDisease', 
        label: 'Have you been told you have heart disease or an irregular heartbeat?',
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No' },
          { value: 'yes', label: 'Yes (heart disease, irregular heartbeat, or a heart valve problem)' }
        ] 
      },
      { id: 'avgGlucose', label: 'Blood sugar', type: 'number', min: 60, max: 320, default: 118, unit: 'mg/dL', hint: 'Use the blood sugar result from your report, if available' },
      { id: 'bmi', label: 'Body mass index (BMI)', type: 'number', min: 15, max: 55, default: 27.5, step: '0.1', unit: 'kg/m²', hint: 'This number may be listed on a health record; otherwise leave blank' },
      { 
        id: 'smoking', 
        label: 'Do you smoke or have you smoked in the past?',
        type: 'select', 
        default: 'former', 
        options: [
          { value: 'never', label: 'No, never' },
          { value: 'former', label: 'I used to, but quit' },
          { value: 'current', label: 'Yes, currently' }
        ] 
      },
      { 
        id: 'numbness', 
        label: 'Have you had sudden numbness, weakness, or trouble speaking or seeing?',
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No episodes' },
          { value: 'occasional', label: 'Occasional tingling in the face or fingers' },
          { value: 'yes', label: 'Sudden weakness, trouble speaking, or trouble seeing' }
        ] 
      }
    ]
  },

  kidney: {
    id: 'kidney',
    title: 'Kidney health',
    badge: 'Kidneys',
    icon: '🫘',
    themeColor: '#06b6d4',
    bgGradient: 'linear-gradient(135deg, #06b6d4, #0e7490)',
    summary: 'Learn how the demo uses a few kidney-test results and answers.',
    description: 'This learning demo uses a few kidney-test results and answers. It does not measure how well your kidneys work.',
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
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 50, unit: 'years', hint: 'Your age in years' },
      { id: 'systolic', label: 'Blood pressure — top number (systolic)', type: 'number', min: 80, max: 220, default: 138, unit: 'mmHg', hint: 'For example, the 120 in a reading of 120/80' },
      { id: 'creatinine', label: 'Creatinine (blood test)', type: 'number', step: '0.1', min: 0.3, max: 10, default: 1.3, unit: 'mg/dL', hint: 'Look for “creatinine” on your kidney blood test' },
      { id: 'bun', label: 'Blood urea nitrogen (BUN)', type: 'number', min: 4, max: 90, default: 22, unit: 'mg/dL', hint: 'Look for “BUN” or “blood urea nitrogen” on your report' },
      { 
        id: 'albumin', 
        label: 'Protein in urine (if listed on your report)',
        type: 'select', 
        default: 'trace', 
        options: [
          { value: 'negative', label: 'None found' },
          { value: 'trace', label: 'A small amount (trace)' },
          { value: 'positive_moderate', label: 'Moderate amount (+1 / +2)' },
          { value: 'positive_high', label: 'Large amount (+3 or more)' }
        ] 
      },
      { 
        id: 'edema', 
        label: 'Have you noticed swelling in your feet, ankles, or around your eyes?',
        type: 'select', 
        default: 'mild', 
        options: [
          { value: 'no', label: 'No noticeable swelling' },
          { value: 'mild', label: 'A little ankle swelling, especially by evening' },
          { value: 'yes_severe', label: 'A lot of swelling in the legs or around the eyes' }
        ] 
      },
      { 
        id: 'hasDiabetes', 
        label: 'Have you been told by a healthcare professional that you have diabetes?',
        type: 'select', 
        default: 'yes', 
        options: [
          { value: 'no', label: 'No' },
          { value: 'yes', label: 'Yes' }
        ] 
      }
    ]
  },

  liver: {
    id: 'liver',
    title: 'Liver health',
    badge: 'Liver',
    icon: '🧪',
    themeColor: '#f59e0b',
    bgGradient: 'linear-gradient(135deg, #f59e0b, #b45309)',
    summary: 'Learn how the demo uses a few liver-test results and answers.',
    description: 'This learning demo uses a few liver-test results and answers. It cannot diagnose liver disease.',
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
      { id: 'age', label: 'Age', type: 'number', min: 18, max: 100, default: 44, unit: 'years', hint: 'Your age in years' },
      { id: 'gender', label: 'Sex', type: 'select', default: 'male', hint: 'Choose the option shown in your health records, if known.', options: [{ value: 'male', label: 'Male' }, { value: 'female', label: 'Female' }] },
      { id: 'totalBilirubin', label: 'Total bilirubin (blood test)', type: 'number', step: '0.1', min: 0.1, max: 20, default: 1.3, unit: 'mg/dL', hint: 'Look for “total bilirubin” on your liver blood test' },
      { id: 'directBilirubin', label: 'Direct bilirubin (blood test)', type: 'number', step: '0.1', min: 0.0, max: 10, default: 0.4, unit: 'mg/dL', hint: 'Look for “direct bilirubin” on your liver blood test' },
      { id: 'alt', label: 'ALT (liver enzyme blood test)', type: 'number', min: 5, max: 350, default: 48, unit: 'U/L', hint: 'Look for “ALT” on your liver blood test' },
      { id: 'ast', label: 'AST (liver enzyme blood test)', type: 'number', min: 5, max: 350, default: 42, unit: 'U/L', hint: 'Look for “AST” on your liver blood test' },
      { 
        id: 'alcohol', 
        label: 'How often do you drink alcohol?',
        type: 'select', 
        default: 'occasional', 
        options: [
          { value: 'none', label: 'Never' },
          { value: 'occasional', label: 'Sometimes (about 1–2 drinks a week)' },
          { value: 'regular', label: 'Often (about 3–7 drinks a week)' },
          { value: 'heavy', label: 'Daily or heavy drinking' }
        ] 
      },
      { 
        id: 'jaundice', 
        label: 'Have you noticed yellow skin or eyes, dark urine, or ongoing tiredness?',
        type: 'select', 
        default: 'no', 
        options: [
          { value: 'no', label: 'No symptoms' },
          { value: 'mild_fatigue', label: 'Unusual tiredness or pain in the upper-right belly' },
          { value: 'yes', label: 'Yellow skin or eyes, or very dark urine' }
        ] 
      }
    ]
  }
};

window.HealthConditions = HealthConditions;
