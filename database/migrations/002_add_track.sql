-- Migration 002: Add `track` ('LMD' | 'ING') column, cross-column CHECK constraints, and index.
-- Run this ONLY if the `attendances` table already exists from an earlier schema.sql.
-- Fresh installs using the updated schema.sql and indexes.sql already include these.
--
-- IMPORTANT (Railway Data / Query tab):
-- Run each statement below ONE AT A TIME in order. Take a database backup first.
--
-- WARNING: Before adding or rolling back CHECK constraints, inspect existing rows and
-- handle any conflicting/ING rows first; MySQL rejects ADD CONSTRAINT CHECK if any row violates it.

-- 0. (Diagnostic - run first if unsure of the existing level CHECK constraint name)
-- Look up the exact constraint name in `information_schema.CHECK_CONSTRAINTS`
-- (e.g. `chk_attendances_level` or an auto-generated name like `attendances_chk_2`):
--
-- SELECT CONSTRAINT_NAME, CHECK_CLAUSE
-- FROM information_schema.CHECK_CONSTRAINTS
-- WHERE CONSTRAINT_SCHEMA = DATABASE()
--   AND TABLE_NAME = 'attendances';

-- 1. Add the `track` column after `specialty` (existing rows default to 'LMD')
ALTER TABLE attendances
    ADD COLUMN track VARCHAR(3) NOT NULL DEFAULT 'LMD' AFTER specialty;

-- 2. Drop the old level-only CHECK constraint (`chk_attendances_level` in production)
ALTER TABLE attendances
    DROP CHECK chk_attendances_level;

-- 3. Add CHECK constraint for valid program tracks
ALTER TABLE attendances
    ADD CONSTRAINT chk_attendances_track
    CHECK (track IN ('LMD', 'ING'));

-- 4. Add CHECK constraint enforcing track-specific academic levels
ALTER TABLE attendances
    ADD CONSTRAINT chk_attendances_track_level
    CHECK (
        (track = 'LMD' AND level IN ('L1', 'L2', 'L3', 'M1', 'M2'))
        OR (track = 'ING' AND level IN ('Y1', 'Y2', 'Y3'))
    );

-- 5. Add CHECK constraint restricting 'ING' to 'INFORMATIQUE'
ALTER TABLE attendances
    ADD CONSTRAINT chk_attendances_ing_informatique
    CHECK (track = 'LMD' OR specialty = 'INFORMATIQUE');

-- 6. Add secondary index on `track` for admin filtering and stats
CREATE INDEX idx_attendances_track ON attendances (track);

-- Verify with:
-- SHOW CREATE TABLE attendances;
-- SHOW INDEX FROM attendances;

-- ---------------------------------------------------------------------------
-- Rollback (commented out to prevent accidental execution; back up first)
-- ---------------------------------------------------------------------------
-- WARNING: Handle existing ING rows FIRST before restoring the LMD-only CHECK constraint!
-- Either delete test ING rows or convert/remap them to valid LMD levels (e.g. L1/L2/L3),
-- otherwise MySQL will reject `ADD CONSTRAINT chk_attendances_level` with check violation.
--
-- Example handling ING rows before rollback (choose migration or deletion as appropriate):
-- UPDATE attendances
--     SET track = 'LMD',
--         level = CASE level WHEN 'Y1' THEN 'L1' WHEN 'Y2' THEN 'L2' WHEN 'Y3' THEN 'L3' ELSE level END
--     WHERE track = 'ING';
--
-- Then run these rollback statements one at a time:
-- DROP INDEX idx_attendances_track ON attendances;
-- ALTER TABLE attendances DROP CHECK chk_attendances_ing_informatique;
-- ALTER TABLE attendances DROP CHECK chk_attendances_track_level;
-- ALTER TABLE attendances DROP CHECK chk_attendances_track;
-- ALTER TABLE attendances
--     ADD CONSTRAINT chk_attendances_level
--     CHECK (level IN ('L1', 'L2', 'L3', 'M1', 'M2'));
-- ALTER TABLE attendances DROP COLUMN track;
