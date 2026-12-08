# InfoBrains Open Day Launch Checklist

Complete the staging checks before production. Never commit secrets or run unreviewed SQL against production.

## Supabase database

- [ ] Create a staging Supabase project and disable **Data API** in **Project Settings → API → Data API**.
- [ ] In SQL Editor, run `database/schema.sql`, `database/indexes.sql`, and `database/migrations/002_v2.sql`, each as a separate query and in that order. See [database/README.md](./database/README.md).
- [ ] Verify RLS is enabled on all nine application tables and there are no policies.
- [ ] Set backend `DATABASE_URL` to the Transaction pooler URL using port `6543` and user `postgres.<project-ref>`. Percent-encode special characters in the password.
- [ ] Use a separate staging database for Vercel Preview.

## Vercel backend

Set these variables in the backend project's environment. Generate distinct strong secrets for `SECRET_KEY` and `OTP_HMAC_SECRET`; do not commit them.

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Supabase Transaction pooler URL |
| `SECRET_KEY` | Yes | Signs admin session cookies |
| `OTP_HMAC_SECRET` | Yes | Protects verification codes |
| `ADMIN_PASSWORD_HASH` | Yes | Generate with `backend/scripts/hash_password.py` |
| `GMAIL_USER` | Yes | Gmail account used to send verification codes |
| `GMAIL_APP_PASSWORD` | Yes | Google App Password, not the account password |
| `MAIL_FROM` | Yes | Sender name and email address |
| `FRONTEND_ORIGIN` | Yes | Exact frontend origin, comma separated if multiple |
| `FLASK_ENV` | Yes | Set to `production` |
| `SESSION_HOURS` | No | Admin session lifetime; defaults to 8 hours |
| `OTP_TTL_SEC` | No | Verification code lifetime; defaults to 180 seconds |
| `MIN_FILL_SEC` | No | Minimum form-fill time; defaults to 3 seconds |

- [ ] Set the backend root directory to `backend` and deploy.
- [ ] Confirm `GET /api/health` returns `{"status":"ok"}`.

## Vercel frontend

- [ ] Set the frontend root directory to `frontend`.
- [ ] Set `VITE_API_BASE_URL=/api` and configure `VITE_ADMIN_PATH` and, if needed, `VITE_EVENT_NAME`.
- [ ] Confirm `frontend/vercel.json` sends `/api/:path*` to the deployed backend and retains the SPA fallback and security headers.
- [ ] Deploy the frontend and make sure its exact origin is listed in backend `FRONTEND_ORIGIN`.

## Post-deployment verification

- [ ] Load the public form and complete an OTP registration in English and Arabic, including at a 390px viewport.
- [ ] Confirm no attendance row exists before successful OTP verification; a duplicate registration for the same event returns HTTP 409.
- [ ] Confirm check-in times are displayed in `Africa/Algiers`.
- [ ] Log in to the configured admin path. Verify the session is `HttpOnly`, `Secure`, and `SameSite=Strict`, and that mutations require CSRF validation.
- [ ] Open and close an event, change an attendance flag, and confirm the actions appear in the admin audit log.
- [ ] Confirm `/api/admin/*` rejects unauthenticated requests and the CSV export remains authenticated.
- [ ] Confirm responses include security headers, unlisted origins receive no CORS grant, and the Supabase Data API remains disabled.

## Sensitive-data cleanup

From `backend`, preview cleanup counts before deleting anything:

```powershell
.\.venv\Scripts\python.exe .\scripts\purge_sensitive_data.py
```

Verify the environment's `DATABASE_URL` before using `--apply`. The script deletes eligible OTP challenges, old rate-limit/login records, expired admin sessions, and security events older than 30 days. It does not delete attendance records or admin audit rows.

## Validation commands

Run backend tests from `backend` and frontend tests/build from `frontend` before launch:

```powershell
.\.venv\Scripts\python.exe -m pytest
npm test -- --run
npm run build
```
