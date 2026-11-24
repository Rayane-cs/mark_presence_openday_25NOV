# InfoBrains Open Day Attendance

Web application for students to mark their presence at the InfoBrains club university open day.

## Stack

- **Frontend:** React (Vite) on Vercel (`/frontend`)
- **Backend:** Flask (Python 3.12 serverless) on Vercel (`/backend`)
- **Database:** MySQL 8+ on Railway (`/database`)
- **Email:** Gmail SMTP (`smtplib` with Google App Password)

## Folder Map

```text
.
├── frontend/   # Vite + React client app + Vercel SPA/proxy config
├── backend/    # Flask serverless API, Gmail SMTP mailer, and tests
├── database/   # SQL schema, indexes, migrations, and Railway docs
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

### 1. Railway (MySQL Database)

1. Create a MySQL service in Railway.
2. Copy the public connection string (`MYSQL_PUBLIC_URL`) and any TLS details from **Variables / Connect**.
3. Run the SQL scripts manually in order (see [database/README.md](./database/README.md)):
   - `database/schema.sql`
   - `database/indexes.sql`
   - Never run `database/seed.sql` in production.
4. Set `DATABASE_URL` in the backend using `mysql+pymysql://...` (or `mysql://...`, which the backend normalizes to `mysql+pymysql://`) and set `DB_SSL_MODE=required` (or `DB_SSL_CA` if using a custom CA).

### 2. Gmail SMTP (Email Delivery)

1. Sign in to the InfoBrains Google account and enable **2-Step Verification**.
2. Create a 16-character **App Password** under **Google Account > Security > App passwords** (Mail).
3. Configure `GMAIL_USER`, `GMAIL_APP_PASSWORD`, and `MAIL_FROM` in the Vercel backend environment variables.
4. Test locally before launch with `backend/.venv/Scripts/python.exe backend/scripts/send_test_email.py your-email@example.com`.

### 3. Vercel Backend Project (`Root Directory: backend`)

1. Import this GitHub repository in Vercel and set **Root Directory** to `backend`.
2. `backend/vercel.json` routes all requests to `api/index.py` (which exports `app`) with `maxDuration: 30`, and `backend/.python-version` pins Python `3.12`.
3. Configure **Production** and **Preview** environment variables (names only; set values in Vercel):

| Variable | Production | Preview | Notes |
| --- | --- | --- | --- |
| `DATABASE_URL` | Required | Required (staging DB) | Separate non-prod DB recommended for Preview |
| `DB_SSL_MODE` | Required | Required | Set to `required` for Railway TLS |
| `DB_SSL_CA` | Optional | Optional | CA cert path or inline PEM if verifying custom CA |
| `SECRET_KEY` | Required | Required (distinct) | Strong random key for signing session cookies |
| `ADMIN_PASSWORD_HASH` | Required | Required | Bcrypt cost-12 hash from `backend/scripts/hash_password.py` |
| `GMAIL_USER` | Required | Optional | Omit in Preview to skip real email delivery |
| `GMAIL_APP_PASSWORD` | Required | Optional | Google App Password (never commit or log) |
| `MAIL_FROM` | Required | Optional | e.g. `InfoBrains <club@gmail.com>` |
| `EVENT_NAME` | Required | Required | Displayed in confirmation emails |
| `EVENT_DATE` | Required | Required | Displayed in confirmation emails |
| `EVENT_LOCATION` | Required | Required | Displayed in confirmation emails |
| `FRONTEND_ORIGIN` | Required | Required | Exact frontend origin (`https://<app>.vercel.app`, no trailing `/`) |
| `FLASK_ENV` | Required | Required | Set to `production` in both Production and Preview |
| `SESSION_HOURS` | Optional | Optional | Session TTL in hours (default `8`) |

4. Deploy and note the backend URL (e.g. `https://<backend>.vercel.app`).

### 4. Vercel Frontend Project (`Root Directory: frontend`)

1. Confirm `frontend/vercel.json` rewrite destination already points to your deployed backend URL (`https://attendacebackend-henna.vercel.app/api/:path*`). Update it only if the backend URL changes.
2. Import the repository as a second Vercel project and set **Root Directory** to `frontend` (Build Command: `npm run build`, Output Directory: `dist`).
3. Configure **Production** and **Preview** environment variables:

| Variable | Production | Preview | Notes |
| --- | --- | --- | --- |
| `VITE_API_BASE_URL` | `/api` | `/api` | **Must be `/api`** — never the backend URL; the proxy in `vercel.json` forwards to the backend |
| `VITE_ADMIN_PATH` | Required | Required | Set to `/private-rk25` (keep in sync with `robots.txt` & `vercel.json`) |
| `VITE_EVENT_NAME` | Optional | Optional | Defaults to `InfoBrains Open Day` |
| `VITE_EVENT_DATE` | Optional | Optional | Defaults to `November 25, 2026` |

4. Deploy the frontend, then ensure backend `FRONTEND_ORIGIN` matches the deployed frontend origin and redeploy the backend if updated.

## Post-Deploy Checklist

- [ ] `GET https://<frontend>.vercel.app/api/health` returns `{"status": "ok"}`.
- [ ] `GET https://<frontend>.vercel.app/robots.txt` disallows `/private-rk25` and `/api/admin`.
- [ ] `HEAD /private-rk25` returns `X-Robots-Tag: noindex, nofollow` and security headers (`CSP`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`).
- [ ] Submitting the form on `/` returns `201`, displays `Africa/Algiers` check-in time, sends one confirmation email, and returns `409` on duplicate registration number.
- [ ] Signing in at `/private-rk25` sets an `HttpOnly; Secure; SameSite=Strict` cookie, 6th bad attempt triggers `429`, 7s polling highlights new rows, and CSV export downloads with `Africa/Algiers` timestamps.
