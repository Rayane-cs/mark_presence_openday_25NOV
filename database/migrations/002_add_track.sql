-- Migration 002: Add track, cross-column CHECK constraints, and index.
-- Run only when upgrading a PostgreSQL schema that predates track.
-- Fresh installs using schema.sql and indexes.sql already include these.
--
-- Run each statement below in order. Take a database backup first.
--
-- WARNING: Before adding or rolling back CHECK constraints, inspect existing rows and
-- handle any rows that violate the new constraints first.
--
-- If unsure of the existing level CHECK constraint name, inspect it with:
-- SELECT conname, pg_get_constraintdef(oid)
-- FROM pg_constraint
-- WHERE conrelid = 'attendances'::regclass AND contype = 'c';

-- 1. Add the track column (existing rows default to 'LMD')
ALTER TABLE attendances
    ADD COLUMN track VARCHAR(3) NOT NULL DEFAULT 'LMD';

-- 2. Drop the old level-only CHECK constraint (`chk_attendances_level`)
ALTER TABLE attendances
    DROP CONSTRAINT chk_attendances_level;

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

-- 6. Add secondary index on track for admin filtering and stats
CREATE INDEX IF NOT EXISTS idx_attendances_track ON attendances (track);

-- Verify with:
-- SELECT conname, pg_get_constraintdef(oid) FROM pg_constraint
-- WHERE conrelid = 'attendances'::regclass;
-- SELECT indexname FROM pg_indexes WHERE tablename = 'attendances';

-- ---------------------------------------------------------------------------
-- Rollback (commented out to prevent accidental execution; back up first)
-- ---------------------------------------------------------------------------
-- WARNING: Handle existing ING rows FIRST before restoring the LMD-only CHECK constraint!
-- Either delete test ING rows or convert/remap them to valid LMD levels (e.g. L1/L2/L3),
-- otherwise PostgreSQL will reject ADD CONSTRAINT chk_attendances_level with a check violation.
--
-- Example handling ING rows before rollback (choose migration or deletion as appropriate):
-- UPDATE attendances
--     SET track = 'LMD',
--         level = CASE level WHEN 'Y1' THEN 'L1' WHEN 'Y2' THEN 'L2' WHEN 'Y3' THEN 'L3' ELSE level END
--     WHERE track = 'ING';
--
-- Then run these rollback statements:
-- DROP INDEX IF EXISTS idx_attendances_track;
-- ALTER TABLE attendances DROP CONSTRAINT chk_attendances_ing_informatique;
-- ALTER TABLE attendances DROP CONSTRAINT chk_attendances_track_level;
-- ALTER TABLE attendances DROP CONSTRAINT chk_attendances_track;
-- ALTER TABLE attendances
--     ADD CONSTRAINT chk_attendances_level
--     CHECK (level IN ('L1', 'L2', 'L3', 'M1', 'M2'));
-- ALTER TABLE attendances DROP COLUMN track;
