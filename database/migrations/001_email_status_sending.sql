-- Migration 001: Add 'sending' to attendances.email_status CHECK constraint.
-- Run only when upgrading a PostgreSQL schema that predates this status.
-- Fresh installs using schema.sql already include 'sending'.
--
-- Confirm the existing constraint name before running:
-- SELECT conname, pg_get_constraintdef(oid)
-- FROM pg_constraint
-- WHERE conrelid = 'attendances'::regclass AND contype = 'c';

-- 1. Drop the previous CHECK constraint by name
ALTER TABLE attendances
    DROP CONSTRAINT chk_attendances_email_status;

-- 2. Re-add the CHECK constraint with 'sending' included
ALTER TABLE attendances
    ADD CONSTRAINT chk_attendances_email_status
    CHECK (email_status IN ('pending', 'sending', 'sent', 'failed'));

-- Verify using the pg_constraint query above.

-- ---------------------------------------------------------------------------
-- Rollback (commented out to prevent accidental execution; back up first)
-- ---------------------------------------------------------------------------
-- Reset any in-flight 'sending' rows before restoring the narrower CHECK:
-- UPDATE attendances SET email_status = 'pending' WHERE email_status = 'sending';
-- ALTER TABLE attendances DROP CONSTRAINT chk_attendances_email_status;
-- ALTER TABLE attendances
--     ADD CONSTRAINT chk_attendances_email_status
--     CHECK (email_status IN ('pending', 'sent', 'failed'));
