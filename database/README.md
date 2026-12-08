# Supabase PostgreSQL Setup

The Flask backend connects directly to PostgreSQL through SQLAlchemy and `DATABASE_URL`. It does not use `supabase-py`, the Supabase REST/Data API, or Supabase API keys. Use the Supabase Transaction pooler URL (port `6543`, user `postgres.<project-ref>`); encode special characters in the password. Timestamps are stored as UTC `TIMESTAMPTZ` values and displayed in `Africa/Algiers`.

## New project

1. Create a Supabase project. For a first run, use a staging project.
2. In **Project Settings → API → Data API**, disable the Data API. This application does not need it.
3. In the Supabase Dashboard, open **SQL Editor** and choose **New query**.
4. Paste the complete contents of `schema.sql` and click **Run**. Wait for it to finish successfully.
5. Create a separate query with the complete contents of `indexes.sql` and click **Run**.
6. Create a third query with the complete contents of `migrations/002_v2.sql` and click **Run**.
7. Create a fourth query with the complete contents of `migrations/003_otp_academic_program.sql` and click **Run**.
8. Verify RLS is enabled on all application tables (query below), and that no policies were created.
9. Under **Connect**, copy the **Transaction pooler** connection string and set it as the backend's `DATABASE_URL`. Keep this secret out of source control and frontend variables.

Run each file as a whole in the order above. Do not run `seed.sql` against a hosted project. The scripts create the schema but do not copy existing records.

## Verify row-level security

Run this in the SQL Editor. Every listed table should be returned with `relrowsecurity = true`.

```sql
SELECT relname, relrowsecurity
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relname IN (
    'attendances', 'email_logs', 'login_attempts', 'events',
    'otp_challenges', 'rate_events', 'admin_sessions',
    'admin_audit_log', 'security_events'
  )
ORDER BY relname;
```

Confirm there are no policies on these application tables:

```sql
SELECT tablename, policyname
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN (
    'attendances', 'email_logs', 'login_attempts', 'events',
    'otp_challenges', 'rate_events', 'admin_sessions',
    'admin_audit_log', 'security_events'
  );
```

The second query should return no rows. Keep the Supabase Data API disabled as an additional boundary. The Flask backend connects directly as the project `postgres` role; do not add policies or expose API keys to the backend or frontend.

The v2 migration replaces the original registration-number unique constraint with a unique constraint on `(event, registration_number)`, so duplicate registration numbers within an event continue to return HTTP 409.

## Existing PostgreSQL databases

Back up the database and rehearse the change on staging first. The numbered files are not a single automatic migration chain: `migrations/001_email_status_sending.sql` and `migrations/002_add_track.sql` are older, conditional upgrades for earlier schemas. Do not run those legacy migrations on a fresh install or unless that database needs their changes. For an existing schema that already has `schema.sql` and `indexes.sql`, apply `migrations/002_v2.sql` followed by `migrations/003_otp_academic_program.sql` in the SQL Editor.

## Application flow

1. A registration request is validated and an email verification code is sent.
2. The attendance row is created only after the code is successfully verified.
3. Admin sessions, OTP challenges, rate-limit records, attendance changes, and security events are stored in PostgreSQL. Admin changes are recorded in `admin_audit_log`.

Sensitive cleanup can be previewed from the `backend` directory:

```powershell
.\.venv\Scripts\python.exe .\scripts\purge_sensitive_data.py
```

Review the counts and confirm `DATABASE_URL` points to the intended project before adding `--apply`. The script does not delete attendance records or admin audit rows.
