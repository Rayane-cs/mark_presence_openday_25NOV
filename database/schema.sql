-- InfoBrains Open Day Attendance - MySQL 8+ Schema
-- Storage engine: InnoDB (ACID transactions, row-level locking, foreign keys)
-- Charset: utf8mb4 (full Unicode support including accented/Arabic characters)
-- Timestamps: stored in UTC (converted to Africa/Algiers on display)

-- ---------------------------------------------------------------------------
-- 1. attendances: one row per student check-in
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS attendances (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    registration_number VARCHAR(30) NOT NULL,
    specialty VARCHAR(20) NOT NULL,
    track VARCHAR(3) NOT NULL DEFAULT 'LMD',
    level CHAR(2) NOT NULL,
    email VARCHAR(254) NOT NULL,
    -- Tracks latest email delivery outcome; initial insert commits as 'pending'
    -- before calling Gmail SMTP so attendance is never lost on email failure.
    email_status VARCHAR(10) NOT NULL DEFAULT 'pending',
    email_sent_at DATETIME NULL,
    created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),

    -- Prevent duplicate check-ins for the same student registration number;
    -- MySQL automatically creates a B-tree index backing this UNIQUE constraint.
    CONSTRAINT uq_registration UNIQUE (registration_number),

    -- Enforce allowed academic tracks, levels, and delivery states at DB level
    CONSTRAINT chk_attendances_specialty CHECK (specialty IN ('INFORMATIQUE', 'MATH', 'PHYS', 'CHIM')),
    CONSTRAINT chk_attendances_track CHECK (track IN ('LMD', 'ING')),
    CONSTRAINT chk_attendances_track_level CHECK (
        (track = 'LMD' AND level IN ('L1', 'L2', 'L3', 'M1', 'M2'))
        OR (track = 'ING' AND level IN ('Y1', 'Y2', 'Y3'))
    ),
    CONSTRAINT chk_attendances_ing_informatique CHECK (track = 'LMD' OR specialty = 'INFORMATIQUE'),
    CONSTRAINT chk_attendances_email_status CHECK (email_status IN ('pending', 'sending', 'sent', 'failed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 2. email_logs: append-only delivery attempts & retry audit trail
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS email_logs (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    attendance_id BIGINT UNSIGNED NOT NULL,
    attempt_no INT UNSIGNED NOT NULL DEFAULT 1,
    status VARCHAR(10) NOT NULL,
    provider_message_id VARCHAR(255) NULL,
    error_message VARCHAR(500) NULL,
    created_at DATETIME(3) NOT NULL DEFAULT (UTC_TIMESTAMP(3)),

    CONSTRAINT fk_email_logs_attendance
        FOREIGN KEY (attendance_id) REFERENCES attendances(id)
        ON DELETE CASCADE,
    CONSTRAINT chk_email_logs_attempt_no CHECK (attempt_no >= 1),
    CONSTRAINT chk_email_logs_status CHECK (status IN ('sent', 'failed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------------
-- 3. login_attempts: stateless rate limiting for serverless admin auth
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS login_attempts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    -- SHA-256 hex digest of client IP (64 hex chars; avoids storing raw IP)
    ip_hash CHAR(64) NOT NULL,
    attempted_at DATETIME NOT NULL DEFAULT (UTC_TIMESTAMP()),
    success TINYINT(1) NOT NULL DEFAULT 0,

    CONSTRAINT chk_login_attempts_success CHECK (success IN (0, 1))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
