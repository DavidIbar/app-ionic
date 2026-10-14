-- Demo data for the third tab charts.
-- Account: juan.perez@ejemplo.com
-- Password: Cambiar123!
-- This script is repeatable: it replaces only this demo user's records.

USE ionic_app;

START TRANSACTION;

INSERT INTO users (name, email, password_hash, role, is_active)
VALUES (
  'Juan Perez',
  'juan.perez@ejemplo.com',
  '$2y$10$uiVRcE9ZnAWUaWErPQ.W6uKsWKtKvV7fjDuFBJ8D1r4y6O6tEMHgS',
  'USER',
  1
)
ON DUPLICATE KEY UPDATE
  name = 'Juan Perez',
  role = 'USER',
  is_active = 1;

SET @juan_id = (SELECT id FROM users WHERE email = 'juan.perez@ejemplo.com' LIMIT 1);

DELETE FROM study_performance WHERE user_id = @juan_id;
DELETE FROM wellness_checkins WHERE user_id = @juan_id;

CREATE TEMPORARY TABLE demo_daily_scores (
  checkin_date DATE NOT NULL PRIMARY KEY,
  study_score TINYINT UNSIGNED NOT NULL
);

INSERT INTO demo_daily_scores (checkin_date, study_score) VALUES
  ('2026-09-21', 2),
  ('2026-09-22', 3),
  ('2026-09-23', 3),
  ('2026-09-24', 4),
  ('2026-09-25', 3),
  ('2026-09-26', 4),
  ('2026-09-27', 4),
  ('2026-09-28', 5),
  ('2026-09-29', 4),
  ('2026-09-30', 4),
  ('2026-10-01', 5),
  ('2026-10-02', 4),
  ('2026-10-03', 5),
  ('2026-10-04', 5),
  ('2026-10-05', 5);

INSERT INTO wellness_checkins (
  user_id, name, email, age, role, energy, slept_well, mood,
  stress_level, movement_minutes, focus_level, note, created_at
)
SELECT
  @juan_id,
  'Juan Perez',
  'juan.perez@ejemplo.com',
  21,
  'Student',
  CASE
    WHEN DAY(checkin_date) IN (21, 22) THEN 'low'
    WHEN DAY(checkin_date) IN (23, 24, 25, 26) THEN 'medium'
    ELSE 'high'
  END,
  CASE
    WHEN DAY(checkin_date) IN (21, 22, 25, 29, 30, 2) THEN 0
    ELSE 1
  END,
  CASE
    WHEN DAY(checkin_date) IN (21, 22) THEN 2
    WHEN DAY(checkin_date) IN (23, 24, 25, 26, 27, 29, 30, 2) THEN 3
    ELSE 4
  END,
  CASE
    WHEN DAY(checkin_date) IN (21, 22, 23) THEN 5
    WHEN DAY(checkin_date) IN (24, 25, 26, 29, 30, 2) THEN 3
    ELSE 2
  END,
  CASE
    WHEN DAY(checkin_date) IN (21, 22) THEN 10
    WHEN DAY(checkin_date) IN (23, 24, 25, 26, 27) THEN 20
    ELSE 30
  END,
  CASE
    WHEN DAY(checkin_date) IN (21, 22) THEN 2
    WHEN DAY(checkin_date) IN (23, 24, 25, 26, 27, 29, 30, 2) THEN 3
    ELSE 4
  END,
  CASE
    WHEN DAY(checkin_date) IN (21, 22) THEN 'Inicio de la rutina'
    WHEN DAY(checkin_date) IN (28, 1, 3, 4, 5) THEN 'Mejor concentración y constancia'
    ELSE 'Manteniendo el hábito'
  END,
  TIMESTAMP(checkin_date, '18:00:00')
FROM demo_daily_scores;

INSERT INTO study_performance (checkin_id, user_id, score, recorded_at)
SELECT
  c.id,
  c.user_id,
  s.study_score,
  c.created_at
FROM wellness_checkins c
JOIN demo_daily_scores s ON s.checkin_date = DATE(c.created_at)
WHERE c.user_id = @juan_id;

DROP TEMPORARY TABLE demo_daily_scores;

COMMIT;

SELECT
  u.id,
  u.name,
  u.email,
  'Cambiar123!' AS password,
  COUNT(c.id) AS checkin_count
FROM users u
LEFT JOIN wellness_checkins c ON c.user_id = u.id
WHERE u.email = 'juan.perez@ejemplo.com'
GROUP BY u.id, u.name, u.email;
