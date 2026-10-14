CREATE DATABASE IF NOT EXISTS ionic_app
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ionic_app;

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('ADMIN', 'USER') NOT NULL DEFAULT 'USER',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS wellness_checkins (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT UNSIGNED NOT NULL,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL,
  age TINYINT UNSIGNED NULL,
  role VARCHAR(40) NOT NULL,
  energy ENUM('high', 'medium', 'low') NOT NULL,
  slept_well TINYINT(1) NOT NULL,
  mood TINYINT UNSIGNED NOT NULL,
  stress_level TINYINT UNSIGNED NOT NULL,
  movement_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  focus_level TINYINT UNSIGNED NOT NULL,
  note TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_checkins_user_date (user_id, created_at),
  CONSTRAINT fk_checkins_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_checkins_mood CHECK (mood BETWEEN 1 AND 5),
  CONSTRAINT chk_checkins_stress CHECK (stress_level BETWEEN 1 AND 5),
  CONSTRAINT chk_checkins_focus CHECK (focus_level BETWEEN 1 AND 5)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS study_performance (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  checkin_id BIGINT UNSIGNED NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  score TINYINT UNSIGNED NOT NULL,
  recorded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_performance_user_date (user_id, recorded_at),
  CONSTRAINT fk_performance_checkin FOREIGN KEY (checkin_id) REFERENCES wellness_checkins (id) ON DELETE CASCADE,
  CONSTRAINT fk_performance_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_performance_score CHECK (score BETWEEN 1 AND 5)
) ENGINE=InnoDB;

-- La contraseña temporal del usuario de prueba es: Cambiar123!
-- Genera un nuevo hash en PHP antes de usarlo en producción:
-- php -r "echo password_hash('TuPasswordSegura', PASSWORD_DEFAULT), PHP_EOL;"
-- Sustituye el valor de password_hash por el resultado del comando.
INSERT INTO users (name, email, password_hash, role)
VALUES ('Usuario de prueba', 'usuario@ejemplo.com', '$2y$10$NLG/G2lzybjWDaCmqXieSeyqwJwdcBF500AR4D/.hIMR4nCNRXu.q', 'USER');