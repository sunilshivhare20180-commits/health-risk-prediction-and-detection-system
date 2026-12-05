/**
 * Local parser for the built-in sample reports.
 * Uploaded documents are sent to the Flask/Gemini extraction endpoint.
 */

const ReportParser = {
  // Built-in sample lab reports for instant 1-click testing & PBL viva demonstrations
  SAMPLE_REPORTS: {
    cardiac: {
      title: 'Comprehensive Cardiac & Lipid Profile',
      filename: 'cardiac_lipid_report.pdf',
      text: `
METROPOLITAN CLINICAL LABORATORIES
DEPARTMENT OF CARDIOLOGY & BIOCHEMISTRY
----------------------------------------------------------------------
PATIENT INFORMATION:
Patient Name: John Doe                  Age: 58 Years
Gender: Male                            Date: 14-Oct-2026
Referred By: Dr. R. Sharma, MD (Cardiology)
Smoking History: Current Smoker (10 yrs)
Family History of CAD: Yes (Father had MI at age 52)
----------------------------------------------------------------------
CARDIAC & HEMODYNAMIC READINGS:
Blood Pressure (Resting BP): 155/92 mmHg
Resting Heart Rate: 78 bpm
Peak Treadmill Max Heart Rate: 135 bpm
Exercise Induced Angina: Yes (substernal tightness during Bruce protocol Stage 3)
ST Depression: 1.8 mm (horizontal/downsloping)
Chest Pain Type: Typical Angina

LIPID PANEL:
Total Serum Cholesterol: 245 mg/dL          [Desirable: < 200 mg/dL]
HDL Cholesterol: 38 mg/dL                  [Optimal: > 40 mg/dL]
LDL Cholesterol: 162 mg/dL                 [Optimal: < 100 mg/dL]
Triglycerides: 215 mg/dL                   [Normal: < 150 mg/dL]
----------------------------------------------------------------------
DIAGNOSTIC IMPRESSION:
Moderate-to-high risk profile with untreated Stage 2 hypertension and hypercholesterolemia.
      `
    },

    diabetic: {
      title: 'Diabetic Health Screening & Metabolic Panel',
      filename: 'diabetic_panel_results.pdf',
      text: `
ADVANCED ENDOCRINE & DIABETES CARE CENTER
PATIENT LAB REPORT & GLYCEMIC AUDIT
----------------------------------------------------------------------
PATIENT DETAILS:
Patient: Sarah Jenkins                  Age: 52 Years
Gender: Female                          BMI: 31.4 kg/m2
Height: 165 cm                          Weight: 85.5 kg
Physical Activity: Sedentary            Family History: Yes (Mother diabetic)
Symptoms: Frequent urination & unquenchable thirst (polydipsia)
----------------------------------------------------------------------
GLYCEMIC INDEX & BLOOD PROFILE:
Fasting Blood Sugar (FBS): 168 mg/dL        [Normal: 70 - 99 mg/dL]
Post-Prandial Glucose (PPBS): 225 mg/dL    [Normal: < 140 mg/dL]
Estimated Average Glucose (eAG): 177 mg/dL
Glycated Hemoglobin (HbA1c): 7.8%           [Non-diabetic: < 5.7%, Prediabetes: 5.7-6.4%, Diabetes: >= 6.5%]
Resting Blood Pressure: 138/86 mmHg
Serum Creatinine: 1.0 mg/dL                 [Normal: 0.6 - 1.2 mg/dL]
----------------------------------------------------------------------
CLINICAL REMARKS:
Values meet diagnostic criteria for Type-2 Diabetes Mellitus with elevated HbA1c.
      `
    },

    kidney: {
      title: 'Renal Function Test (KFT) & Urine Chemistry',
      filename: 'renal_function_kft.pdf',
      text: `
NEPHROLOGY DIAGNOSTIC INSTITUTE
RENAL PANEL & COMPREHENSIVE METABOLIC REPORT
----------------------------------------------------------------------
PATIENT INFORMATION:
Patient: Robert Miller                  Age: 64 Years
Gender: Male                            Date: 12-Oct-2026
Known History: Has Diabetes (Type 2, 8 yrs)
Blood Pressure (Systolic/Diastolic): 152/90 mmHg
Peripheral Signs: Mild bilateral edema in ankles & feet
----------------------------------------------------------------------
KIDNEY BIOMARKERS:
Serum Creatinine: 2.2 mg/dL                 [Reference: 0.7 - 1.3 mg/dL] - HIGH
Blood Urea Nitrogen (BUN): 36 mg/dL         [Reference: 7 - 20 mg/dL]    - HIGH
Serum Urea: 77 mg/dL
Urine Albumin: Positive Moderate (++)       [Reference: Negative]
Serum Potassium: 4.8 mEq/L                  [Reference: 3.5 - 5.0 mEq/L]
----------------------------------------------------------------------
IMPRESSION:
Elevated serum creatinine and BUN with microalbuminuria indicating chronic renal strain.
      `
    },

    liver: {
      title: 'Comprehensive Liver Function Test (LFT)',
      filename: 'liver_function_lft.pdf',
      text: `
GASTROENTEROLOGY & HEPATIC CARE LABS
LIVER FUNCTION PROFILE (LFT)
----------------------------------------------------------------------
PATIENT RECORD:
Patient: David Clark                    Age: 47 Years
Gender: Male                            Date: 10-Oct-2026
Alcohol Intake: Regular (3-4 drinks/week)
Clinical Signs: Mild fatigue and slight scleral jaundice
----------------------------------------------------------------------
HEPATIC ENZYMES & BIOMARKERS:
Total Bilirubin: 2.3 mg/dL                  [Reference: 0.2 - 1.2 mg/dL] - ELEVATED
Direct Bilirubin: 0.8 mg/dL                 [Reference: 0.0 - 0.3 mg/dL] - ELEVATED
Alanine Aminotransferase (ALT / SGPT): 84 U/L  [Reference: 7 - 56 U/L]   - ELEVATED
Aspartate Aminotransferase (AST / SGOT): 68 U/L [Reference: 10 - 40 U/L]  - ELEVATED
Alkaline Phosphatase (ALP): 142 U/L         [Reference: 44 - 147 U/L]
Serum Albumin: 3.9 g/dL                     [Reference: 3.5 - 5.0 g/dL]
----------------------------------------------------------------------
IMPRESSION:
Hepatocellular pattern of enzyme elevation with hyperbilirubinemia consistent with hepatic stress.
      `
    }
  },

  /**
   * Parse clinical text and extract key medical parameters using regex
   * @param {string} text - Raw document text
   * @returns {Object} { extracted: {...}, matches: [...] }
   */
  parseClinicalText(text) {
    if (!text || typeof text !== 'string') {
      return { extracted: {}, matches: [] };
    }

    const clean = text.replace(/\r\n/g, '\n');
    const extracted = {};
    const matches = [];

    const recordMatch = (fieldId, label, value, unit) => {
      extracted[fieldId] = value;
      matches.push({ fieldId, label, value, unit });
    };

    // 1. Blood Pressure: e.g. "155/92 mmHg", "BP: 130/85"
    const bpPairMatch = clean.match(/(?:BP|B\.P\.|Blood\s*Pressure|Pressure|Resting\s*BP)[:\s]*([0-9]{2,3})\s*[\/|\\]\s*([0-9]{2,3})/i)
      || clean.match(/\b([0-9]{2,3})\s*[\/|\\]\s*([0-9]{2,3})\s*(?:mmHg)/i);

    if (bpPairMatch) {
      const sys = parseInt(bpPairMatch[1], 10);
      const dia = parseInt(bpPairMatch[2], 10);
      if (sys >= 70 && sys <= 250) recordMatch('systolic', 'Systolic BP', sys, 'mmHg');
      if (dia >= 40 && dia <= 160) recordMatch('diastolic', 'Diastolic BP', dia, 'mmHg');
    } else {
      const sysMatch = clean.match(/Systolic(?:\s*BP)?[:\s]*([0-9]{2,3})/i);
      const diaMatch = clean.match(/Diastolic(?:\s*BP)?[:\s]*([0-9]{2,3})/i);
      if (sysMatch) recordMatch('systolic', 'Systolic BP', parseInt(sysMatch[1], 10), 'mmHg');
      if (diaMatch) recordMatch('diastolic', 'Diastolic BP', parseInt(diaMatch[1], 10), 'mmHg');
    }

    // 2. Glucose / Fasting Sugar / Average Glucose
    const glucoseMatch = clean.match(/(?:Fasting\s+(?:Blood\s+)?(?:Sugar|Glucose)|FBS|Serum\s+Glucose|Blood\s+Sugar|Glucose(?:\s+Fasting)?)[:\s]*([0-9]{2,3}(?:\.[0-9]+)?)/i)
      || clean.match(/\bGlucose[:\s]*([0-9]{2,3}(?:\.[0-9]+)?)/i);
    if (glucoseMatch) {
      const val = Math.round(parseFloat(glucoseMatch[1]));
      recordMatch('glucose', 'Fasting Blood Sugar', val, 'mg/dL');
    }

    const avgGlucoseMatch = clean.match(/(?:Average\s+Glucose|Avg\s+Glucose|Estimated\s+Average\s+Glucose|eAG|PPBS)[:\s]*([0-9]{2,3}(?:\.[0-9]+)?)/i);
    if (avgGlucoseMatch) {
      const val = Math.round(parseFloat(avgGlucoseMatch[1]));
      recordMatch('avgGlucose', 'Average Glucose', val, 'mg/dL');
    } else if (extracted.glucose) {
      // Fallback for stroke if only glucose is available
      extracted.avgGlucose = extracted.glucose;
    }

    // 3. HbA1c
    const hba1cMatch = clean.match(/(?:HbA1c|Hemoglobin\s+A1c|Glycated\s+Hemoglobin|A1c)[:\s]*([0-9]{1,2}(?:\.[0-9]+)?)\s*%?/i);
    if (hba1cMatch) {
      const val = parseFloat(parseFloat(hba1cMatch[1]).toFixed(1));
      if (val >= 3.5 && val <= 18) {
        recordMatch('hba1c', 'HbA1c Level', val, '%');
      }
    }

    // 4. Cholesterol
    const cholMatch = clean.match(/(?:Total\s+Serum\s+Cholesterol|Total\s+Cholesterol|Serum\s+Cholesterol|S\.\s*Cholesterol|Cholesterol)[:\s]*([0-9]{2,3}(?:\.[0-9]+)?)/i);
    if (cholMatch) {
      const val = Math.round(parseFloat(cholMatch[1]));
      if (val >= 90 && val <= 500) {
        recordMatch('cholesterol', 'Total Cholesterol', val, 'mg/dL');
      }
    }

    // 5. Heart Rate / Pulse / Max Heart Rate
    const maxHrMatch = clean.match(/(?:Peak(?:\s+Treadmill)?\s+Max\s+Heart\s+Rate|Max(?:\s+Heart)?\s+Rate)[:\s]*([0-9]{2,3})/i);
    if (maxHrMatch) {
      recordMatch('maxHeartRate', 'Max Heart Rate', parseInt(maxHrMatch[1], 10), 'bpm');
    }

    const hrMatch = clean.match(/(?:Resting\s+Heart\s+Rate|Heart\s+Rate|Pulse(?:\s+Rate)?|HR|PR)[:\s]*([0-9]{2,3})/i);
    if (hrMatch) {
      const val = parseInt(hrMatch[1], 10);
      recordMatch('heartRate', 'Heart Rate', val, 'bpm');
      if (!extracted.maxHeartRate) {
        extracted.maxHeartRate = Math.min(200, Math.round(val * 1.6));
      }
    }

    // 6. ST Depression
    const stMatch = clean.match(/ST\s+Depression[:\s]*([0-9]{1,2}(?:\.[0-9]+)?)/i);
    if (stMatch) {
      recordMatch('stDepression', 'ST Depression', parseFloat(stMatch[1]), 'mm');
    }

    // 7. Chest Pain Type
    if (/Typical(?:\s+Angina)?/i.test(clean) && /Chest\s+Pain/i.test(clean)) {
      recordMatch('chestPain', 'Chest Pain', 'typical', '');
    } else if (/Atypical/i.test(clean)) {
      recordMatch('chestPain', 'Chest Pain', 'atypical', '');
    } else if (/Non-anginal/i.test(clean)) {
      recordMatch('chestPain', 'Chest Pain', 'non_anginal', '');
    }

    // 8. Exercise Angina
    const exAngMatch = clean.match(/Exercise(?:\s+Induced)?\s+Angina[:\s]*(Yes|No)/i);
    if (exAngMatch) {
      recordMatch('exerciseAngina', 'Exercise Angina', exAngMatch[1].toLowerCase(), '');
    }

    // 9. Creatinine
    const creatMatch = clean.match(/(?:Serum\s+Creatinine|S\.\s*Creatinine|Creatinine)[:\s]*([0-9]{1,2}(?:\.[0-9]+)?)/i);
    if (creatMatch) {
      const val = parseFloat(parseFloat(creatMatch[1]).toFixed(1));
      if (val >= 0.2 && val <= 15) {
        recordMatch('creatinine', 'Serum Creatinine', val, 'mg/dL');
      }
    }

    // 10. BUN
    const bunMatch = clean.match(/(?:Blood\s+Urea\s+Nitrogen|BUN|Serum\s+Urea|Urea)[:\s]*([0-9]{1,3}(?:\.[0-9]+)?)/i);
    if (bunMatch) {
      const val = Math.round(parseFloat(bunMatch[1]));
      if (val >= 3 && val <= 150) {
        recordMatch('bun', 'BUN', val, 'mg/dL');
      }
    }

    // 11. Albumin (Urine)
    if (/Urine\s+Albumin[:\s]*(?:Positive\s+High|\+\+\+|\+\+\+\+)/i.test(clean)) {
      recordMatch('albumin', 'Urine Albumin', 'positive_high', '');
    } else if (/Urine\s+Albumin[:\s]*(?:Positive\s+Moderate|\+\+)/i.test(clean)) {
      recordMatch('albumin', 'Urine Albumin', 'positive_moderate', '');
    } else if (/Urine\s+Albumin[:\s]*(?:Trace|\+)/i.test(clean)) {
      recordMatch('albumin', 'Urine Albumin', 'trace', '');
    } else if (/Urine\s+Albumin[:\s]*(?:Negative|Nil)/i.test(clean)) {
      recordMatch('albumin', 'Urine Albumin', 'negative', '');
    }

    // 12. Edema
    if (/Edema[:\s]*(?:Yes\s*Severe|Severe|\+\+\+)/i.test(clean)) {
      recordMatch('edema', 'Peripheral Edema', 'yes_severe', '');
    } else if (/Edema[:\s]*(?:Mild|\+)/i.test(clean) || /ankle[s]?\s*(?:edema|swelling)/i.test(clean)) {
      recordMatch('edema', 'Peripheral Edema', 'mild', '');
    } else if (/Edema[:\s]*No/i.test(clean)) {
      recordMatch('edema', 'Peripheral Edema', 'no', '');
    }

    // 13. Bilirubin (Total & Direct)
    const totBilMatch = clean.match(/(?:Total\s+Bilirubin|T\.\s*Bilirubin|Bilirubin\s+Total)[:\s]*([0-9]{1,2}(?:\.[0-9]+)?)/i);
    if (totBilMatch) {
      const val = parseFloat(parseFloat(totBilMatch[1]).toFixed(1));
      recordMatch('totalBilirubin', 'Total Bilirubin', val, 'mg/dL');
    }

    const dirBilMatch = clean.match(/(?:Direct\s+Bilirubin|D\.\s*Bilirubin|Bilirubin\s+Direct)[:\s]*([0-9]{1,2}(?:\.[0-9]+)?)/i);
    if (dirBilMatch) {
      const val = parseFloat(parseFloat(dirBilMatch[1]).toFixed(1));
      recordMatch('directBilirubin', 'Direct Bilirubin', val, 'mg/dL');
    }

    // 14. ALT / SGPT
    const altMatch = clean.match(/(?:Alanine\s+Aminotransferase|ALT\s*\/\s*SGPT|ALT|SGPT)[:\s]*([0-9]{1,3}(?:\.[0-9]+)?)/i);
    if (altMatch) {
      recordMatch('alt', 'ALT (SGPT)', Math.round(parseFloat(altMatch[1])), 'U/L');
    }

    // 15. AST / SGOT
    const astMatch = clean.match(/(?:Aspartate\s+Aminotransferase|AST\s*\/\s*SGOT|AST|SGOT)[:\s]*([0-9]{1,3}(?:\.[0-9]+)?)/i);
    if (astMatch) {
      recordMatch('ast', 'AST (SGOT)', Math.round(parseFloat(astMatch[1])), 'U/L');
    }

    // 16. Jaundice
    if (/Jaundice[:\s]*(?:Yes|Obvious|Icteric)/i.test(clean)) {
      recordMatch('jaundice', 'Jaundice Status', 'yes', '');
    } else if (/Jaundice[:\s]*(?:Mild|Slight|Fatigue)/i.test(clean) || /scleral\s+jaundice/i.test(clean)) {
      recordMatch('jaundice', 'Jaundice Status', 'mild_fatigue', '');
    } else if (/Jaundice[:\s]*No/i.test(clean)) {
      recordMatch('jaundice', 'Jaundice Status', 'no', '');
    }

    // 17. Patient Demographics: Age & Gender
    const ageMatch = clean.match(/\bAge[:\s]*([0-9]{1,3})\b/i);
    if (ageMatch) {
      const val = parseInt(ageMatch[1], 10);
      if (val >= 18 && val <= 110) {
        recordMatch('age', 'Patient Age', val, 'yrs');
      }
    }

    const genderMatch = clean.match(/\b(?:Gender|Sex)[:\s]*(Male|Female|M|F)\b/i);
    if (genderMatch) {
      const g = genderMatch[1].toLowerCase().startsWith('m') ? 'male' : 'female';
      recordMatch('gender', 'Gender', g, '');
    }

    // 18. Height, Weight & BMI
    const heightMatch = clean.match(/\bHeight[:\s]*([0-9]{2,3}(?:\.[0-9]+)?)\s*(?:cm)?\b/i);
    if (heightMatch) {
      recordMatch('height', 'Height', Math.round(parseFloat(heightMatch[1])), 'cm');
    }

    const weightMatch = clean.match(/\bWeight[:\s]*([0-9]{2,3}(?:\.[0-9]+)?)\s*(?:kg)?\b/i);
    if (weightMatch) {
      recordMatch('weight', 'Weight', Math.round(parseFloat(weightMatch[1])), 'kg');
    }

    const bmiMatch = clean.match(/\bBMI(?:\s*\(kg\/m2\))?[:\s]*([0-9]{1,2}(?:\.[0-9]+)?)\b/i);
    if (bmiMatch) {
      recordMatch('bmi', 'Body Mass Index', parseFloat(parseFloat(bmiMatch[1]).toFixed(1)), 'kg/m²');
    } else if (extracted.height && extracted.weight) {
      const hM = extracted.height / 100;
      extracted.bmi = parseFloat((extracted.weight / (hM * hM)).toFixed(1));
    }

    // 19. Lifestyle: Smoking, Alcohol, Activity
    if (/Smoking(?:\s+History)?[:\s]*(?:Current|Smoker|Yes)/i.test(clean)) {
      recordMatch('smoking', 'Smoking Status', 'current', '');
    } else if (/Smoking(?:\s+History)?[:\s]*(?:Former|Ex-Smoker)/i.test(clean)) {
      recordMatch('smoking', 'Smoking Status', 'former', '');
    } else if (/Smoking(?:\s+History)?[:\s]*(?:Never|No|Non-Smoker)/i.test(clean)) {
      recordMatch('smoking', 'Smoking Status', 'never', '');
    }

    if (/Alcohol(?:\s+Intake|\s+Consumption)?[:\s]*(?:Regular|Heavy)/i.test(clean)) {
      recordMatch('alcohol', 'Alcohol Intake', 'regular', '');
    } else if (/Alcohol(?:\s+Intake|\s+Consumption)?[:\s]*(?:Occasional|Social)/i.test(clean)) {
      recordMatch('alcohol', 'Alcohol Intake', 'occasional', '');
    } else if (/Alcohol(?:\s+Intake|\s+Consumption)?[:\s]*(?:None|No|Nil)/i.test(clean)) {
      recordMatch('alcohol', 'Alcohol Intake', 'none', '');
    }

    if (/Physical\s+Activity[:\s]*Active/i.test(clean)) {
      recordMatch('activity', 'Activity Level', 'active', '');
    } else if (/Physical\s+Activity[:\s]*Moderate/i.test(clean)) {
      recordMatch('activity', 'Activity Level', 'moderate', '');
    } else if (/Physical\s+Activity[:\s]*Sedentary/i.test(clean)) {
      recordMatch('activity', 'Activity Level', 'sedentary', '');
    }

    // 20. Family History & Diabetes status
    if (/Family\s+History(?:\s+of\s+CAD)?[:\s]*(?:Yes|Positive|Present)/i.test(clean)) {
      recordMatch('familyHistory', 'Family History', 'yes', '');
    } else if (/Family\s+History[:\s]*(?:No|Negative|Absent)/i.test(clean)) {
      recordMatch('familyHistory', 'Family History', 'no', '');
    }

    if (/Has\s+Diabetes[:\s]*Yes/i.test(clean) || /Known\s+History[:\s]*.*Diabetes/i.test(clean)) {
      recordMatch('hasDiabetes', 'Diabetes History', 'yes', '');
    }

    return { extracted, matches };
  },

  /**
   * High-level entry point to process an uploaded File object
   * @param {File} file - Uploaded File from input or drag-and-drop
   * @returns {Promise<Object>} Validated extraction response from Flask
   */
  async processFile(file) {
    if (!window.HealthAPI || typeof window.HealthAPI.extractReport !== 'function') {
      throw new Error('The report extraction service is unavailable. Start the Flask server and try again.');
    }
    return window.HealthAPI.extractReport(file, window.App.currentCondition);
  }
};
window.ReportParser = ReportParser;
