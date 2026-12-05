/**
 * General adult reference context used beside the app's demonstration points.
 * These references are not diagnostic thresholds and may not apply to every person.
 */
const HEALTH_REFERENCE_SOURCES = {
  ahaBp: {
    label: 'AHA/ACC 2025 blood pressure guidance',
    url: 'https://professional.heart.org/en/science-news/2025-high-blood-pressure-guideline/top-things-to-know'
  },
  ahaCholesterol: {
    label: 'American Heart Association: cholesterol and lipids',
    url: 'https://www.heart.org/en/health-topics/cholesterol/your-complete-guide-to-understanding-cholesterol-and-lipids'
  },
  ahaChestPain: {
    label: 'American Heart Association: heart attack warning signs',
    url: 'https://www.heart.org/en/health-topics/heart-attack/warning-signs-of-a-heart-attack'
  },
  niddkDiabetes: {
    label: 'NIDDK: diabetes tests and diagnosis',
    url: 'https://www.niddk.nih.gov/health-information/diabetes/overview/tests-diagnosis'
  },
  cdcBmi: {
    label: 'CDC: adult BMI categories',
    url: 'https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html'
  },
  cdcActivity: {
    label: 'CDC: adult activity guidance',
    url: 'https://www.cdc.gov/physical-activity-basics/guidelines/adults.html'
  },
  cdcSleep: {
    label: 'CDC: recommended sleep by age',
    url: 'https://www.cdc.gov/sleep/about/index.html'
  },
  ahaSodium: {
    label: 'American Heart Association: sodium guidance',
    url: 'https://www.heart.org/en/healthy-living/healthy-eating/eat-smart/sodium/how-much-sodium-should-i-eat-per-day'
  },
  medlineLabs: {
    label: 'MedlinePlus: understanding lab reference ranges',
    url: 'https://medlineplus.gov/lab-tests/how-to-understand-your-lab-results/'
  },
  medlinePulse: {
    label: 'MedlinePlus: resting heart rate',
    url: 'https://medlineplus.gov/ency/article/007855.htm'
  },
  medlineCreatinine: {
    label: 'MedlinePlus: creatinine test',
    url: 'https://medlineplus.gov/lab-tests/creatinine-test/'
  },
  medlineBun: {
    label: 'MedlinePlus: BUN test',
    url: 'https://medlineplus.gov/ency/article/003474.htm'
  },
  niddkAlbumin: {
    label: 'NIDDK: urine albumin and UACR',
    url: 'https://www.niddk.nih.gov/health-information/kidney-disease/chronic-kidney-disease-ckd/tests-diagnosis/albuminuria-albumin-urine'
  },
  medlineBilirubin: {
    label: 'MedlinePlus: bilirubin blood test',
    url: 'https://medlineplus.gov/lab-tests/bilirubin-blood-test/'
  },
  medlineAlt: {
    label: 'MedlinePlus: ALT blood test',
    url: 'https://medlineplus.gov/lab-tests/alt-blood-test/'
  },
  strokeSigns: {
    label: 'American Stroke Association: B.E. F.A.S.T. signs',
    url: 'https://www.stroke.org/en/about-stroke/stroke-symptoms'
  },
  strokeRisks: {
    label: 'American Stroke Association: stroke risk factors',
    url: 'https://www.stroke.org/en/stroke-facts'
  }
};

