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

For a non-Vercel HTTPS deployment, set `HEALTHPULSE_SECURE_COOKIES=1` so authentication cookies are marked Secure. Vercel deployments enable Secure cookies automatically.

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

For each condition, the pipeline reserves a stratified 20% holdout set for final reporting. The three candidate classifiers use balanced class weights. Sigmoid probability calibration is fitted within training folds, and a separate class-decision cutoff is selected from out-of-fold training probabilities to maximize F1 (recall breaks ties). This keeps the probability score distinct from the cutoff used to label a model output positive. The holdout set is not used for model selection, calibration, or cutoff selection. The saved metrics include recall, Brier score, and ROC AUC as well as accuracy, precision, and F1.

The pre-existing checked-in model packages and metric table were generated before class weighting and probability calibration were added. They are legacy artifacts and will continue to produce uncalibrated scores until replaced. With dependencies installed, run `python train_models.py` to regenerate the saved packages, metric summary, and confusion matrices, then restart Flask to load the new packages.

The datasets are generated synthetic demonstrations based on chosen statistical distributions, not patient cohorts or the named source datasets. Calibration only describes probabilities against those synthetic data; it does not make the outputs real-world medical probabilities or validate them for diagnosis or screening. Comparison charts and confusion matrices are saved in `visualizations/`.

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

---

# PS01 Addendum — Autonomous Claim-Level Fact-Verification Agent

> **Medical safety:** HealthPulse AI is an educational healthcare-assistance and
> risk-analysis platform. It is **not** a clinical diagnostic tool and does not
> replace licensed professionals. The verification engine is an engineering
> demonstration, **not clinical validation**.

## 1. Project overview
HealthPulse AI is a Flask + SQLite + Scikit-Learn web app that (a) predicts
disease risk from user-entered biometrics using six trained models
(heart, diabetes, hypertension, stroke, kidney, liver), (b) extracts data from
medical reports via Gemini (with local evidence/field/confidence/range checks),
and (c) — per PS01 — verifies AI-generated responses at the **claim level**:
extract claims → retrieve evidence → verify each claim → detect hallucinations →
produce a corrected, cited response.

## 2. PS01 alignment
PS01 workflow: **AI response → claim extraction → evidence retrieval →
verification → hallucination detection → confidence → corrected response with
citations.** Verdicts: `SUPPORTED`, `CONTRADICTED`, `UNSUPPORTED`,
`UNVERIFIABLE` (uncertain claims are never called definitely false). Uncertain
claims are routed to human review. The verifier is grounded only in retrieved
evidence — the model's internal knowledge is never silently substituted for
retrieved evidence.

## 3. Architecture & workflow
- `claim_extractor.py` — deterministic sentence splitting + optional Gemini
  structured-JSON extraction (opt-in), with verbatim-substring validation.
- `evidence_retriever.py` + `trusted_sources.py` — retrieval from supplied
  context/evidence and a curated trusted-source registry (WHO, NIH, MedlinePlus,
  CDC, NHS, …) via a pluggable `SearchProvider` (offline default).
- `claim_verifier.py` — conservative verdicts with heuristic confidence
  (relevance, source reliability, agreement, completeness, freshness,
  consistency). Detects negation/numeric/logical contradictions and uncertain cases.
- `citation_validator.py` — validates citations against actual evidence; never
  invents URLs/titles/quotes.
- `response_corrector.py` — preserves supported claims, corrects contradicted
  ones with quoted evidence, qualifies unsupported ones, flags unverifiable ones.
- `verification_engine.py` + `verification_models.py` — orchestration and
  validated data structures; exposes `POST /api/verify-response`.
- `verification_integration.py` — annotates AI Doctor / AI Therapist replies;
  on failure returns `verification_unavailable` (never "verified").
- `audit.py` + `rate_limit.py` — privacy-preserving audit (no medical content /
  PII) and request rate limiting.

### Report extraction & prediction (reused, not duplicated)
- Report extraction keeps its existing evidence-quote, field-association,
  confidence and range checks (`_validate_extracted_report`); extracted findings
  flow through the same verification wrapper where appropriate. The app does
  **not** auto-submit assessments from extracted data.
- Disease prediction keeps the six Scikit-Learn models operational. A model risk
  estimate is distinct from a medically established fact and from an explanation
  of a model output. Synthetic-data performance does not establish real-world
  clinical validity.

