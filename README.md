# InfoBrains Open Day Attendance

Web application for students to mark their presence at the InfoBrains club university open day.

## Stack

- **Frontend:** React (Vite) on Vercel (`/frontend`)
- **Backend:** Flask (Python 3.12 serverless) on Vercel (`/backend`)
- **Database:** Supabase PostgreSQL (`/database`)
- **Email:** Gmail SMTP (`smtplib` with Google App Password)

## Folder Map

```text
.
├── frontend/   # Vite + React client app + Vercel SPA/proxy config
├── backend/    # Flask serverless API, Gmail SMTP mailer, and tests
├── database/   # PostgreSQL schema, indexes, migrations, and Supabase setup
├── .gitignore
└── README.md
```

## Local Development vs Production

- **Frontend dev (`frontend/vite.config.js`):** runs Vite on `http://localhost:5173` and proxies `/api/*` to Flask at `http://127.0.0.1:5000`.
- **Environment files:** copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`. Never commit `.env` files.
- **`FLASK_ENV`:** use `development` locally so session cookies work over `http://localhost`; set `production` on Vercel so cookies enforce `Secure` over HTTPS and debug stays off.
- **Same-origin proxy in production:** `frontend/vercel.json` proxies `/api/:path*` to the Vercel backend project so the browser sends cookies first-party (`SameSite=Strict`, `credentials: "same-origin"`) and the CSP `connect-src 'self'` is never violated.
- **`VITE_API_BASE_URL` must be `/api`** in both local and Vercel environments. Setting it to the backend URL (`https://…vercel.app`) breaks the proxy, exposes the backend origin to the browser, and triggers CSP violations.

## Deployment Guide

### 1. Supabase PostgreSQL Database

1. Create a **staging** Supabase project first. Disable **Data API** in **Project Settings → API → Data API**. The Flask backend connects directly with SQLAlchemy and `DATABASE_URL`; it does not use Supabase client libraries, REST endpoints, or API keys.
2. In **SQL Editor**, run each file as a separate query, in order: `database/schema.sql`, `database/indexes.sql`, `database/migrations/002_v2.sql`, then `database/migrations/003_otp_academic_program.sql`. Use the manual steps in [database/README.md](./database/README.md). Do not run `database/seed.sql` in a hosted project.
3. Confirm RLS is enabled on all nine application tables and that no policies were created. Keep the Data API disabled.
4. In **Connect**, select **Transaction pooler** and copy its connection string. Configure the backend with the pooler URL (port `6543`, user `postgres.<project-ref>`) as `DATABASE_URL`. Percent-encode special characters in the database password.

### 2. Gmail SMTP (Email Delivery)

1. Sign in to the InfoBrains Google account and enable **2-Step Verification**.
2. Create a 16-character **App Password** under **Google Account > Security > App passwords** (Mail).
3. Configure `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `MAIL_FROM` in the Vercel backend environment variables.
4. Test locally before launch with `backend/.venv/Scripts/python.exe backend/scripts/send_test_email.py your-email@example.com`.

### 3. Vercel Backend Project (`Root Directory: backend`)

1. Import this GitHub repository in Vercel and set **Root Directory** to `backend`.
2. `backend/vercel.json` routes all requests to `api/index.py` (which exports `app`) with `maxDuration: 30`, and `backend/.python-version` pins Python `3.12`.
3. Configure **Production** and **Preview** environment variables (names only; set values in Vercel). Preview should use a separate staging database and distinct signing secrets:

| Variable | Production | Preview | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required | Required (staging DB) | Supabase Transaction pooler URL; port `6543`, user `postgres.<project-ref>` |
| `SECRET_KEY` | Required | Required (distinct) | Strong random key for signing session cookies |
| `OTP_HMAC_SECRET` | Required | Required (distinct) | Strong random secret, different from `SECRET_KEY` |
| `ADMIN_PASSWORD_HASH` | Required | Required | Bcrypt cost-12 hash from `backend/scripts/hash_password.py` |
| `GMAIL_USER` | Required | Required for OTP testing | Gmail account used to deliver verification codes |
| `GMAIL_APP_PASSWORD` | Required | Required for OTP testing | Google App Password (never commit or log) |
| `MAIL_FROM` | Required | Required for OTP testing | e.g. `InfoBrains <club@gmail.com>` |
| `FRONTEND_ORIGIN` | Required | Required | Exact frontend origin(s), comma separated, no trailing slash |
| `FLASK_ENV` | Required | Required | Set to `production` in both Production and Preview |
| `SESSION_HOURS` | Optional | Optional | Session TTL in hours (default `8`) |
| `OTP_TTL_SEC` | Optional | Optional | OTP lifetime in seconds (default `180`) |
| `MIN_FILL_SEC` | Optional | Optional | Minimum form-fill time before sending an OTP (default `3`) |

4. Deploy and note the backend URL (e.g. `https://<backend>.vercel.app`).

