-- =============================================================================
-- WARNING: LOCAL / DEVELOPMENT TESTING ONLY — DO NOT RUN IN PRODUCTION!
-- Contains clearly fake sample records to test queries, UI, and constraints.
-- =============================================================================

INSERT INTO attendances (
    full_name,
    registration_number,
    specialty,
    level,
    email,
    email_status,
    email_sent_at
) VALUES
    ('Test Student One', 'TEST-0001', 'INFORMATIQUE', 'L3', 'fake.student1@example.com', 'sent', CURRENT_TIMESTAMP),
    ('Test Student Two', 'TEST-0002', 'MATH', 'M1', 'fake.student2@example.com', 'pending', NULL),
    ('Test Student Three', 'TEST-0003', 'PHYS', 'L2', 'fake.student3@example.com', 'failed', NULL),
    ('Test Student Four', 'TEST-0004', 'CHIM', 'M2', 'fake.student4@example.com', 'sent', CURRENT_TIMESTAMP);

INSERT INTO email_logs (
    attendance_id,
    attempt_no,
    status,
    provider_message_id,
    error_message
)
SELECT id, 1, 'sent', 'fake_smtp_msg_0001', NULL
FROM attendances
WHERE registration_number = 'TEST-0001';

INSERT INTO email_logs (
    attendance_id,
    attempt_no,
    status,
    provider_message_id,
    error_message
)
SELECT id, 1, 'failed', NULL, 'Simulated delivery failure for local testing'
FROM attendances
WHERE registration_number = 'TEST-0003';

INSERT INTO login_attempts (ip_hash, success) VALUES
    ('0000000000000000000000000000000000000000000000000000000000000001', 0),
    ('0000000000000000000000000000000000000000000000000000000000000001', 1);
