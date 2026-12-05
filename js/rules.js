/**
 * Enhanced Multi-Condition Clinical Knowledge & Recommendation Engine
 * Provides condition-specific risk evaluation and rule-based guidance for:
 * Heart, Diabetes, Hypertension, Stroke, Kidney, and Liver.
 */


const HealthRules = {
  /**
   * Main evaluator for any selected health condition
   */
  evaluateCondition(conditionId, formData) {
    switch (conditionId) {
      case 'heart':
        return this._evaluateHeart(formData);
      case 'diabetes':
        return this._evaluateDiabetes(formData);
      case 'hypertension':
        return this._evaluateHypertension(formData);
      case 'stroke':
        return this._evaluateStroke(formData);
      case 'kidney':
        return this._evaluateKidney(formData);
      case 'liver':
        return this._evaluateLiver(formData);
      default:
        return this._evaluateHeart(formData);
    }
  },

  // 1. HEART / CARDIOVASCULAR EVALUATION
  _evaluateHeart(d) {
    let score = 5;
    const factors = [];

    // Systolic & Diastolic BP
    let bpImpact = 0;
    if (d.systolic >= 140 || d.diastolic >= 90) bpImpact = 24;
    else if (d.systolic >= 130 || d.diastolic >= 80) bpImpact = 14;
    else if (d.systolic >= 120) bpImpact = 6;
    score += bpImpact;
    factors.push({ name: 'Blood Pressure', contribution: bpImpact, value: `${d.systolic}/${d.diastolic} mmHg`, pointRule: '24 points if systolic is 140 or higher or diastolic is 90 or higher; otherwise 14 if systolic is 130 or higher or diastolic is 80 or higher; otherwise 6 if systolic is 120 or higher; otherwise 0.' });

    // Cholesterol
    let cholImpact = 0;
    if (d.cholesterol >= 240) cholImpact = 22;
    else if (d.cholesterol >= 200) cholImpact = 12;
    else cholImpact = 2;
    score += cholImpact;
    factors.push({ name: 'Serum Cholesterol', contribution: cholImpact, value: `${d.cholesterol} mg/dL`, pointRule: '22 points at 240 mg/dL or higher; 12 points from 200 to 239 mg/dL; 2 points below 200 mg/dL.' });

    // Chest Pain & Angina
    let painImpact = 0;
    if (d.chestPain === 'typical') painImpact = 25;
    else if (d.chestPain === 'atypical') painImpact = 14;
    else if (d.chestPain === 'non_anginal') painImpact = 8;
    score += painImpact;
    factors.push({ name: 'Chest Pain Pattern', contribution: painImpact, value: d.chestPain.replace('_', ' '), pointRule: 'Typical pattern: 25 points; atypical: 14; non-anginal: 8; none: 0. These are app-assigned demo points, not a clinical scoring standard.' });

    // ST Depression / ECG
    let stImpact = Math.min(Math.round((d.stDepression || 0) * 8), 20);
    score += stImpact;
    factors.push({ name: 'ECG ST Depression', contribution: stImpact, value: `${d.stDepression} mm`, pointRule: 'The app rounds ST depression in mm multiplied by 8, with a maximum of 20 points. This is not an ECG interpretation standard.' });

    // Exercise Angina & Smoking & Family
    let lifeImpact = 0;
    if (d.exerciseAngina === 'yes') lifeImpact += 12;
    if (d.smoking === 'current') lifeImpact += 10;
    if (d.familyHistory === 'yes') lifeImpact += 8;
    score += lifeImpact;
    factors.push({ name: 'Cardiac History & Smoking', contribution: lifeImpact, value: d.smoking, pointRule: 'The app adds 12 points for exercise-related angina, 10 for current smoking, and 8 for a positive family history.' });

    // Age Factor
    let ageImpact = d.age >= 60 ? 12 : d.age >= 45 ? 7 : 3;
    score += ageImpact;
    factors.push({ name: 'Age Factor', contribution: ageImpact, value: `${d.age} yrs`, pointRule: '12 points at age 60 or older; 7 points from 45 to 59; 3 points below 45.' });

    const finalScore = Math.min(Math.max(score, 6), 98);
    const { riskLevel, badgeClass } = this._classifyScore(finalScore);

    const recs = this._getTailoredRecs("heart", riskLevel, d);

    return {
      conditionId: 'heart',
      title: 'Cardiovascular Risk Report',
      riskScore: finalScore,
      riskLevel: riskLevel,
      badgeClass: badgeClass,
      factors: factors.sort((a,b) => b.contribution - a.contribution),
      recs: recs,
      radarLabels: ['Blood Pressure', 'Cholesterol', 'Chest Symptoms', 'ECG Stress', 'Age Factor', 'Smoking Habit'],
      radarValues: [
        Math.min(Math.round((d.systolic / 120) * 100), 160),
        Math.min(Math.round((d.cholesterol / 200) * 100), 160),
        d.chestPain === 'typical' ? 150 : d.chestPain === 'atypical' ? 110 : 80,
        Math.min(Math.round((d.stDepression / 1.0) * 100), 160),
        Math.min(Math.round((d.age / 50) * 100), 140),
        d.smoking === 'current' ? 150 : 80
      ]
    };
  },

  // 2. DIABETES EVALUATION
  _evaluateDiabetes(d) {
    let score = 5;
    const factors = [];

    // Glucose
    let glucImpact = 0;
    if (d.glucose >= 126) glucImpact = 34;
    else if (d.glucose >= 100) glucImpact = 18;
    else glucImpact = 3;
    score += glucImpact;
    factors.push({ name: 'Fasting Blood Sugar', contribution: glucImpact, value: `${d.glucose} mg/dL`, pointRule: '34 points at 126 mg/dL or higher; 18 points from 100 to 125 mg/dL; 3 points below 100 mg/dL.' });

    // HbA1c
    let a1cImpact = 0;
    if (d.hba1c >= 6.5) a1cImpact = 32;
    else if (d.hba1c >= 5.7) a1cImpact = 16;
    else a1cImpact = 2;
    score += a1cImpact;
    factors.push({ name: 'HbA1c Glycation', contribution: a1cImpact, value: `${d.hba1c}%`, pointRule: '32 points at 6.5% or higher; 16 points from 5.7% to below 6.5%; 2 points below 5.7%.' });

    // BMI
    const heightM = (d.height || 170) / 100;
    const bmi = parseFloat(((d.weight || 70) / (heightM * heightM)).toFixed(1));
    let bmiImpact = bmi >= 30 ? 16 : bmi >= 25 ? 9 : 2;
    score += bmiImpact;
    factors.push({ name: 'Body Mass Index (BMI)', contribution: bmiImpact, value: `${bmi} kg/m²`, pointRule: '16 points at BMI 30 or higher; 9 points from 25 to below 30; 2 points below 25.' });

    // Symptoms (Thirst, Frequent urination)
    let sympImpact = d.symptoms === 'frequent' ? 18 : d.symptoms === 'mild' ? 8 : 0;
    score += sympImpact;
    factors.push({ name: 'Polyuria & Polydipsia Signs', contribution: sympImpact, value: d.symptoms, pointRule: 'Frequent symptoms: 18 points; mild symptoms: 8; none: 0. Symptoms do not diagnose diabetes.' });

    // Activity & Family
    let lifeImpact = 0;
    if (d.activity === 'sedentary') lifeImpact += 7;
    if (d.familyHistory === 'yes') lifeImpact += 8;
    score += lifeImpact;
    factors.push({ name: 'Genetics & Sedentary Routine', contribution: lifeImpact, value: d.activity, pointRule: 'The app adds 7 points for sedentary activity and 8 for a positive family history of diabetes.' });

    const finalScore = Math.min(Math.max(score, 5), 98);
    const { riskLevel, badgeClass } = this._classifyScore(finalScore);

    const recs = {
      diet: [
        'Avoid sugary drinks, packaged juices, sweets, biscuits, and white bread.',
        'Choose high-fiber foods like beans, lentils, whole grains, and fresh vegetables.',
        'Drink water instead of sweetened sodas and sweetened tea.'
      ],
      lifestyle: [
        'Take a quick 10 to 15-minute walk right after eating lunch and dinner.',
        'Aim to stay active every day—even small walks help your body handle sugar better.',
        'Losing even 2 to 3 kg of extra weight can significantly improve your blood sugar.'
      ],
      monitoring: [
        'Get your fasting blood sugar and HbA1c tested at a local clinic every 3 to 6 months.',
        'Keep track of your morning sugar readings in a notebook or phone.',
        'Check your feet regularly for any cuts or blisters that heal slowly.'
      ]
    };

    return {
      conditionId: 'diabetes',
      title: 'Diabetes & Metabolic Risk Report',
      riskScore: finalScore,
      riskLevel: riskLevel,
      badgeClass: badgeClass,
      calculatedBmi: bmi,
      factors: factors.sort((a,b) => b.contribution - a.contribution),
      recs: recs,
      radarLabels: ['Fasting Glucose', 'HbA1c', 'BMI Index', 'Metabolic Symptoms', 'Physical Inactivity', 'Family Genetics'],
      radarValues: [
        Math.min(Math.round((d.glucose / 100) * 100), 160),
        Math.min(Math.round((d.hba1c / 5.7) * 100), 160),
        Math.min(Math.round((bmi / 25) * 100), 160),
        d.symptoms === 'frequent' ? 150 : d.symptoms === 'mild' ? 110 : 70,
        d.activity === 'sedentary' ? 140 : 80,
        d.familyHistory === 'yes' ? 130 : 70
      ]
    };
  },

  // 3. HYPERTENSION EVALUATION
  _evaluateHypertension(d) {
    let score = 5;
    const factors = [];

    // Systolic
    let sysImpact = 0;
    if (d.systolic >= 160) sysImpact = 35;
    else if (d.systolic >= 140) sysImpact = 25;
    else if (d.systolic >= 130) sysImpact = 15;
    else if (d.systolic >= 120) sysImpact = 6;
    score += sysImpact;
    factors.push({ name: 'Systolic Blood Pressure', contribution: sysImpact, value: `${d.systolic} mmHg`, pointRule: '35 points at 160 mmHg or higher; 25 points from 140 to 159; 15 points from 130 to 139; 6 points from 120 to 129; 0 points below 120.' });

    // Diastolic
    let diaImpact = 0;
    if (d.diastolic >= 100) diaImpact = 30;
    else if (d.diastolic >= 90) diaImpact = 20;
    else if (d.diastolic >= 80) diaImpact = 10;
    score += diaImpact;
    factors.push({ name: 'Diastolic Blood Pressure', contribution: diaImpact, value: `${d.diastolic} mmHg`, pointRule: '30 points at 100 mmHg or higher; 20 points from 90 to 99; 10 points from 80 to 89; 0 points below 80.' });

    // Salt Intake
    let saltImpact = d.saltIntake === 'high' ? 16 : d.saltIntake === 'moderate' ? 6 : 0;
    score += saltImpact;
    factors.push({ name: 'Dietary Sodium Intake', contribution: saltImpact, value: d.saltIntake, pointRule: 'High preference: 16 points; moderate: 6; low: 0. The form records a preference category, not measured sodium intake.' });

    // Stress & Sleep
    let stressImpact = d.stress === 'high' ? 14 : d.stress === 'moderate' ? 6 : 0;
    if (d.sleepHours < 6) stressImpact += 8;
    score += stressImpact;
    factors.push({ name: 'Stress & Sleep Deficit', contribution: stressImpact, value: `${d.sleepHours} hrs/night`, pointRule: 'Stress: high adds 14 points, moderate 6, low 0; the app adds 8 more if sleep is below 6 hours.' });

    // Family & Pulse
    let misc = d.familyHistory === 'yes' ? 8 : 0;
    if (d.heartRate > 90) misc += 6;
    score += misc;
    factors.push({ name: 'Pulse & Family Trait', contribution: misc, value: `${d.heartRate} bpm`, pointRule: 'The app adds 8 points for a positive family history and 6 if resting pulse is above 90 bpm.' });

    const finalScore = Math.min(Math.max(score, 5), 98);
    const { riskLevel, badgeClass } = this._classifyScore(finalScore);

    const recs = {
      diet: [
        'Eat more fruits, vegetables, and low-salt foods. Bananas, spinach, and beans are great choices.',
        'Cut down on salt — too much salt raises blood pressure. Avoid packaged snacks, canned soups, and fast food.',
        'Reduce tea and coffee if you drink a lot — too much caffeine can push your blood pressure higher.'
      ],
      lifestyle: [
        'Try to relax every day — deep breathing, light yoga, or even a short walk can help lower stress and blood pressure.',
        'Get 7 to 9 hours of sleep every night. Poor sleep makes blood pressure harder to control.',
        'Walk or exercise lightly for 30 minutes each day. This helps keep your blood pressure in a healthy range.'
      ],
      monitoring: [
        'Check your blood pressure at home every morning and evening. Write it down to track changes over time.',
        'See a doctor if your blood pressure keeps changing a lot or stays high for many days in a row.',
        'Get a kidney checkup once a year — high blood pressure can silently damage your kidneys over time.'
      ]
    };

    return {
      conditionId: 'hypertension',
      title: 'Hypertension Analysis Report',
      riskScore: finalScore,
      riskLevel: riskLevel,
      badgeClass: badgeClass,
      factors: factors.sort((a,b) => b.contribution - a.contribution),
      recs: recs,
      radarLabels: ['Systolic BP', 'Diastolic BP', 'Salt Intake', 'Resting Pulse', 'Stress Level', 'Sleep Deficit'],
      radarValues: [
        Math.min(Math.round((d.systolic / 120) * 100), 160),
        Math.min(Math.round((d.diastolic / 80) * 100), 160),
        d.saltIntake === 'high' ? 150 : d.saltIntake === 'moderate' ? 100 : 60,
        Math.min(Math.round((d.heartRate / 75) * 100), 150),
        d.stress === 'high' ? 140 : 80,
        d.sleepHours < 6 ? 140 : 75
      ]
    };
  },

  // 4. STROKE EVALUATION
  _evaluateStroke(d) {
    let score = 5;
    const factors = [];

    // Age is paramount in stroke algorithms
    let ageImpact = 0;
    if (d.age >= 65) ageImpact = 28;
    else if (d.age >= 55) ageImpact = 18;
    else if (d.age >= 45) ageImpact = 9;
    score += ageImpact;
    factors.push({ name: 'Age Risk Factor', contribution: ageImpact, value: `${d.age} yrs`, pointRule: '28 points at age 65 or older; 18 points from 55 to 64; 9 points from 45 to 54; 0 below 45.' });

    // Hypertension history
    let htnImpact = d.hypertension === 'yes' ? 26 : 2;
    score += htnImpact;
    factors.push({ name: 'Hypertension History', contribution: htnImpact, value: d.hypertension, pointRule: 'Yes: 26 points; no: 2 points.' });

    // Heart Disease / Atrial Fibrillation
    let heartImpact = d.heartDisease === 'yes' ? 24 : 0;
    score += heartImpact;
    factors.push({ name: 'Cardiac Arrhythmia / CAD', contribution: heartImpact, value: d.heartDisease, pointRule: 'Yes: 24 points; no: 0.' });

    // Glucose
    let glucImpact = d.avgGlucose >= 140 ? 18 : d.avgGlucose >= 110 ? 8 : 2;
    score += glucImpact;
    factors.push({ name: 'Serum Glucose', contribution: glucImpact, value: `${d.avgGlucose} mg/dL`, pointRule: '18 points at 140 mg/dL or higher; 8 points from 110 to 139; 2 points below 110. The form does not specify fasting status.' });

    // Smoking & BMI
    let smokeImpact = d.smoking === 'current' ? 16 : d.smoking === 'former' ? 7 : 0;
    if (d.bmi >= 30) smokeImpact += 8;
    score += smokeImpact;
    factors.push({ name: 'Smoking & BMI', contribution: smokeImpact, value: d.smoking, pointRule: 'Smoking: current adds 16 points, former 7, never 0; BMI 30 or higher adds 8 more.' });

    // Transient neurological symptoms
    let tiaImpact = d.numbness === 'yes' ? 30 : d.numbness === 'occasional' ? 12 : 0;
    score += tiaImpact;
    factors.push({ name: 'Neurological Warning Signs (TIA)', contribution: tiaImpact, value: d.numbness, pointRule: 'Yes: 30 points; occasional: 12; no: 0. Sudden stroke-like symptoms need emergency care, regardless of this score.' });

    const finalScore = Math.min(Math.max(score, 5), 98);
    const { riskLevel, badgeClass } = this._classifyScore(finalScore);

    const recs = {
      diet: [
        'Eat more fruits, vegetables, nuts, and olive oil. These foods protect your brain and blood vessels.',
        'Eat less oily, salty, and fatty food. Too much of these can clog the blood vessels going to your brain.',
        'Drink enough water throughout the day. Being dehydrated makes your blood thicker and harder to flow.'
      ],
      lifestyle: [
        'If you smoke, please stop — smoking doubles the chance of a stroke by making blood vessels narrow and blood clot faster.',
        'Keep your blood pressure below 130/80 mmHg. High blood pressure is the biggest cause of strokes.',
        'Try to walk or do light exercise for 30 minutes, 5 days a week. It keeps blood flowing well to your brain.'
      ],
      monitoring: [
        'Remember the F.A.S.T. warning signs of stroke: Face drooping, Arm weakness, Speech problems — Time to call emergency services immediately.',
        'Ask your doctor to check your neck blood vessels (carotid arteries) if you are at high risk.',
        'Tell your doctor if your heartbeat feels irregular — an irregular heartbeat can cause blood clots that cause strokes.'
      ]
    };

    return {
      conditionId: 'stroke',
      title: 'Stroke & Cerebrovascular Risk Report',
      riskScore: finalScore,
      riskLevel: riskLevel,
      badgeClass: badgeClass,
      factors: factors.sort((a,b) => b.contribution - a.contribution),
      recs: recs,
      radarLabels: ['Age Metric', 'Hypertension', 'Cardiac History', 'Glucose Level', 'Smoking Status', 'Neurological Signs'],
      radarValues: [
        Math.min(Math.round((d.age / 55) * 100), 160),
        d.hypertension === 'yes' ? 150 : 70,
        d.heartDisease === 'yes' ? 150 : 70,
        Math.min(Math.round((d.avgGlucose / 100) * 100), 160),
        d.smoking === 'current' ? 150 : 70,
        d.numbness === 'yes' ? 160 : d.numbness === 'occasional' ? 110 : 60
      ]
    };
  },

  // 5. CHRONIC KIDNEY DISEASE (CKD) EVALUATION
  _evaluateKidney(d) {
    let score = 5;
    const factors = [];

    // Creatinine (Normal 0.6 - 1.2)
    let creatImpact = 0;
    if (d.creatinine >= 2.0) creatImpact = 35;
    else if (d.creatinine >= 1.3) creatImpact = 20;
    else creatImpact = 3;
    score += creatImpact;
    factors.push({ name: 'Serum Creatinine', contribution: creatImpact, value: `${d.creatinine} mg/dL`, pointRule: '35 points at 2.0 mg/dL or higher; 20 points from 1.3 to below 2.0; 3 points below 1.3.' });

    // Blood Urea Nitrogen (BUN)
    let bunImpact = 0;
    if (d.bun >= 35) bunImpact = 24;
    else if (d.bun >= 21) bunImpact = 14;
    else bunImpact = 2;
    score += bunImpact;
    factors.push({ name: 'Blood Urea Nitrogen (BUN)', contribution: bunImpact, value: `${d.bun} mg/dL`, pointRule: '24 points at 35 mg/dL or higher; 14 points from 21 to 34; 2 points below 21.' });

    // Urine Albumin / Protein
    let albImpact = 0;
    if (d.albumin === 'positive_high') albImpact = 28;
    else if (d.albumin === 'positive_moderate') albImpact = 18;
    else if (d.albumin === 'trace') albImpact = 8;
    score += albImpact;
    factors.push({ name: 'Urine Protein Leakage', contribution: albImpact, value: d.albumin.replace('_', ' '), pointRule: 'High: 28 points; moderate: 18; trace: 8; negative: 0. This dipstick-style category is not a urine albumin-to-creatinine ratio.' });

    // Blood Pressure
    let bpImpact = d.systolic >= 140 ? 18 : d.systolic >= 130 ? 10 : 2;
    score += bpImpact;
    factors.push({ name: 'Systolic Glomerular Pressure', contribution: bpImpact, value: `${d.systolic} mmHg`, pointRule: '18 points at 140 mmHg or higher; 10 points from 130 to 139; 2 points below 130.' });

    // Edema & Diabetes history
    let extraImpact = 0;
    if (d.edema === 'yes_severe') extraImpact += 15;
    else if (d.edema === 'mild') extraImpact += 7;
    if (d.hasDiabetes === 'yes') extraImpact += 12;
    score += extraImpact;
    factors.push({ name: 'Peripheral Edema & Diabetes', contribution: extraImpact, value: d.edema, pointRule: 'Edema: severe adds 15 points or mild adds 7; diabetes history adds 12 more.' });

    const finalScore = Math.min(Math.max(score, 5), 98);
    const { riskLevel, badgeClass } = this._classifyScore(finalScore);

    const recs = {
      diet: [
        'Do not eat too much protein (like lots of meat or eggs every day) — too much protein makes your kidneys work harder.',
        'Eat less salt to reduce swelling in your body and lower the pressure on your kidneys.',
        'Ask your doctor if you need to limit foods high in potassium (like bananas) or phosphorus (like dairy) — this matters if your kidneys are already weak.'
      ],
      lifestyle: [
        'Do not take painkillers like Ibuprofen or Disprin on your own — these medicines can quietly damage your kidneys over time.',
        'Drink enough clean water every day. But if your body is already swollen, ask your doctor how much water is safe for you.',
        'Keep your blood sugar and blood pressure under control — these two things are the main reasons kidneys get damaged.'
      ],
      monitoring: [
        'Ask your doctor for a kidney function test — specifically a Creatinine test and a urine protein test. These show how well your kidneys are working.',
        'Weigh yourself every morning. If you suddenly gain weight in 1-2 days, it could be fluid building up in your body.',
        'See a kidney specialist (nephrologist) if your creatinine is above 1.3 mg/dL or if your urine shows protein.'
      ]
    };

    return {
      conditionId: 'kidney',
      title: 'Renal Function & CKD Risk Report',
      riskScore: finalScore,
      riskLevel: riskLevel,
      badgeClass: badgeClass,
      factors: factors.sort((a,b) => b.contribution - a.contribution),
      recs: recs,
      radarLabels: ['Serum Creatinine', 'BUN Urea', 'Urine Protein', 'Systolic Pressure', 'Fluid Retention', 'Diabetic Factor'],
      radarValues: [
        Math.min(Math.round((d.creatinine / 1.1) * 100), 160),
        Math.min(Math.round((d.bun / 18) * 100), 160),
        d.albumin === 'positive_high' ? 160 : d.albumin === 'positive_moderate' ? 120 : 70,
        Math.min(Math.round((d.systolic / 120) * 100), 160),
        d.edema === 'yes_severe' ? 150 : d.edema === 'mild' ? 110 : 60,
        d.hasDiabetes === 'yes' ? 140 : 70
      ]
    };
  },

  // 6. LIVER / HEPATIC EVALUATION
  _evaluateLiver(d) {
    let score = 5;
    const factors = [];

    // Bilirubin
    let biliImpact = 0;
    if (d.totalBilirubin >= 2.5) biliImpact = 32;
    else if (d.totalBilirubin >= 1.3) biliImpact = 16;
    else biliImpact = 2;
    score += biliImpact;
    factors.push({ name: 'Total Bilirubin', contribution: biliImpact, value: `${d.totalBilirubin} mg/dL`, pointRule: '32 points at 2.5 mg/dL or higher; 16 points from 1.3 to below 2.5; 2 points below 1.3.' });

    // Enzymes ALT & AST
    let altImpact = 0;
    if (d.alt >= 80 || d.ast >= 80) altImpact = 30;
    else if (d.alt >= 50 || d.ast >= 45) altImpact = 18;
    else altImpact = 3;
    score += altImpact;
    factors.push({ name: 'ALT & AST Transaminases', contribution: altImpact, value: `ALT: ${d.alt}, AST: ${d.ast}`, pointRule: '30 points if ALT or AST is 80 U/L or higher; 18 if ALT is at least 50 or AST at least 45; otherwise 3.' });

    // Alcohol
    let alcImpact = 0;
    if (d.alcohol === 'heavy') alcImpact = 26;
    else if (d.alcohol === 'regular') alcImpact = 14;
    else if (d.alcohol === 'occasional') alcImpact = 4;
    score += alcImpact;
    factors.push({ name: 'Alcohol Exposure', contribution: alcImpact, value: d.alcohol, pointRule: 'Heavy: 26 points; regular: 14; occasional: 4; none: 0. These categories are not a standard drink-count assessment.' });

    // Symptoms (Jaundice)
    let jaundImpact = d.jaundice === 'yes' ? 28 : d.jaundice === 'mild_fatigue' ? 10 : 0;
    score += jaundImpact;
    factors.push({ name: 'Hepatic Symptoms / Jaundice', contribution: jaundImpact, value: d.jaundice, pointRule: 'Yes: 28 points; mild fatigue: 10; no: 0. Symptoms require clinical context and are not a liver diagnosis.' });

    const finalScore = Math.min(Math.max(score, 5), 98);
    const { riskLevel, badgeClass } = this._classifyScore(finalScore);

    const recs = {
      diet: [
        'Avoid sugary drinks, junk food, and fried items — these cause fat to build up in the liver over time.',
        'Eat more vegetables like broccoli, cabbage, and leafy greens — they help your liver stay clean and healthy.',
        '1 to 2 cups of black coffee a day (without sugar) is actually good for the liver. Studies show it helps reduce liver damage.'
      ],
      lifestyle: [
        d.alcohol !== 'none' ? 'Stop drinking alcohol completely — alcohol is the biggest cause of liver damage, and your liver needs a break to heal.' : 'Keep avoiding alcohol and other harmful substances. Your liver will thank you.',
        'Try to keep your weight in a healthy range. Losing even a little weight (5-10%) can reduce fat in the liver a lot.',
        'Exercise for 30 minutes, 4 days a week — walking, cycling, or any light activity helps burn fat stored in the liver.'
      ],
      monitoring: [
        'Get an ultrasound scan of your stomach area done — it can show if there is extra fat or swelling in the liver.',
        'Ask your doctor for a Liver Function Test (LFT) — it checks important liver chemicals like Bilirubin, ALT, and AST.',
        'If your liver tests are high repeatedly, ask your doctor to check for Hepatitis B and C infections as well.'
      ]
    };

    return {
      conditionId: 'liver',
      title: 'Liver Function & Hepatic Risk Report',
      riskScore: finalScore,
      riskLevel: riskLevel,
      badgeClass: badgeClass,
      factors: factors.sort((a,b) => b.contribution - a.contribution),
      recs: recs,
      radarLabels: ['Total Bilirubin', 'ALT Enzyme', 'AST Enzyme', 'Alcohol Impact', 'Jaundice Signs', 'Age Factor'],
      radarValues: [
        Math.min(Math.round((d.totalBilirubin / 1.0) * 100), 160),
        Math.min(Math.round((d.alt / 45) * 100), 160),
        Math.min(Math.round((d.ast / 35) * 100), 160),
        d.alcohol === 'heavy' ? 160 : d.alcohol === 'regular' ? 120 : 60,
        d.jaundice === 'yes' ? 160 : d.jaundice === 'mild_fatigue' ? 110 : 60,
        Math.min(Math.round((d.age / 50) * 100), 140)
      ]
    };
  },

  _getTailoredRecs(condId, riskLevel, d) {
    const isHigh = riskLevel === 'High Risk';
    const isMod = riskLevel === 'Moderate Risk';

    const library = {
      heart: {
        high: {
          diet: [
            'Follow a strict DASH or Mediterranean meal plan (<1,500 mg sodium/day) with zero trans-fats.',
            'Incorporate soluble fiber foods like steel-cut oats, chia seeds, and raw walnuts to lower arterial plaque risk.'
          ],
          lifestyle: [
            'Engage in doctor-cleared low-impact walking; avoid sudden strenuous isometric lifting.',
            d?.smoking === 'current' ? 'Initiate immediate clinical cessation support—stopping smoking reduces acute cardiac risk within 24 hours.' : 'Strictly avoid second-hand tobacco smoke.',
            'Prioritize 7-8 hours of sleep and active relaxation to avoid chronic sympathetic heart strain.'
          ],
          monitoring: [
            'Schedule an in-person cardiology consultation; discuss an ECG, lipid panel, and stress test.',
            'Log resting blood pressure and heart rate daily in a notebook.',
            'Seek urgent emergency medical care immediately for chest pressure, radiating arm pain, or shortness of breath.'
          ]
        },
        moderate: {
          diet: [
            'Eat plenty of fresh fruits, leafy green vegetables, oats, and nuts (like almonds and walnuts).',
            'Cut down on salt, deep-fried snacks, and fatty red meat to help stabilize cholesterol and arterial health.'
          ],
          lifestyle: [
            'Go for a brisk 30-minute walk at least 5 days a week.',
            d?.smoking === 'current' ? 'Stopping smoking now will immediately protect your heart and arteries.' : 'Stay away from tobacco smoke and get fresh air.',
            'Get 7 to 8 hours of restful sleep every night to lower daily stress on your heart.'
          ],
          monitoring: [
            'Check your blood pressure and resting pulse at least once a week.',
            'Ask your doctor for a routine cholesterol panel at your next checkup.'
          ]
        },
        low: {
          diet: [
            'Maintain a balanced whole-food diet with colorful vegetables, whole grains, and lean proteins.',
            'Keep sodium moderate and choose water over sugar-sweetened beverages.'
          ],
          lifestyle: [
            'Maintain regular aerobic physical activity (aim for at least 150 minutes weekly).',
            'Stay tobacco-free and maintain healthy weight and stress habits.'
          ],
          monitoring: [
            'Schedule routine annual preventive health wellness exams with your doctor.',
            'Know your baseline numbers (blood pressure, cholesterol) and check them periodically.'
          ]
        }
      },
      diabetes: {
        high: {
          diet: [
            'Follow a strict low-glycemic therapeutic diet; eliminate refined sugars, juices, and white flour.',
            'Pair complex carbohydrates with healthy fats and lean proteins to slow glucose absorption.'
          ],
          lifestyle: [
            'Take a gentle 15-minute walk after every main meal to stimulate natural muscular glucose uptake.',
            'Target a 5-7% gradual weight reduction if above normal BMI to reduce insulin resistance.'
          ],
          monitoring: [
            'Promptly consult an endocrinologist or primary doctor for full HbA1c and metabolic panel.',
            'Inspect your feet daily for any minor cuts, blisters, or slow-healing sores.'
          ]
        },
        moderate: {
          diet: [
            'Avoid sugary sodas, packaged juices, and sweets; choose whole fruits over fruit juices.',
            'Increase dietary fiber from beans, lentils, broccoli, and whole grains.'
          ],
          lifestyle: [
            'Take a quick 10-15 minute walk right after eating lunch and dinner.',
            'Aim for 30 minutes of moderate exercise 4-5 days a week.'
          ],
          monitoring: [
            'Get your fasting blood glucose and HbA1c checked every 3 to 6 months.',
            'Keep a home log if you track blood sugar readings.'
          ]
        },
        low: {
          diet: [
            'Maintain balanced meals with fiber-rich vegetables, lean proteins, and whole grains.',
            'Keep sweets as occasional treats rather than daily habits.'
          ],
          lifestyle: [
            'Maintain regular exercise and consistent daily sleep habits to support insulin sensitivity.'
          ],
          monitoring: [
            'Include routine fasting glucose checks during periodic wellness visits.'
          ]
        }
      },
      hypertension: {
        high: {
          diet: [
            'Strictly limit sodium to under 1,500 mg daily; eliminate pickles, processed meats, and salty snacks.',
            'Adopt the DASH diet with potassium-rich vegetables, bananas, and low-fat dairy.'
          ],
          lifestyle: [
            'Practice 15 minutes of slow diaphragmatic breathing or meditation daily to lower vascular tension.',
            'Avoid caffeine spikes and eliminate all tobacco products.'
          ],
          monitoring: [
            'Consult your physician promptly for formal blood pressure evaluation.',
            'Measure and log your blood pressure twice daily (morning and evening).',
            'Seek emergency care if BP exceeds 180/120 or is accompanied by chest pain or severe headache.'
          ]
        },
        moderate: {
          diet: [
            'Use less table salt and choose fresh herbs and spices for seasoning.',
            'Eat potassium-rich foods like spinach, oranges, and sweet potatoes.'
          ],
          lifestyle: [
            'Take 10 minutes a day to relax, unwind, or practice slow deep breathing.',
            'Limit coffee and energy drinks that may cause sudden blood pressure spikes.'
          ],
          monitoring: [
            'Check your blood pressure at home 1-2 times weekly and note the trends.',
            'Share your home reading log with your clinician during checkups.'
          ]
        },
        low: {
          diet: [
            'Continue whole-food nutrition with natural seasonings and moderate sodium.'
          ],
          lifestyle: [
            'Maintain consistent aerobic fitness, stay hydrated, and manage stress constructively.'
          ],
          monitoring: [
            'Have your blood pressure checked at least once a year at routine checkups.'
          ]
        }
      },
      stroke: {
        high: {
          diet: [
            'Adopt an anti-inflammatory diet rich in antioxidants, berries, and omega-3 fatty acids.',
            'Strictly restrict sodium and saturated fats to protect cerebral arterial walls.'
          ],
          lifestyle: [
            'Absolute cessation of tobacco—smoking is one of the highest preventable contributors to stroke.',
            'Manage blood pressure aggressively with clinician oversight.'
          ],
          monitoring: [
            'Review cerebrovascular prevention with your doctor; discuss carotid and rhythm screenings.',
            'MEMORIZE B.E. F.A.S.T.: Balance loss, Eyes blurred, Face drooping, Arm weakness, Speech slurred = Call 911.',
            'Never ignore transient numbness or brief slurred speech—seek emergency evaluation immediately.'
          ]
        },
        moderate: {
          diet: [
            'Eat plenty of berries, green vegetables, whole grains, and healthy olive oil.',
            'Drink plenty of water throughout the day to support healthy blood flow.'
          ],
          lifestyle: [
            'Avoid tobacco completely and maintain healthy cardiovascular fitness.',
            'Keep your blood pressure well-controlled to minimize stroke risk.'
          ],
          monitoring: [
            'Remember the FAST signs: Face, Arms, Speech, Time to call emergency care.',
            'Have your clinician check your pulse regularity and vascular health.'
          ]
        },
        low: {
          diet: [
            'Maintain a diet rich in fruits, vegetables, nuts, and healthy fats.'
          ],
          lifestyle: [
            'Stay physically active, maintain hydration, and protect your head during sports.'
          ],
          monitoring: [
            'Keep blood pressure and cholesterol in check through periodic routine exams.'
          ]
        }
      },
      kidney: {
        high: {
          diet: [
            'Consult a renal dietitian regarding personalized protein, sodium, potassium, and phosphorus targets.',
            'Severely reduce sodium to prevent fluid retention and ankle/facial swelling.'
          ],
          lifestyle: [
            'Strictly avoid NSAID pain relievers (like ibuprofen or naproxen) without nephrologist approval.',
            'Maintain steady daily hydration without excessive fluid overloading.'
          ],
          monitoring: [
            'Consult a physician promptly for comprehensive serum creatinine, eGFR, and urine protein testing.',
            'Closely track blood pressure to prevent hypertensive renal injury.'
          ]
        },
        moderate: {
          diet: [
            'Eat moderate amounts of quality protein; avoid excessive red meat consumption.',
            'Cut back on salty foods and packaged processed snacks.'
          ],
          lifestyle: [
            'Drink 8-10 glasses of clean water daily to assist renal waste filtration.',
            'Do not take daily painkiller tablets without discussing with a doctor.'
          ],
          monitoring: [
            'Ask your doctor for a routine kidney check (creatinine and urine albumin).',
            'Watch for persistent evening ankle puffiness or morning facial swelling.'
          ]
        },
        low: {
          diet: [
            'Drink adequate water throughout the day and eat a balanced, moderate-sodium diet.'
          ],
          lifestyle: [
            'Stay active and use over-the-counter painkillers only as directed.'
          ],
          monitoring: [
            'Include basic renal markers in periodic routine laboratory blood work.'
          ]
        }
      },
      liver: {
        high: {
          diet: [
            'Adopt a liver-protective diet: eliminate deep-fried foods, trans fats, and high-fructose syrups.',
            'Incorporate cruciferous vegetables (broccoli, cabbage) for antioxidant support.'
          ],
          lifestyle: [
            'Strictly ZERO alcohol consumption to allow liver tissue an opportunity to recover.',
            'Avoid unverified herbal detox supplements, which can cause drug-induced liver injury.'
          ],
          monitoring: [
            'Seek clinical evaluation for a comprehensive Liver Function Test (LFT) panel.',
            'Seek urgent care if you notice yellowing of the eyes/skin (jaundice) or dark tea-colored urine.'
          ]
        },
        moderate: {
          diet: [
            'Cut out fast food, greasy fried items, and foods with lots of added sugar.',
            'Eat fresh greens and whole foods to support natural hepatic metabolism.'
          ],
          lifestyle: [
            'Avoid alcohol completely to give your liver cells rest.',
            'Exercise 30 minutes 4 times a week to burn off intrahepatic fat stores.'
          ],
          monitoring: [
            'Ask your doctor for a simple liver blood test (LFT) at your next checkup.',
            'Consult a clinician if you notice persistent right-upper abdominal discomfort.'
          ]
        },
        low: {
          diet: [
            'Eat a healthy, diverse diet with fresh vegetables and lean proteins.'
          ],
          lifestyle: [
            'Keep alcohol intake minimal or zero, and maintain regular physical fitness.'
          ],
          monitoring: [
            'Include liver enzyme checks in periodic routine checkups.'
          ]
        }
      }
    };

    const band = isHigh ? 'high' : isMod ? 'moderate' : 'low';
    return library[condId]?.[band] || library[condId]?.moderate || library.heart.moderate;
  },

  _classifyScore(score) {
    if (score >= 65) return { riskLevel: 'High Risk', badgeClass: 'high' };
    if (score >= 30) return { riskLevel: 'Moderate Risk', badgeClass: 'moderate' };
    return { riskLevel: 'Low Risk', badgeClass: 'low' };
  }
};

window.HealthRules = HealthRules;