### 4. Vercel Frontend Project (`Root Directory: frontend`)

1. Confirm the `/api/:path*` rewrite in `frontend/vercel.json` points to your deployed backend project. Update only its destination if the backend URL changed. Merge the rewrite into the existing file; preserve the SPA fallback, security headers, and private-route `noindex` rule.
2. Import the repository as a second Vercel project and set **Root Directory** to `frontend` (Build Command: `npm run build`, Output Directory: `dist`).
3. Configure **Production** and **Preview** environment variables:

| Variable | Production | Preview | Notes |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | `/api` | **Must be `/api`** — never the backend URL; the proxy in `vercel.json` forwards to the backend |
| `VITE_ADMIN_PATH` | Required | Required | Set to `/private-rk25` (keep in sync with `robots.txt` & `vercel.json`) |
| `VITE_EVENT_NAME` | Optional | Optional | Defaults to `InfoBrains Open Day` |

4. Deploy the frontend, then ensure backend `FRONTEND_ORIGIN` matches the deployed frontend origin and redeploy the backend if updated.

## Post-Deploy Checklist

- [ ] `GET https://<frontend>.vercel.app/api/health` returns `{"status": "ok"}`.
- [ ] `GET https://<frontend>.vercel.app/robots.txt` disallows `/private-rk25` and `/api/admin`.
- [ ] `GET /api/public/config` returns configured active events and a form token; closed events cannot start a registration.
- [ ] Complete an English and Arabic OTP registration on a phone-sized viewport (390px). Verify the layout has no horizontal overflow, Arabic uses RTL, the email is masked on screen, and check-in times display in `Africa/Algiers`.
- [ ] Confirm an incorrect OTP is rejected and a duplicate event registration returns `409`. No attendance row is created until OTP verification succeeds.
- [ ] Signing in at `/private-rk25` creates a DB-backed session. Confirm the session cookie is `HttpOnly; Secure; SameSite=Strict`, the CSRF cookie is `Secure; SameSite=Strict`, and a sixth failed login attempt triggers `429`.
- [ ] Test event open/close controls and registration flags; confirm changes appear in the admin audit list. CSV export remains authenticated and uses `Africa/Algiers` timestamps.
- [ ] Confirm requests from an unlisted origin are not granted CORS access, all responses carry security headers, and the Supabase Data API is disabled.

## Sensitive-data cleanup

Run the backend cleanup script from the `backend` directory. It reports eligible rows without deleting by default:

```powershell
.\.venv\Scripts\python.exe .\scripts\purge_sensitive_data.py
```

Review the counts, confirm `DATABASE_URL` points to the intended project, then add `--apply` to delete expired OTP challenges, old rate-limit/login records, expired admin sessions, and security events older than 30 days. Attendance records and the admin audit log are not deleted. Schedule it daily only after validating the dry-run output on staging.
