# Database Setup (MySQL on Railway)

All timestamps are stored in **UTC** and displayed in `Africa/Algiers` by the application.

## Execution Order

Run the SQL files in this exact order:

1. [`schema.sql`](./schema.sql) — creates `attendances`, `email_logs`, and `login_attempts`.
2. [`indexes.sql`](./indexes.sql) — adds secondary indexes (`registration_number` is already indexed by `uq_registration`).
3. [`seed.sql`](./seed.sql) — **OPTIONAL, local/dev only.** Never run in production.

## Running Manually in Railway

### Option A: Railway Dashboard
1. Open your Railway project and select the **MySQL** service.
2. Open the **Data** / **Query** tab.
3. Paste and run `schema.sql`, then paste and run `indexes.sql`.

### Option B: `mysql` CLI (Public Connection String)
Copy the public connection URL (`MYSQL_PUBLIC_URL`) from Railway's MySQL **Variables** / **Connect** tab and run:

```bash
mysql "$MYSQL_PUBLIC_URL" < database/schema.sql
mysql "$MYSQL_PUBLIC_URL" < database/indexes.sql
```

On Windows PowerShell (substituting host, port, user, password, and database from Railway):

```powershell
Get-Content database/schema.sql -Raw | mysql -h HOST -P PORT -u USER -p DATABASE
Get-Content database/indexes.sql -Raw | mysql -h HOST -P PORT -u USER -p DATABASE
```

## Verifying Tables & Constraints

Run these checks after executing `schema.sql` and `indexes.sql`:

```sql
SHOW TABLES;
DESCRIBE attendances;
DESCRIBE email_logs;
DESCRIBE login_attempts;
SHOW INDEX FROM attendances;
SHOW INDEX FROM login_attempts;
SHOW CREATE TABLE attendances;
```

Confirm in `SHOW CREATE TABLE attendances`:
- `ENGINE=InnoDB` and `CHARSET=utf8mb4`
- `UNIQUE KEY uq_registration (registration_number)`
- `track VARCHAR(3) NOT NULL DEFAULT 'LMD'`
- `CHECK` constraints for `specialty`, `track`, `(track, level)`, `(track, specialty)`, and `email_status`
- `idx_attendances_track` in `SHOW INDEX FROM attendances`

## Migrations (Existing Databases)

> **Railway note:** Run migration statements **one at a time** in Railway's **Data / Query** tab so each `ALTER TABLE` / `CREATE INDEX` completes cleanly and any constraint-name error is easy to inspect.

### Migration 001 (`email_status` `'sending'`)

If you already executed an earlier version of `schema.sql` in Railway before `'sending'` was added:

1. Run [`migrations/001_email_status_sending.sql`](./migrations/001_email_status_sending.sql) in Railway's **Data / Query** tab (or via `mysql "$MYSQL_PUBLIC_URL" < database/migrations/001_email_status_sending.sql`).
2. Verify with `SHOW CREATE TABLE attendances;` that `chk_attendances_email_status` includes `'pending'`, `'sending'`, `'sent'`, and `'failed'`.

### Migration 002 (`track` `'LMD'` / `'ING'` and ING levels `Y1`..`Y3`)

If `attendances` already exists from before `track` was added:

1. Inspect the existing level check constraint name first:
   ```sql
   SELECT CONSTRAINT_NAME, CHECK_CLAUSE
   FROM information_schema.CHECK_CONSTRAINTS
   WHERE CONSTRAINT_SCHEMA = DATABASE()
     AND TABLE_NAME = 'attendances';
   ```
2. Run each statement in [`migrations/002_add_track.sql`](./migrations/002_add_track.sql) **one at a time** in Railway's **Data / Query** tab (substituting the constraint name if it differs from `chk_attendances_level`).
3. Verify with `SHOW CREATE TABLE attendances;` and `SHOW INDEX FROM attendances;` that `track`, `chk_attendances_track`, `chk_attendances_track_level`, `chk_attendances_ing_informatique`, and `idx_attendances_track` are present.

## Transaction Approach

When a student marks presence:
1. The backend inserts the row into `attendances` with `email_status = 'pending'` and **commits immediately**.
2. Only **after** the DB commit succeeds does the backend claim `'sending'` (if configured) and send the confirmation email via Gmail SMTP.
3. A final DB update sets `email_status` (`'sent'` or `'failed'`) and `email_sent_at`, and appends an audit row to `email_logs` with `attempt_no`.

Why commit first: holding an open MySQL transaction during an external SMTP call exhausts serverless DB connections and locks rows if Gmail SMTP is slow or fails. Committing first guarantees the student's attendance is preserved even when email delivery fails or needs a retry.

## Rollback Notes

**Always take a backup or Railway snapshot first** before dropping tables (e.g., `mysqldump "$MYSQL_PUBLIC_URL" > backup.sql`).

Statements are ordered in reverse foreign-key dependency order (`email_logs` references `attendances`) and kept commented out to prevent accidental execution:

```sql
-- DROP TABLE IF EXISTS email_logs;
-- DROP TABLE IF EXISTS attendances;
-- DROP TABLE IF EXISTS login_attempts;
```
