USE ionic_app;

INSERT INTO users (name, email, password_hash, role, is_active)
VALUES (
  'Administrador',
  'admin@ejemplo.com',
  '$2y$10$N5wUtCcHRHk27BbHdru6N.ZaH8u0A.kNcfDxEP2qGLR46gBm5IFCO',
  'ADMIN',
  1
)
ON DUPLICATE KEY UPDATE
  role = 'ADMIN',
  is_active = 1;
