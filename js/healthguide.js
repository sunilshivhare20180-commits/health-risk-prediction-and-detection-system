// General education only; symptoms and risk factors are not diagnostic.

window.HealthGuideData = [
  {
    id: 'heart',
    icon: '❤️',
    name: 'Heart health',
    color: '#ef4444',
    tagline: 'Learn about the heart and signs that need attention.',
    overview: 'Heart disease includes several problems that affect the heart or its blood vessels. Some people have few or no symptoms until a problem becomes serious. Symptoms and health details alone cannot confirm or rule out heart disease.',
    warningSigns: [
      { icon: '⚠️', text: 'New or recurring chest pressure, tightness, pain, or discomfort, especially with activity' },
      { icon: '⚠️', text: 'Shortness of breath or unusual fatigue during activities that were previously manageable' },
      { icon: '⚠️', text: 'A heartbeat that feels unusually fast or uneven, faintness, or ongoing swelling; these symptoms can have many causes' },
      { icon: '⚠️', text: 'Symptoms may differ between people and may be less typical; absence of symptoms does not rule out disease' }
    ],
    dangerSigns: [
      { icon: '🚨', text: 'Possible heart attack: chest discomfort that lasts more than a few minutes or returns, with or without pain in an arm, back, neck, jaw, or stomach' },
      { icon: '🚨', text: 'Chest discomfort with shortness of breath, cold sweat, nausea, or lightheadedness' },
      { icon: '🚨', text: 'Sudden severe breathing difficulty, collapse, or loss of consciousness' },
      { icon: '🚨', text: 'Call your local emergency number for possible heart-attack symptoms; do not drive yourself.' }
    ],
    riskFactors: [
      { icon: '🔴', label: 'High Blood Pressure', desc: 'Persistent high blood pressure can strain the heart and blood vessels.' },
      { icon: '🔴', label: 'Smoking', desc: 'Smoking harms blood vessels and is linked with a higher chance of heart and blood vessel problems.' },
      { icon: '🔴', label: 'Diet and activity patterns', desc: 'Diet quality and physical activity can affect heart and blood vessel health over time; they are not the only factors.' },
      { icon: '🔴', label: 'Family history', desc: 'Close relatives’ history may be relevant, but it does not determine an individual outcome.' },
      { icon: '🔴', label: 'Other health and social factors', desc: 'Age, diabetes, kidney disease, medicines, and access to care can also matter.' }
    ],
    keyFacts: [
      'Feeling well and being able to exercise do not rule out heart or blood-vessel disease.',
      'Coronary artery disease, heart rhythm problems, and heart failure are different conditions and may have different symptoms and tests.',
      'Heart-related discomfort may feel like pressure, squeezing, heaviness, or pain; symptoms can also occur outside the chest.',
      'A resting pulse in a commonly cited adult range does not by itself establish that the heart is healthy.',
      'Healthcare professionals consider symptoms, medical history, an examination, and appropriate tests together.',
      'Blood pressure and cholesterol are only some of the factors that affect heart and blood vessel health.'
    ],
    practicalAdvice: [
      { title: 'For new symptoms', text: 'Note when they began, what you were doing, how long they lasted, and whether they returned. Share this with a healthcare professional; do not use an app score to decide whether chest symptoms are safe.' },
      { title: 'For a routine check-up', text: 'Ask about your overall chance of heart and blood vessel problems, including blood pressure, cholesterol, diabetes, medicines, and family history. Which tests are appropriate depends on your situation.' },
      { title: 'For everyday health', text: 'If you want to change activity, diet, or tobacco use, choose a safe, sustainable plan with support from a healthcare professional when needed. Do not start or stop prescribed medicine based on this guide.' }
    ],
    whenToSeeDoctor: 'Arrange medical advice for new, recurring, or worsening chest discomfort, breathlessness, fainting, or unexplained swelling. For possible heart-attack symptoms, call your local emergency number immediately.',
    sources: [
      { label: 'American Heart Association: Heart attack warning signs', url: 'https://www.heart.org/en/health-topics/heart-attack/warning-signs-of-a-heart-attack' }
    ]
  },

  {
    id: 'diabetes',
    icon: '🩸',
    name: 'Blood sugar and type 2 diabetes',
    color: '#f59e0b',
    tagline: 'Learn about blood sugar, possible symptoms, and testing.',
    overview: 'Type 2 diabetes affects how the body uses insulin to control blood sugar (glucose). Some people have no noticeable symptoms. Symptoms alone cannot diagnose or rule out diabetes; diagnosis uses blood tests and a healthcare professional’s assessment.',
    warningSigns: [
      { icon: '⚠️', text: 'Increased thirst or urination, unexplained weight loss, fatigue, or blurry vision' },
      { icon: '⚠️', text: 'Cuts or infections that seem slow to heal, or tingling in the hands or feet' },
      { icon: '⚠️', text: 'These symptoms are not specific to diabetes; seek advice if they persist or concern you' }
    ],
    dangerSigns: [
      { icon: '🚨', text: 'Severe confusion, seizure, fainting, or inability to wake someone with diabetes' },
      { icon: '🚨', text: 'Vomiting, abdominal pain, deep or difficult breathing, or confusion in someone with diabetes can signal a medical emergency' },
      { icon: '🚨', text: 'Call your local emergency number for severe symptoms; do not wait for an online result.' }
    ],
    riskFactors: [
      { icon: '🔴', label: 'Family history', desc: 'Having a close relative with type 2 diabetes can be relevant, but does not determine whether someone will develop it.' },
      { icon: '🔴', label: 'Health and life circumstances', desc: 'Age, activity, body composition, some health conditions, medicines, and social factors may influence risk.' },
      { icon: '🔴', label: 'Food and activity patterns', desc: 'These are among many factors; diabetes is not simply caused by eating one food or making one choice.' }
    ],
    keyFacts: [
      'In type 2 diabetes, the body does not use insulin effectively and may not make enough insulin to keep blood glucose in a healthy range.',
      'A person may have type 2 diabetes without noticing symptoms.',
      'Thirst, frequent urination, fatigue, or blurry vision can have causes other than diabetes.',
      'Diagnosis uses appropriate blood tests interpreted in context; this app cannot diagnose diabetes.',
      'Management is individual. Do not change medicines or treatment based on this guide.'
    ],
    practicalAdvice: [
      { title: 'If you notice possible symptoms', text: 'Contact a healthcare professional to discuss whether testing is appropriate, particularly if symptoms persist or worsen. Symptoms alone cannot establish diabetes.' },
      { title: 'If you check glucose at home', text: 'Record the value, date and time, and whether it was before or after eating. Home meter readings are not a substitute for tests used to diagnose diabetes or review by a healthcare professional.' },
      { title: 'If you already have diabetes', text: 'Follow your personal care plan and ask your care team how to respond to unusual readings or illness. Do not change medication doses based on this guide.' }
    ],
    whenToSeeDoctor: 'Contact a healthcare professional about persistent symptoms or questions about diabetes testing. Seek urgent help for severe confusion, fainting, seizures, or difficult breathing.',
    sources: [
      { label: 'NIDDK: Diabetes tests and diagnosis', url: 'https://www.niddk.nih.gov/health-information/diabetes/overview/tests-diagnosis' }
    ]
  },

  {
    id: 'hypertension',
    icon: '🩺',
    name: 'High blood pressure',
    color: '#8b5cf6',
    tagline: 'Learn why blood pressure checks matter.',
    overview: 'High blood pressure means blood pressure readings are repeatedly higher than they should be. It often causes no noticeable symptoms, so how someone feels cannot tell them their blood pressure. A healthcare professional checks properly taken readings over time and considers each person’s situation.',
    keyFacts: [
      'High blood pressure usually cannot be identified by symptoms; measuring it is important.',
      'Persistently high blood pressure can raise the risk of heart, brain, and kidney problems over time.',
      'Headache, dizziness, nosebleeds, or palpitations do not reliably show that blood pressure is high.',
      'One reading is not enough to diagnose high blood pressure; how it is measured and repeat readings matter.',
      'Blood pressure categories and treatment decisions depend on current health guidance and each person’s situation.'
    ],
    warningSigns: [
      { icon: '⚠️', text: 'Most people with high blood pressure do not feel different; routine measurement is the way to detect it.' },
      { icon: '⚠️', text: 'Headache, dizziness, or a nosebleed can have many causes and should not be used to estimate a blood pressure reading.' },
      { icon: '⚠️', text: 'If you have symptoms that are new, persistent, or concerning, contact a healthcare professional.' }
    ],
    dangerSigns: [
      { icon: '🚨', text: 'Sudden face drooping, arm weakness, trouble speaking, or vision/balance loss may be a stroke.' },
      { icon: '🚨', text: 'Chest pain with severe shortness of breath, fainting, or sudden weakness may be an emergency.' },
      { icon: '🚨', text: 'Call your local emergency number for these symptoms; do not wait for a blood pressure reading.' }
    ],
    riskFactors: [
      { icon: '🔴', label: 'Age and family history', desc: 'These can affect risk and cannot be changed.' },
      { icon: '🔴', label: 'Health conditions and medicines', desc: 'Some conditions and medicines can affect blood pressure; discuss concerns with a healthcare professional.' },
      { icon: '🔴', label: 'Lifestyle and environment', desc: 'Diet, activity, tobacco, alcohol, stress, sleep, and access to care may all be relevant.' }
    ],
    practicalAdvice: [
      { title: 'Get a reliable measurement', text: 'Ask a healthcare professional or pharmacist to show you how to use a reliable blood-pressure monitor correctly. One reading can be affected by how it is taken and does not diagnose high blood pressure.' },
      { title: 'Keep a useful record', text: 'If advised to monitor at home, record the readings with their dates, times, and relevant context, and share the record with your healthcare professional.' },
      { title: 'Use medicines as prescribed', text: 'Do not stop or change blood-pressure medicines because you feel well or because of one reading. Ask the prescriber what to do if readings are unexpectedly high or low.' }
    ],
    whenToSeeDoctor: 'Ask a healthcare professional how often to check your blood pressure and how to interpret your readings. Seek emergency help for possible stroke or heart-attack symptoms.',
    sources: [
      { label: 'AHA/ACC: 2025 blood pressure guidance', url: 'https://professional.heart.org/en/science-news/2025-high-blood-pressure-guideline/top-things-to-know' }
    ]
  },

  {
    id: 'stroke',
    icon: '🧠',
    name: 'Stroke',
    color: '#3b82f6',
    tagline: 'Know the warning signs and act immediately.',
    overview: 'A stroke happens when blood flow to part of the brain is blocked or a blood vessel bleeds. Symptoms often begin suddenly. A brief episode with similar symptoms may be a transient ischemic attack (TIA, sometimes called a mini-stroke). Even if symptoms go away, get urgent medical help.',
    keyFacts: [
      'A stroke can result from a blocked blood vessel or bleeding in the brain; both need emergency assessment.',
      'A normal smile or clear speech now does not rule out a stroke or a previous TIA (mini-stroke).',
      'Stroke symptoms can vary. Sudden weakness, numbness, vision trouble, confusion, or balance problems require urgent attention.',
      'Note when symptoms began, if possible, but do not delay calling emergency services to gather information.'
    ],
    warningSigns: [
      { icon: '⚠️', text: 'Sudden weakness or numbness, especially on one side of the body' },
      { icon: '⚠️', text: 'Sudden difficulty speaking, understanding, seeing, walking, or keeping balance' },
      { icon: '⚠️', text: 'A sudden severe headache with no known cause' },
      { icon: '⚠️', text: 'Symptoms that improve or disappear can still be a TIA (mini-stroke) and need urgent medical attention' }
    ],
    dangerSigns: [
      { icon: '🚨', text: 'Use B.E. F.A.S.T.: sudden balance loss, vision changes, face drooping, arm weakness, or speech difficulty.' },
      { icon: '🚨', text: 'Call your local emergency number immediately, even if symptoms improve or stop.' },
      { icon: '🚨', text: 'Do not drive the person yourself or wait to see whether symptoms return.' }
    ],
    riskFactors: [
      { icon: '🔴', label: 'Blood pressure and heart health', desc: 'Hypertension and some heart conditions are among the factors associated with stroke risk.' },
      { icon: '🔴', label: 'Health history', desc: 'Diabetes, prior stroke/TIA, age, and family history can affect risk.' },
      { icon: '🔴', label: 'Lifestyle and access to care', desc: 'Tobacco use and other health and social factors may also be relevant.' }
    ],
    practicalAdvice: [
      { title: 'Act immediately', text: 'For sudden possible stroke symptoms, call your local emergency number now—even if symptoms improve. Do not wait for an appointment or an online assessment.' },
      { title: 'While help is coming', text: 'Note the time symptoms started or when the person was last known well, if you can do so without delaying the call. Follow the emergency operator’s instructions.' },
      { title: 'Do not self-treat', text: 'Do not give food, drink, or medication unless emergency professionals instruct you to. A brief episode that resolves can still need urgent assessment.' }
    ],
    whenToSeeDoctor: 'Call your local emergency number immediately for any possible stroke symptom, even if it resolves.',
    sources: [
      { label: 'American Stroke Association: Stroke symptoms', url: 'https://www.stroke.org/en/about-stroke/stroke-symptoms' },
      { label: 'American Stroke Association: Stroke facts and risk factors', url: 'https://www.stroke.org/en/stroke-facts' }
    ]
  },

  {
    id: 'kidney',
    icon: '🫘',
    name: 'Kidney health',
    color: '#06b6d4',
    tagline: 'Learn about kidney health and testing.',
    overview: 'Chronic kidney disease (CKD) is a long-term problem with how the kidneys work or look. Early kidney disease often has no noticeable symptoms. Healthcare professionals use blood and urine tests, sometimes repeated over time, to check kidney health.',
    keyFacts: [
      'Kidney disease is assessed over time; one unusual test result alone may not mean there is a long-term problem.',
      'Urine appearance, amount, or lack of swelling cannot confirm that kidney function is normal.',
      'Early kidney disease often causes no symptoms; people with certain health conditions may need blood and urine tests.',
      'Blood tests estimate kidney filtration, while urine albumin testing can identify another sign of kidney damage.',
      'An unusual test result can have several explanations and should be reviewed by a healthcare professional.',
      'Do not start, stop, or change medicines or fluid intake based on this guide.'
    ],
    warningSigns: [
      { icon: '⚠️', text: 'Blood in urine, persistent swelling, changes in urination, fatigue, or appetite changes can have many causes' },
      { icon: '⚠️', text: 'Foamy urine may be worth discussing if it persists, but appearance alone does not diagnose kidney disease' },
      { icon: '⚠️', text: 'Some people with kidney disease have no symptoms; testing may be important based on personal risk' }
    ],
    dangerSigns: [
      { icon: '🚨', text: 'Severe difficulty breathing, fainting, new confusion, or inability to urinate needs urgent assessment.' },
      { icon: '🚨', text: 'Severe flank pain with fever or chills may need urgent medical care.' },
      { icon: '🚨', text: 'Call your local emergency number for severe symptoms or rapid deterioration.' }
    ],
    riskFactors: [
      { icon: '🔴', label: 'Diabetes and high blood pressure', desc: 'These are common risk factors for kidney disease.' },
      { icon: '🔴', label: 'Health and family history', desc: 'Heart and blood vessel disease, past kidney injury, and some inherited conditions may matter.' },
      { icon: '🔴', label: 'Medicines and other factors', desc: 'Some medicines can affect kidneys, especially in certain circumstances; ask a healthcare professional or pharmacist about personal risks.' }
    ],
    practicalAdvice: [
      { title: 'Ask whether testing is appropriate', text: 'If you have diabetes, high blood pressure, a previous kidney problem, or a strong family history, ask a healthcare professional whether blood and urine kidney tests are appropriate for you.' },
      { title: 'Bring information to appointments', text: 'Share your health history and a current list of medicines and supplements. Ask how kidney test results compare with earlier results and your overall health.' },
      { title: 'Avoid one-size-fits-all fixes', text: 'Fluid and medicine advice depends on the person and their condition. Do not force extra fluids, restrict fluids, or stop a medicine based on this guide.' }
    ],
    whenToSeeDoctor: 'Discuss kidney testing with a healthcare professional if you have diabetes, high blood pressure, prior kidney problems, or persistent concerning symptoms. Seek urgent care for severe breathing difficulty, fainting, or new confusion.',
    sources: [
      { label: 'NIDDK: Urine albumin and kidney disease', url: 'https://www.niddk.nih.gov/health-information/kidney-disease/chronic-kidney-disease-ckd/tests-diagnosis/albuminuria-albumin-urine' }
    ]
  },

  {
    id: 'liver',
    icon: '🍂',
    name: 'Liver Disease',
    color: '#10b981',
    tagline: 'Learn about liver health and when to seek care.',
    overview: 'The liver performs many functions, including processing nutrients and medicines and making proteins. Liver diseases have different causes and courses, and some can be present without obvious symptoms. A healthcare professional should review symptoms and blood-test results in context.',
    keyFacts: [
      'The liver helps process nutrients and medicines and makes substances the body needs, but liver diseases have many different causes.',
      'Normal-looking skin, urine, or stools do not rule out liver disease.',
      'Many liver conditions have few or no symptoms in early stages.',
      'Liver blood tests do not diagnose a problem by themselves; healthcare professionals review results with symptoms, health history, and sometimes scans or other tests.',
      'Do not stop prescribed medicine or begin supplements based on this guide; some substances can harm the liver.'
    ],
    warningSigns: [
      { icon: '⚠️', text: 'Persistent nausea, fatigue, abdominal discomfort, or unexplained itching can have many causes' },
      { icon: '⚠️', text: 'Yellowing of the skin or eyes, unusually dark urine, or pale stools should be discussed promptly with a healthcare professional' },
      { icon: '⚠️', text: 'Symptoms may be absent in liver disease; risk history and appropriate testing may be relevant' }
    ],
    dangerSigns: [
      { icon: '🚨', text: 'Vomiting blood, black tarry stools, new confusion, or difficulty waking someone needs emergency help.' },
      { icon: '🚨', text: 'Severe abdominal pain or rapidly increasing abdominal swelling needs urgent assessment.' },
      { icon: '🚨', text: 'Call your local emergency number for severe symptoms; jaundice should receive prompt medical assessment.' }
    ],
    riskFactors: [
      { icon: '🔴', label: 'Alcohol and viral hepatitis', desc: 'Alcohol-related disease and hepatitis B or C are among several possible causes.' },
      { icon: '🔴', label: 'Metabolic health', desc: 'Some metabolic conditions are associated with fatty liver disease; this is not a judgment about an individual.' },
      { icon: '🔴', label: 'Medicines and exposures', desc: 'Some medicines, supplements, and harmful substances can affect the liver; discuss specific exposures with a healthcare professional.' },
      { icon: '🔴', label: 'Personal and family history', desc: 'Prior liver disease and some inherited conditions may affect individual risk.' }
    ],
    practicalAdvice: [
      { title: 'Seek timely assessment', text: 'Contact a healthcare professional promptly about yellow skin or eyes, persistent dark urine or pale stools, or ongoing unexplained symptoms. These signs can have different causes and need assessment.' },
      { title: 'Share relevant details', text: 'Bring a list of medicines, products bought without a prescription, supplements, and relevant alcohol or hepatitis exposure history. These details may help a healthcare professional decide what checks are needed.' },
      { title: 'Use medicines safely', text: 'Follow the label and prescription; taking too much of some medicines can be dangerous. Do not stop prescribed treatment or start a “liver cleanse” without professional advice.' }
    ],
    whenToSeeDoctor: 'Arrange prompt medical advice for yellow skin or eyes, persistent unusual urine or stool changes, or ongoing symptoms. Seek emergency help for vomiting blood, black stools, severe abdominal pain, or new confusion.',
    sources: [
      { label: 'MedlinePlus: Bilirubin blood test', url: 'https://medlineplus.gov/lab-tests/bilirubin-blood-test/' },
      { label: 'MedlinePlus: ALT blood test', url: 'https://medlineplus.gov/lab-tests/alt-blood-test/' }
    ]
  }
];
