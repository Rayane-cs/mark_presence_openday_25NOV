-- Migration 001: Add 'sending' to attendances.email_status CHECK constraint.
-- Run this ONLY if the `attendances` table already exists from an earlier schema.sql.
-- Fresh installs using the updated schema.sql already include 'sending'.
--
-- Note: Check `SHOW CREATE TABLE attendances;` first if your existing constraint
-- has a different name (e.g. an auto-generated name) and substitute it below.

-- 1. Drop the previous CHECK constraint by name
ALTER TABLE attendances
    DROP CHECK chk_attendances_email_status;

-- 2. Re-add the CHECK constraint with 'sending' included
ALTER TABLE attendances
    ADD CONSTRAINT chk_attendances_email_status
    CHECK (email_status IN ('pending', 'sending', 'sent', 'failed'));

-- Verify with:
-- SHOW CREATE TABLE attendances;

-- ---------------------------------------------------------------------------
-- Rollback (commented out to prevent accidental execution; back up first)
-- ---------------------------------------------------------------------------
-- Reset any in-flight 'sending' rows before restoring the narrower CHECK:
-- UPDATE attendances SET email_status = 'pending' WHERE email_status = 'sending';
-- ALTER TABLE attendances DROP CHECK chk_attendances_email_status;
-- ALTER TABLE attendances
--     ADD CONSTRAINT chk_attendances_email_status
--     CHECK (email_status IN ('pending', 'sent', 'failed'));