## 4. Installation
```powershell
python -m pip install -r requirements.txt
python app.py
```
Open http://127.0.0.1:5000 and log in (core features require authentication).
Configure `GEMINI_API_KEY` / `AI_API_KEY` server-side (never in the browser) for
live AI/report extraction.

## 5. Configuration (environment variables, server-side only)
- `GEMINI_API_KEY` / `AI_API_KEY` — provider keys (server-side only).
- `GEMINI_MODEL` / `AI_MODEL` — model override.
- `HEALTHPULSE_SECURE_COOKIES=1` — mark session cookies Secure (non-Vercel HTTPS).
- `VERIFICATION_LLM_CLAIMS=1` — opt into Gemini-assisted claim extraction
  (default off; deterministic extraction is the default).
- `HEALTHPULSE_AUDIT_LOG` — audit log path (default: `audit.log` next to the app).

## 6. API documentation (key endpoints)
- `POST /api/verify-response` — body: `{response, question?, assistantType?,
  relevantContext?|evidenceSources?}`. Returns claims, retrieved evidence,
  verdicts, citations, confidence, corrected response, and `citationsByClaim` /
  human-review / unverifiable ID lists. Requires authentication and is
  rate-limited.
- `POST /api/v2/chat` and `/api/v2/chat/stream` — AI Doctor / AI Therapist /
  report-explainer replies; the response includes a `verification` annotation
  (`verified` / `partial` / `no_factual_claims` / `verification_unavailable` /
  `not_applicable`). Safety overrides are not labeled verified.
- `POST /api/predict` — disease risk (model estimate, not a diagnosis).
- `POST /api/extract_report` — report extraction with existing checks.
- Auth: `/api/auth/register`, `/login`, `/logout`, `/forgot-password`,
  `/reset-password`, `/change-password`, `/account` (see `auth.py`).

## 7. Evaluation methodology
`python scripts/evaluate_verifier.py` runs the real engine over
`scripts/benchmark_dataset.json` (54 hand-reviewed cases) and reports strict
hallucination vs broad-warning detection, factual accuracy, citation validity,
false-positive rate, a confusion matrix, latency and cost. This is a **limited
experimental benchmark, not clinical validation**.

### Actual measured results (54 cases, local deterministic engine)
- Factual accuracy: 0.796
- Strict hallucination (CONTRADICTED): P=0.852 R=0.958 F1=0.902
- Broad warning (CONTRADICTED/UNSUPPORTED): P=0.903 R=0.903 F1=0.903
- Citation validity rate: 1.000
- False-positive rate: 0.056
- Avg latency: ~0.4 ms/case
- Remaining gaps (honest findings): paraphrase recall (sup-004/sup-013),
  compound second-clause (cmp-002), a few UNSUPPORTED/CONTRADICTED boundary
  calls (uns-*), and one contradictory-evidence case (con-012).

## 8. Test results (as of this build)
- `python test_verification.py` → 29/29 pass
- `python test_system.py` → 39/39 pass
- `python test_v2.py` → 10/10 pass
- `python test_security.py` → 7/7 pass (rate limiting + audit redaction)

## 9. Limitations and medical safety
- Not a clinical diagnostic or validated medical device; outputs are educational.
- The engine is heuristic/rule-based, not a calibrated probabilistic model;
  confidence is a heuristic score, not a calibrated probability.
- Verification depends on supplied/retrieved evidence; without it, claims are
  UNVERIFIABLE, not "true".
- No automated submission of assessments from extracted data.
- Audit logs deliberately omit medical content and PII; keys stay server-side.
- The benchmark is small and experimental; expandable.

## 10. Hackathon demonstration workflow
1. Start the server and log in.
2. Open the **🔍 Verify** tab and paste an AI response (or run the built-in demo).
   Alternatively run `python scripts/demo_workflow.py` for a full walkthrough.
3. Show: original response → extracted claims → retrieved evidence with citations
   → per-claim verdicts/confidence → detected hallucinations → corrected response.
4. Run `python scripts/evaluate_verifier.py` to show measured metrics and the
   confusion matrix (labeled experimental).
5. Point to the AI Doctor/AI Therapist chat, which attaches a `verification`
   annotation and shows a "verification unavailable" warning when the service
   cannot run (never claiming verified).
