# HealthPulse AI 2.0 — Deployment & Operations Guide

## 1. Local Development Setup
```powershell
python -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env to add your SECRET_KEY and optional AI_API_KEY
python app.py
```
Open `http://127.0.0.1:5000` in your browser.

> **Retraining ML Models (if scikit-learn version changes):**
> ```powershell
> python -m pip install -r requirements-dev.txt
> python train_models.py
> ```

## 2. Connecting Your AI API Key
HealthPulse AI 2.0 supports both **Google Gemini** and **OpenAI-compatible** providers through backend environment variables (keys are never sent to the browser).

* **Option A — Google Gemini (default):**
  ```env
  AI_API_KEY=your_gemini_key
  AI_PROVIDER=gemini
  AI_MODEL=gemini-2.5-flash
  ```
* **Option B — OpenAI / OpenRouter / Groq / Compatible API:**
  ```env
  AI_API_KEY=your_api_key
  AI_PROVIDER=openai_compatible
  AI_MODEL=gpt-4o-mini
  AI_BASE_URL=https://api.openai.com/v1
  ```
* **Offline Demo Mode:** Leaving `AI_API_KEY` empty runs the safe, context-aware offline demonstration fallback with full emergency/crisis guardrails.

## 3. Production Deployment (Docker + Gunicorn)
Do **not** use Flask's development server in production.
```bash
docker build -t healthpulse-ai .
docker run -d -p 5000:5000 \
  -e SECRET_KEY="your-random-secret" \
  -e AI_API_KEY="your-ai-key" \
  -e HEALTHPULSE_SECURE_COOKIES=1 \
  healthpulse-ai
```
For Render / Railway / Heroku-style hosts, [Procfile](Procfile) already runs:
```text
web: gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --timeout 60
```
Health check endpoint: `GET /api/health`

## 4. Database & Storage Notes
* **Local / Single-Instance:** SQLite (`predictions.db`) initializes and safely migrates tables automatically on startup (`database.init_db()`).
* **Private Uploads:** Medical reports are stored in `private_uploads/user_<id>/` outside all static routes and served only via authenticated APIs with ownership checks.
* **Production Scaling:** For multi-instance hosting, mount persistent storage for `HEALTHPULSE_DB_PATH` and `HEALTHPULSE_UPLOAD_DIR`, or implement a PostgreSQL subclass of `HealthDatabase` in `database.py` and use object storage for reports.

## 5. Production Security Checklist
- [ ] Set a strong random `SECRET_KEY` environment variable.
- [ ] Set `AI_API_KEY` only in server environment settings (never in frontend JS or Git).
- [ ] Enable HTTPS and keep `HEALTHPULSE_SECURE_COOKIES=1`.
- [ ] Add reverse-proxy rate limiting and WAF rules in front of `/api/v2/chat` and `/api/auth/*`.
- [ ] Disable public exposure of password reset tokens in production (wire an email provider into `auth.py` before public launch).

## 6. Known Limitations
* Without `AI_API_KEY`, AI chat operates in **Offline Demo Mode** using rule-based follow-ups and structured summaries.
* Voice input/output relies on browser Web Speech APIs (`SpeechRecognition` / `speechSynthesis`), best supported in Chrome and Edge.
* Image report uploads do not run local OCR when `AI_API_KEY` is unset; PDF text extraction uses `pypdf`.
* All ML risk scores come from synthetic educational datasets and are **not** clinically validated medical diagnoses.

## 7. Vercel Deployment & Reliable Login (important)

Vercel serverless functions have an **ephemeral filesystem** (`/tmp` is reset per
instance/cold start), so a local SQLite file cannot reliably persist user accounts.
If you deploy to Vercel, login can fail with "invalid email or password" even when
registration "worked" because the user row lives on a different/reset instance.

### Fix A (recommended): Redis persistence via Upstash
Upstash Redis is HTTP-based and stateless, so it works on Vercel without a
persistent filesystem. It also solves the session-store problem if you later move
sessions to Redis.

1. Create a free Upstash Redis database and copy its **REST URL** and **REST token**.
2. In Vercel → Settings → Environment Variables, set (for Production/Preview):
   - `SECRET_KEY` = a long random value (generate with `python -c "import secrets; print(secrets.token_hex(32))"`). **Required** — otherwise session cookies invalidate on every cold start and login appears broken.
   - `HEALTHPULSE_DB_BACKEND` = `redis`
   - `UPSTASH_REDIS_REST_URL` = your Upstash REST URL
   - `UPSTASH_REDIS_REST_TOKEN` = your Upstash REST token
   - `HEALTHPULSE_ENV` = `production`
   - `HEALTHPULSE_SECURE_COOKIES` = `1` (cookies are Secure on HTTPS)
3. Redeploy. The app auto-selects the Redis backend when
   `HEALTHPULSE_DB_BACKEND=redis` (or when Upstash URL+token are present).

With Redis persistence, accounts, login lockouts, password-reset tokens, profiles,
predictions, conversations, and report metadata survive cold starts and are shared
across instances.

### Fix B: persistent-volume host
If you prefer SQLite, deploy to a host with a persistent disk/volume
(Render/Railway/Fly) and set `HEALTHPULSE_DB_PATH` and
`HEALTHPULSE_UPLOAD_DIR` to paths on that volume. Do **not** rely on Vercel's
ephemeral `/tmp` for accounts.

### Common Vercel login issues and causes
- "Invalid email or password" after registering → accounts in ephemeral `/tmp`
  SQLite lost/separated across instances. Use Fix A or B.
- Login succeeds then immediately logged out → `SECRET_KEY` missing/random per
  cold start. Set a stable `SECRET_KEY`.
- Cookies not set → ensure `HEALTHPULSE_SECURE_COOKIES=1` and the site is served
  over HTTPS (Vercel is).
- Report uploads disappearing on Vercel → `/tmp` is ephemeral; set
  `HEALTHPULSE_UPLOAD_DIR` to persistent/object storage if files must persist.

### Local development
Locally, SQLite remains the default (`predictions.db`) and requires no Redis. The
Redis backend is selected only when configured, so existing local behavior/tests
are unchanged.
