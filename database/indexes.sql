-- InfoBrains Open Day Attendance - Secondary Indexes
-- Run AFTER schema.sql.
-- Note: `attendances.registration_number` is already indexed by `uq_registration`.
-- Note: PostgreSQL does not automatically index foreign-key columns.

-- Admin search, filtering, and newest-first listing on attendances
CREATE INDEX IF NOT EXISTS idx_attendances_full_name ON attendances (full_name);
CREATE INDEX IF NOT EXISTS idx_attendances_specialty ON attendances (specialty);
CREATE INDEX IF NOT EXISTS idx_attendances_track ON attendances (track);
CREATE INDEX IF NOT EXISTS idx_attendances_level ON attendances (level);
CREATE INDEX IF NOT EXISTS idx_attendances_created_at_desc ON attendances (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_attendances_email_status ON attendances (email_status);
CREATE INDEX IF NOT EXISTS idx_email_logs_attendance_id ON email_logs (attendance_id);

-- Serverless rate-limit window lookups per hashed IP
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_time ON login_attempts (ip_hash, attempted_at);
