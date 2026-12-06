#Hello this is a  🩺 HealthPulse AI: Disease Risk Prediction & Health Analysis System

An end-to-end Machine Learning and Web Application designed for college **Project-Based Learning (PBL)**.
 The system allows users to select a specific health problem, input clinical biometrics, receive an estimated risk score using a trained **Scikit-Learn** model, and review data visualizations, rule-based health guidance, and plain-English explanations.

---

## 📌 Complete PBL Workflow Implemented

```text
[Generated Synthetic Demonstration Datasets]
        ↓
[Data Cleaning & Analysis (Pandas, NumPy)]
        ↓
[ML Training & Evaluation (Scikit-Learn: Logistic Regression, CART, Random Forest)]
        ↓
[Model Persistence (joblib)] & [Visualizations (Matplotlib)]
        ↓
[Flask Backend (Python REST API + SQLite Database)]
        ↓
[Interactive Responsive Frontend (HTML5, CSS3, Vanilla JS, Chart.js)]
        ↓
[Rule-Based Explanation & Action-Plan Layer]
```

Assessment form readings are optional: users can submit known values without
having every measurement available. The Flask model estimates omitted model
inputs from the matching training data and identifies those estimates in the
results. At least one value must be supplied. If Flask is unavailable, local
demonstration rules require all fields rather than silently inventing missing
readings.

---

## 📁 Project Architecture & File Breakdown

```text
health-risk-prediction/
│
├── app.py                      # Flask Backend Server (REST API + static file hosting)
├── train_models.py             # ML Training & Evaluation Pipeline (Scikit-Learn)
├── generate_datasets.py        # Dataset Ingestion & Generation Script
├── database.py                 # SQLite Database Manager (predictions.db)
├── test_system.py              # Automated Unit & Integration Test Suite
│
├── data/                       # Cleaned CSV Datasets
│   ├── heart_disease.csv
│   ├── diabetes.csv
│   ├── hypertension.csv
│   ├── stroke.csv
│   ├── kidney.csv
│   └── liver.csv
│
├── saved_models/               # Persisted Trained Model Packages (.joblib)
│   ├── heart_model.joblib
│   ├── diabetes_model.joblib
│   ├── hypertension_model.joblib
│   ├── stroke_model.joblib
│   ├── kidney_model.joblib
│   ├── liver_model.joblib
│   └── metrics_summary.json
│
├── visualizations/             # Generated Matplotlib Plots for Viva/Reports
│   ├── heart_comparison.png
│   ├── heart_confusion_matrix.png
│   ├── diabetes_comparison.png
│   ├── diabetes_confusion_matrix.png
│   └── ...
│
├── index.html                  # Single-Page Application (SPA) User Interface
├── css/
│   └── styles.css              # Responsive mobile layouts, visible keyboard focus, and print styles
└── js/
    ├── conditions.js           # 6 Health condition catalogs & field schemas
    ├── rules.js                # Educational rule-based estimates and guidance
    ├── charts.js               # Point profile, ranked inputs, reference guide, and history trend chart
    ├── reference-guides.js     # General health-reference context and source links for result factors
    ├── api.js                  # Frontend client connecting to Flask /api/predict
    └── app.js                  # Dynamic UI controller, presets, and live calculators
```

---

## 🚀 How to Run the Complete Project

### 1. Install Python dependencies
Open PowerShell in `c:\Users\hp\Downloads\health-risk-prediction` and run:
```powershell
python -m pip install -r requirements.txt
```

### 2. Launch the Flask Backend
In the same project folder, start Flask:
```powershell
python app.py
```
Output:
```text
[+] Loaded Scikit-Learn package for: heart
[+] Loaded Scikit-Learn package for: diabetes
[+] Loaded Scikit-Learn package for: hypertension
[+] Loaded Scikit-Learn package for: stroke
[+] Loaded Scikit-Learn package for: kidney
[+] Loaded Scikit-Learn package for: liver
[+] HealthPulse AI Flask Backend starting on port 5000
[+] Access Web Application at: http://127.0.0.1:5000
```

