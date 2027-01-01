# HealthPulse AI 2.0 - Deployment Guide

## Local setup

```powershell
python -m pip install -r requirements.txt
Copy-Item .env.example .env
python app.py
```

Open `http://127.0.0.1:5000`. No login or account is required.

## AI provider configuration

Configure provider credentials only on the server:

```env
AI_API_KEY=your_api_key_here
AI_PROVIDER=auto
AI_MODEL=gemini-3.5-flash-lite
```

Leaving `AI_API_KEY` blank uses the safe offline demonstration mode. Never put
the key in frontend JavaScript or commit `.env` to Git.

## Production

```bash
docker build -t healthpulse-ai .
docker run -d -p 5000:5000 \
  -e AI_API_KEY="your-ai-key" \
  healthpulse-ai
```

The Procfile runs the app with Gunicorn. `/api/health` provides a health check.

## Persistence

- Local/long-lived hosts: SQLite at `predictions.db`, or set
  `HEALTHPULSE_DB_PATH` to a persistent path.
- Vercel/serverless: set `HEALTHPULSE_DB_BACKEND=redis` and configure
  `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
- Uploaded report storage can use `HEALTHPULSE_UPLOAD_DIR` on a persistent
  volume. Vercel `/tmp` storage is ephemeral.

## Security checklist

- [ ] Set `AI_API_KEY` only in server-side environment settings.
- [ ] Enable HTTPS at the deployment or reverse-proxy layer.
- [ ] Add reverse-proxy rate limiting for public AI endpoints.
- [ ] Do not add account, password, or login functionality to public deployments.
- [ ] Keep medical-risk outputs clearly labeled as educational demonstrations.
