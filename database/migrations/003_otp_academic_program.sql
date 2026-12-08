-- Store the selected program and level with pending OTP registrations.
-- Apply after migrations/002_v2.sql in the Supabase SQL Editor.

ALTER TABLE otp_challenges
    ADD COLUMN IF NOT EXISTS track VARCHAR(3);

ALTER TABLE otp_challenges
    ADD COLUMN IF NOT EXISTS level VARCHAR(2);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'otp_challenges'::regclass
          AND conname = 'chk_otp_challenges_track'
    ) THEN
        ALTER TABLE otp_challenges
            ADD CONSTRAINT chk_otp_challenges_track
            CHECK (track IS NULL OR track IN ('LMD', 'ING'));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'otp_challenges'::regclass
          AND conname = 'chk_otp_challenges_track_level'
    ) THEN
        ALTER TABLE otp_challenges
            ADD CONSTRAINT chk_otp_challenges_track_level
            CHECK (
                (track IS NULL AND level IS NULL)
                OR (
                    track = 'LMD'
                    AND (level IS NULL OR level IN ('L1', 'L2', 'L3', 'M1', 'M2'))
                )
                OR (track = 'ING' AND (level IS NULL OR level = 'Y1'))
            );
    END IF;
END;
$$;