### 3. View the Website
Keep the Flask terminal running, then open your browser and navigate to:
👉 **[http://127.0.0.1:5000](http://127.0.0.1:5000)**

*(The frontend will automatically connect to the live Flask backend and display `Flask API: Live (Scikit-Learn)`).*
Do not open `index.html` directly from File Explorer: the demo UI may load, but API-backed features such as predictions, report extraction, and assessment history require the Flask server to be running.

If the header says **Flask connected · restart required**, the server process was started with an older version of the project. Stop that Flask process and run `python app.py` again from this project folder; the current backend advertises support for estimating omitted assessment inputs.

### Optional: Enable medical report extraction

UTF-8 text reports and text-based PDFs are checked against selectable source text. JPG, PNG, and scanned PDFs are sent to Gemini vision, which transcribes the document and extracts values in one request. For those visual documents, the backend requires each evidence quote and value to appear in Gemini's transcription and checks the field association, ranges, confidence, and select wording. This is not independent OCR verification: compare each displayed value and evidence quote against the original, especially for blurry or handwritten reports. The app will not auto-submit an assessment. Unrelated documents are rejected, and only fields for the selected condition are considered. Without a key, extraction returns a clear configuration message; other app features continue to work. The local page includes **Configure scanner key**: a key entered there is sent to the Flask service on this computer and held in server memory until Flask restarts. It is not written to browser storage or project files. Clearing the entered key returns to the environment setting, if present.

1. Create a Gemini API key in Google AI Studio.
2. Either enter it in **Configure scanner key** after opening the app, or set it in the environment of the same terminal used to start Flask for a persistent configuration:
   ```powershell
   $env:GEMINI_API_KEY = "your-key"
   python app.py
   ```
3. Optionally choose another supported Gemini model with `GEMINI_MODEL` (default: `gemini-2.5-flash`). Flask serves the app on loopback (`127.0.0.1`) for local use. When deployed, set `GEMINI_API_KEY` in the host's private environment-variable settings; same-origin browser requests use the deployed Flask host. Never expose the key to site visitors or allow browser JavaScript to configure a shared production key.

Do not commit the key or place it in frontend JavaScript. Uploaded documents are transmitted to Google for processing, so upload only documents you are authorized to share and remove identifiers when possible. Extraction is a review aid: detected fields are limited to the selected assessment, uncertain or out-of-range values are omitted, and the app never submits an assessment automatically. A publicly deployed instance should add request-rate limits and abuse protection to guard the provider quota. Built-in sample reports are local demonstrations and do not call Gemini.

### Assessment history and storage

- The browser history table is stored in `localStorage` and shows up to 20 recent browser entries. Direct localhost use also stores linked assessment records in `predictions.db`; requests served on a public host are not persisted in the server database because visitors do not have separate authenticated accounts.
- **Clear All** clears both stores. Deleting a newer linked browser entry also deletes its SQLite row; older browser entries without a server link are removed from SQLite when you use **Clear All**.
- **Export Browser JSON** exports only the browser list, not the SQLite database. Keep the project on a trusted computer because the local SQLite file contains assessment readings.

### Clinical summary PDF and comorbidity watch

- After an assessment, choose **Print / Save PDF** and select **Save as PDF** in the browser’s print dialog to create a consultation summary. It includes the entered readings, score meter, input point ranking with a plain-language explanation, the shown action plan, doctor questions, and an educational disclaimer. Identifiers are not requested or added by default. The report states that inputs are not independently verified.
- The Comorbidity Watch explains health areas that can share risk factors and can open a separate screening form. It does **not** calculate or claim a validated cross-condition risk score; only matching fields with the same meaning are carried into the separate form.
- The What-If panel edits a temporary copy of supported assessment inputs, recalculates local demo rules, and shows which factor points changed. It is not a population statistic, trained-model counterfactual, or forecast of treatment effects.

---

## 🔬 Machine Learning Evaluation Summary

For each condition, the pipeline reserves a stratified 20% holdout set for final reporting. It selects among Logistic Regression, Decision Tree, and Random Forest using stratified cross-validation on the other 80%: mean F1 is the primary criterion, with mean recall as a tie-breaker. Scaling is fitted inside each validation fold. The holdout set is not used to select the model.

The checked-in packages were generated with this selection rule. With dependencies installed, run `python train_models.py` to repeat training and replace the saved model packages, metric summary, and confusion matrices. The reported holdout metrics below are for the selected models; the holdout split is kept out of the model-selection process.

| Condition | Selected inference model | Accuracy | Precision | Recall | F1-Score |
| :--- | :--- | :---: | :---: | :---: | :---: |
| ❤️ **Heart Disease** | Logistic Regression | **80.00%** | **76.19%** | **59.26%** | **66.67%** |
| 🩸 **Type-2 Diabetes** | Logistic Regression | **92.08%** | **55.56%** | **25.00%** | **34.48%** |
| ⚡ **Hypertension** | Decision Tree | **86.67%** | **50.00%** | **6.25%** | **11.11%** |
| 🧠 **Stroke Risk** | Logistic Regression | **81.25%** | **64.71%** | **40.00%** | **49.44%** |
| 🩺 **Kidney Disease** | Logistic Regression | **89.58%** | **82.61%** | **69.09%** | **75.25%** |
| 🧪 **Liver Disease** | Logistic Regression | **90.83%** | **85.19%** | **56.10%** | **67.65%** |

The checked-in datasets are generated synthetic demonstrations based on chosen statistical distributions, not patient cohorts or the named source datasets. These holdout metrics are not clinical validation. Hypertension recall is 6.25% and diabetes recall is 25.00% on this split, so these models miss many positive cases and are not suitable for diagnosis or clinical screening. Comparison charts and confusion matrices are saved in `visualizations/`.

---

## 🧪 Run Automated Tests

Run the current unit and integration suite with:
```powershell
python test_system.py
```
`test_system.py` currently defines 34 test methods, including checks that the loaded models can estimate omitted inputs for all six conditions and that public-host requests do not save or expose server history. Test results depend on the installed dependencies and available model files; run the command above to see the current result.

---

## 🎓 College Viva Presentation Highlights

1. **Why Scikit-Learn instead of Deep Learning?**
   - Health screening on tabular clinical data requires interpretability and feature importance.
   - Tree ensembles (Random Forest) and generalized linear models (Logistic Regression) are useful candidate models for tabular data. Their performance and risk of overfitting still need to be measured on appropriate validation data; neither model family guarantees generalization.
2. **Explainable AI (XAI):**
   - The system does not act as a "black box": feature weights are extracted and visualized as horizontal impact bars.
   - The explanation layer translates demo scores into plain-language context and rule-based guidance.
   
3. **Database Architecture:**
   - SQLite (`predictions.db`) provides lightweight, zero-configuration local ACID persistence for patient history.