window.HealthReferenceGuides = {
  heart: {
    bloodpressure: {
      inputIds: ['systolic', 'diastolic'],
      text: 'Common adult categories: normal is below 120/80; elevated is systolic 120–129 with diastolic below 80; stage 1 is 130–139 or 80–89; stage 2 is 140 or higher or 90 or higher. Diagnosis uses properly repeated readings.',
      source: HEALTH_REFERENCE_SOURCES.ahaBp
    },
    serumcholesterol: {
      inputIds: ['cholesterol'],
      text: 'Below 200 mg/dL is often described as desirable for total cholesterol, but it is not a personal treatment target. LDL, HDL, triglycerides, and other factors matter.',
      source: HEALTH_REFERENCE_SOURCES.ahaCholesterol
    },
    chestpainpattern: {
      inputIds: ['chestPain'],
      text: 'There is no standard point value for a chest-pain pattern. New or severe chest discomfort, shortness of breath, or related warning signs may need emergency care.',
      source: HEALTH_REFERENCE_SOURCES.ahaChestPain
    },
    ecgstdepression: {
      inputIds: ['stDepression'],
      text: 'This app’s ECG points are not a clinical ECG interpretation. ST changes need the full tracing, leads, symptoms, and clinician review.'
    },
    cardiachistorysmoking: {
      inputIds: ['exerciseAngina', 'smoking', 'familyHistory'],
      text: 'These are history and habit categories, not lab values with a normal range. The app combines three answers into one point contribution.'
    },
    smokinghabit: {
      inputIds: ['smoking'],
      text: 'Smoking status has no numeric reference range. The form records a broad category, not the amount or duration of tobacco exposure.'
    },
    exerciseangina: {
      inputIds: ['exerciseAngina'],
      text: 'There is no numeric reference range for this symptom question. New or severe chest discomfort during activity needs prompt medical attention.',
      source: HEALTH_REFERENCE_SOURCES.ahaChestPain
    },
    familyhistory: {
      inputIds: ['familyHistory'],
      text: 'Family history is a yes/no context factor, not a lab value with a normal range.'
    },
    agefactor: {
      inputIds: ['age'],
      text: 'Age has no “normal” target value. It is one factor clinicians consider alongside other information.'
    }
  },
  diabetes: {
    fastingbloodsugar: {
      inputIds: ['glucose'],
      text: 'For a laboratory fasting plasma glucose test: below 100 mg/dL is below the prediabetes range; 100–125 is the prediabetes range; 126 or higher may meet a diabetes threshold and usually needs confirmation.',
      source: HEALTH_REFERENCE_SOURCES.niddkDiabetes
    },
    hba1cglycation: {
      inputIds: ['hba1c'],
      text: 'For laboratory A1C: below 5.7% is below the prediabetes range; 5.7–6.4% is the prediabetes range; 6.5% or higher may meet a diabetes threshold and usually needs confirmation.',
      source: HEALTH_REFERENCE_SOURCES.niddkDiabetes
    },
    bodymassindexbmi: {
      inputIds: ['bmi', 'height', 'weight'],
      text: 'For adults, BMI 18.5 to below 25 is the healthy-weight category, 25 to below 30 is overweight, and 30 or higher is obesity. BMI is a screening measure, not a diagnosis.',
      source: HEALTH_REFERENCE_SOURCES.cdcBmi
    },
    polyuriaandpolydipsiasigns: {
      inputIds: ['symptoms'],
      text: 'Thirst and frequent urination do not have a point-based clinical standard. Symptoms alone cannot diagnose diabetes; blood testing is used.',
      source: HEALTH_REFERENCE_SOURCES.niddkDiabetes
    },
    geneticsandsedentaryroutine: {
      inputIds: ['activity', 'familyHistory'],
      text: 'The form records activity by broad category, not minutes. General adult guidance recommends at least 150 minutes of moderate activity weekly; family history has no numeric range.',
      source: HEALTH_REFERENCE_SOURCES.cdcActivity
    },
    familyhistory: {
      inputIds: ['familyHistory'],
      text: 'Family history is a yes/no context factor, not a lab value with a normal range.'
    }
  },
  hypertension: {
    systolicbloodpressure: {
      inputIds: ['systolic'],
      text: 'Adult categories use both readings: normal is below 120 and below 80; elevated is systolic 120–129 with diastolic below 80; stage 1 is 130–139 or 80–89; stage 2 is 140 or higher or 90 or higher.',
      source: HEALTH_REFERENCE_SOURCES.ahaBp
    },
    diastolicbloodpressure: {
      inputIds: ['diastolic'],
      text: 'Adult categories use both readings: normal is below 120 and below 80; elevated is systolic 120–129 with diastolic below 80; stage 1 is 130–139 or 80–89; stage 2 is 140 or higher or 90 or higher.',
      source: HEALTH_REFERENCE_SOURCES.ahaBp
    },
    dietarysodiumintake: {
      inputIds: ['saltIntake'],
      text: 'The form records a low/moderate/high preference, not measured sodium. AHA guidance says most adults should stay below 2,300 mg sodium per day; individual advice can differ.',
      source: HEALTH_REFERENCE_SOURCES.ahaSodium
    },
    stressandsleepdeficit: {
      inputIds: ['stress', 'sleepHours'],
      text: 'For adults aged 18–60, CDC recommends at least 7 hours of sleep. The stress category has no single numeric clinical cutoff.',
      source: HEALTH_REFERENCE_SOURCES.cdcSleep
    },
    pulseandfamilytrait: {
      inputIds: ['heartRate', 'familyHistory'],
      text: 'Many adults have a resting pulse of 60–100 beats per minute, but fitness, medicines, and health affect what is typical. Family history has no numeric range.',
      source: HEALTH_REFERENCE_SOURCES.medlinePulse
    },
    restingpulserate: {
      inputIds: ['heartRate'],
      text: 'Many adults have a resting pulse of 60–100 beats per minute, but fitness, medicines, and health affect what is typical.',
      source: HEALTH_REFERENCE_SOURCES.medlinePulse
    },
    sleepduration: {
      inputIds: ['sleepHours'],
      text: 'For adults aged 18–60, CDC recommends at least 7 hours of sleep per night.',
      source: HEALTH_REFERENCE_SOURCES.cdcSleep
    },
    stresslevel: {
      inputIds: ['stress'],
      text: 'This is a self-reported category and has no single numeric clinical reference range.'
    },
    familyhistory: {
      inputIds: ['familyHistory'],
      text: 'Family history is a yes/no context factor, not a lab value with a normal range.'
    }
  },
  stroke: {
    ageriskfactor: {
      inputIds: ['age'],
      text: 'Age has no normal-range target; increasing age is one of several stroke risk factors and should be considered with the full history.',
      source: HEALTH_REFERENCE_SOURCES.strokeRisks
    },
    hypertensionhistory: {
      inputIds: ['hypertension'],
      text: 'This is a yes/no history question, not a blood-pressure measurement. The app does not verify a diagnosis or current readings.',
      source: HEALTH_REFERENCE_SOURCES.ahaBp
    },
    cardiacarrhythmiacad: {
      inputIds: ['heartDisease'],
      text: 'This is a yes/no history category, not a numeric range. Prior heart and rhythm conditions need individual clinical interpretation.',
      source: HEALTH_REFERENCE_SOURCES.strokeRisks
    },
    serumglucose: {
      inputIds: ['avgGlucose'],
      text: 'This form does not record fasting status, so fasting diagnostic cutoffs cannot be applied to this value. A diagnosis uses appropriate laboratory testing.',
      source: HEALTH_REFERENCE_SOURCES.niddkDiabetes
    },
    smokingbmi: {
      inputIds: ['smoking', 'bmi'],
      text: 'Adult BMI categories are 18.5 to below 25, 25 to below 30, and 30 or higher; BMI is a screening measure. Smoking status has no numeric “normal” value.',
      source: HEALTH_REFERENCE_SOURCES.cdcBmi
    },
    bodymassindex: {
      inputIds: ['bmi'],
      text: 'For adults, BMI 18.5 to below 25 is the healthy-weight category, 25 to below 30 is overweight, and 30 or higher is obesity. BMI is a screening measure, not a diagnosis.',
      source: HEALTH_REFERENCE_SOURCES.cdcBmi
    },
    smokingstatus: {
      inputIds: ['smoking'],
      text: 'Smoking status has no numeric reference range. This broad category does not measure the amount or duration of tobacco exposure.',
      source: HEALTH_REFERENCE_SOURCES.strokeRisks
    },
    neurologicalwarningsignstia: {
      inputIds: ['numbness'],
      text: 'There is no point threshold for sudden neurologic symptoms. Sudden weakness, numbness, speech or vision changes can be an emergency; contact local emergency services immediately.',
      source: HEALTH_REFERENCE_SOURCES.strokeSigns
    }
  },
  kidney: {
    serumcreatinine: {
      inputIds: ['creatinine'],
      text: 'Creatinine reference ranges vary with the person and laboratory; a result alone cannot establish kidney health. Clinicians may also use eGFR and urine albumin testing.',
      source: HEALTH_REFERENCE_SOURCES.medlineCreatinine
    },
    bloodureanitrogenbun: {
      inputIds: ['bun'],
      text: 'A common adult reference is about 6–20 mg/dL, but laboratories vary. Hydration, diet, medicines, age, and other factors can affect BUN.',
      source: HEALTH_REFERENCE_SOURCES.medlineBun
    },
    urineproteinleakage: {
      inputIds: ['albumin'],
      text: 'A commonly used urine albumin-to-creatinine ratio (UACR) below 30 mg/g is not elevated. This form’s dipstick-style categories cannot be converted to UACR.',
      source: HEALTH_REFERENCE_SOURCES.niddkAlbumin
    },
    systolicglomerularpressure: {
      inputIds: ['systolic'],
      text: 'Adult blood-pressure categories use both readings: normal is below 120 and below 80; stage 1 is 130–139 or 80–89; stage 2 is 140 or higher or 90 or higher.',
      source: HEALTH_REFERENCE_SOURCES.ahaBp
    },
    peripheraledemaanddiabetes: {
      inputIds: ['edema', 'hasDiabetes'],
      text: 'Swelling and diabetes history have no shared numeric reference range. They are separate observations and do not measure kidney function.',
      source: HEALTH_REFERENCE_SOURCES.niddkAlbumin
    },
    peripheraledema: {
      inputIds: ['edema'],
      text: 'This is a symptom category, not a numeric kidney-function reference. Swelling can have several causes and needs clinical context.'
    },
    diabeteshistory: {
      inputIds: ['hasDiabetes'],
      text: 'This yes/no history question does not measure kidney function. Kidney assessment uses appropriate blood and urine tests.'
    }
  },
  liver: {
    totalbilirubin: {
      inputIds: ['totalBilirubin'],
      text: 'Bilirubin reference ranges vary by laboratory and person. Compare with the interval printed on the lab report and consider the rest of the liver panel.',
      source: HEALTH_REFERENCE_SOURCES.medlineBilirubin
    },
    directbilirubin: {
      inputIds: ['directBilirubin'],
      text: 'Direct bilirubin reference ranges vary by laboratory and person. Compare with the interval printed on the lab report and consider the rest of the liver panel.',
      source: HEALTH_REFERENCE_SOURCES.medlineBilirubin
    },
    altasttransaminases: {
      inputIds: ['alt', 'ast'],
      text: 'ALT and AST reference ranges vary by laboratory and person. They are interpreted together with other tests and symptoms; one value does not measure the amount of liver damage.',
      source: HEALTH_REFERENCE_SOURCES.medlineAlt
    },
    alcoholexposure: {
      inputIds: ['alcohol'],
      text: 'These are broad form categories, not measured standard drinks or a clinical drinking assessment. No point value is a medical standard.'
    },
    hepaticsymptomsjaundice: {
      inputIds: ['jaundice'],
      text: 'Symptoms do not have a numeric “normal” point value. Yellowing of the eyes or skin should be discussed promptly with a healthcare professional.',
      source: HEALTH_REFERENCE_SOURCES.medlineBilirubin
    }
  }
};
