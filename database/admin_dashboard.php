<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
header('Access-Control-Allow-Methods: GET, OPTIONS');

const AUTH_SECRET = 'pausa-local-auth-change-this-secret';
const DB_DSN = 'mysql:host=127.0.0.1;port=3306;dbname=ionic_app;charset=utf8mb4';

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'GET') { respond(405, ['ok' => false, 'message' => 'Método no permitido.']); }

try {
    $pdo = new PDO(DB_DSN, 'root', '', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $admin = authenticateAdmin($pdo);
    $users = $pdo->query('SELECT id, name, email, role, is_active, created_at FROM users ORDER BY created_at DESC')->fetchAll();
    $records = $pdo->query(
        'SELECT c.id, c.user_id, u.name AS user_name, u.email AS user_email, u.role AS user_role,
                c.energy, c.slept_well, c.mood, c.stress_level, c.focus_level, c.created_at,
                p.score AS study_performance
         FROM wellness_checkins c
         INNER JOIN users u ON u.id = c.user_id
         LEFT JOIN study_performance p ON p.checkin_id = c.id
         ORDER BY c.created_at DESC',
    )->fetchAll();
    $stats = $pdo->query(
        'SELECT
          (SELECT COUNT(*) FROM users) AS total_users,
          (SELECT COUNT(*) FROM wellness_checkins) AS total_checkins,
          (SELECT COUNT(*) FROM study_performance) AS total_study_records,
          (SELECT COALESCE(ROUND(AVG(mood), 1), 0) FROM wellness_checkins) AS average_mood,
          (SELECT COALESCE(ROUND(AVG(score), 1), 0) FROM study_performance) AS average_study_performance',
    )->fetch();

    respond(200, [
        'ok' => true,
        'admin_id' => $admin['id'],
        'users' => $users,
        'records' => $records,
        'stats' => $stats,
    ]);
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    respond(500, ['ok' => false, 'message' => 'No se pudo cargar el panel administrativo.']);
} catch (RuntimeException $exception) {
    respond(401, ['ok' => false, 'message' => $exception->getMessage()]);
}

function authenticateAdmin(PDO $pdo): array
{
    $header = $_SERVER['HTTP_X_AUTH_TOKEN'] ?? '';
    if ($header !== '') {
        $header = 'Bearer ' . $header;
    } else {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    }
    if (!preg_match('/^Bearer\s+(.+)$/i', $header, $matches)) {
        throw new RuntimeException('Se requiere autenticación.');
    }
    $parts = explode('.', $matches[1], 2);
    if (count($parts) !== 2) throw new RuntimeException('Token inválido.');
    $expected = base64url(hash_hmac('sha256', $parts[0], AUTH_SECRET, true));
    if (!hash_equals($expected, $parts[1])) throw new RuntimeException('Token inválido.');
    $encodedPayload = strtr($parts[0], '-_', '+/');
    $encodedPayload .= str_repeat('=', (4 - strlen($encodedPayload) % 4) % 4);
    $payload = json_decode(base64_decode($encodedPayload), true);
    if (!is_array($payload) || !isset($payload['sub'], $payload['exp']) || (int) $payload['exp'] < time()) {
        throw new RuntimeException('Token expirado.');
    }
    $statement = $pdo->prepare('SELECT id, role FROM users WHERE id = :id AND is_active = 1 LIMIT 1');
    $statement->execute(['id' => (int) $payload['sub']]);
    $user = $statement->fetch();
    if (!$user || $user['role'] !== 'ADMIN') throw new RuntimeException('No tienes permisos de administrador.');
    return $user;
}

function base64url(string $value): string
{
    return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
}

function respond(int $statusCode, array $body): never
{
    http_response_code($statusCode);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
