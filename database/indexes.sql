-- InfoBrains Open Day Attendance - Secondary Indexes
-- Run AFTER schema.sql.
-- Note: MySQL does not support `CREATE INDEX IF NOT EXISTS`; run once on a fresh schema.
-- Note: `attendances.registration_number` is already indexed by `uq_registration`.
-- Note: `email_logs.attendance_id` is automatically indexed by InnoDB for its foreign key.

-- Admin search, filtering, and newest-first listing on attendances
CREATE INDEX idx_attendances_full_name ON attendances (full_name);
CREATE INDEX idx_attendances_specialty ON attendances (specialty);
CREATE INDEX idx_attendances_track ON attendances (track);
CREATE INDEX idx_attendances_level ON attendances (level);
CREATE INDEX idx_attendances_created_at_desc ON attendances (created_at DESC);
CREATE INDEX idx_attendances_email_status ON attendances (email_status);

-- Serverless rate-limit window lookups per hashed IP
CREATE INDEX idx_login_attempts_ip_time ON login_attempts (ip_hash, attempted_at);
