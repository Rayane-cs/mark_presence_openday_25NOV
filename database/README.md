# Database Setup (Supabase PostgreSQL)

The Flask backend connects directly to PostgreSQL using `DATABASE_URL` and SQLAlchemy. It does not use `supabase-py`, the Supabase REST/Data API, or Supabase API keys. Timestamps are stored as `TIMESTAMPTZ` instants in UTC and displayed in `Africa/Algiers`.

## New Supabase project

1. Create a Supabase project.
2. In **Project Settings → API → Data API**, disable the Data API. The application does not need it.
3. Open **SQL Editor**, create a new query, paste the complete contents of [`schema.sql`](./schema.sql), and click **Run**.
4. Create another query, paste the complete contents of [`indexes.sql`](./indexes.sql), and click **Run**.
5. In **Connect**, choose **Transaction pooler** and copy its connection string. Set that full string as `DATABASE_URL` in the backend environment. It must use port `6543` and the `postgres.<project-ref>` user. Keep the password private; do not put the URL in frontend variables or source control.

The schema enables row-level security on all three tables and creates no policies. The public Supabase API therefore has no table access; the backend connects as the `postgres` role. Never run [`seed.sql`](./seed.sql) against production.

To confirm row-level security is enabled after running the schema:

```sql
SELECT relname, relrowsecurity
FROM pg_class
WHERE relname IN ('attendances', 'email_logs', 'login_attempts');
```

Each result should have `relrowsecurity = true`. The unique constraint `uq_registration` on `attendances.registration_number` is what keeps duplicate check-ins returning HTTP 409.

## SQL file order

1. [`schema.sql`](./schema.sql) — creates the tables, constraints, and RLS settings.
2. [`indexes.sql`](./indexes.sql) — creates secondary indexes.
3. [`seed.sql`](./seed.sql) — optional local/development test records only.

These scripts create the schema; they do not copy existing records from a prior database.

## Existing PostgreSQL schemas

The files in [`migrations/`](./migrations) are only for upgrading earlier PostgreSQL versions of this schema. For a new Supabase project, run `schema.sql` and `indexes.sql` instead.

## Application transaction flow

When a student marks presence:
1. The backend inserts the row into `attendances` with `email_status = 'pending'` and commits immediately.
2. Only after the database commit succeeds does it claim `'sending'` (if configured) and send the confirmation email via Gmail SMTP.
3. A final database update sets `email_status` (`'sent'` or `'failed'`) and `email_sent_at`, then appends an audit row to `email_logs`.

Committing before the SMTP call avoids holding a database transaction while an external service is slow or unavailable and ensures an email failure does not lose the attendance record.
