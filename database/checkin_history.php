<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
header('Access-Control-Allow-Methods: GET, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'GET') { respond(405, ['ok' => false, 'message' => 'Método no permitido.']); }

const DB_DSN = 'mysql:host=127.0.0.1;port=3306;dbname=ionic_app;charset=utf8mb4';
const DB_USER = 'root';
const DB_PASSWORD = '';
const AUTH_SECRET = 'pausa-local-auth-change-this-secret';

$requestedUserId = filter_var($_GET['user_id'] ?? null, FILTER_VALIDATE_INT);
$from = validDate($_GET['from'] ?? null);
$to = validDate($_GET['to'] ?? null);
$limit = isset($_GET['limit']) ? max(1, min(1000, (int) $_GET['limit'])) : null;
$offset = isset($_GET['offset']) ? max(0, (int) $_GET['offset']) : 0;

if (!$requestedUserId || ($from === false && isset($_GET['from'])) || ($to === false && isset($_GET['to']))) {
    respond(422, ['ok' => false, 'message' => 'Usuario o rango de fechas inválido.']);
}

try {
    $pdo = new PDO(DB_DSN, DB_USER, DB_PASSWORD, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    $authenticatedUser = authenticateUser($pdo);
    $userId = $authenticatedUser['role'] === 'ADMIN' ? $requestedUserId : (int) $authenticatedUser['id'];
    $sql = 'SELECT c.id, c.user_id, c.name, c.email, c.age, c.role, c.energy, c.slept_well, c.mood, c.stress_level, c.movement_minutes, c.focus_level, c.note, c.created_at, p.score AS study_performance FROM wellness_checkins c LEFT JOIN study_performance p ON p.checkin_id = c.id WHERE c.user_id = :user_id';
    $params = ['user_id' => $userId];
    if ($from !== null) { $sql .= ' AND c.created_at >= :from_date'; $params['from_date'] = $from . ' 00:00:00'; }
    if ($to !== null) { $sql .= ' AND c.created_at < DATE_ADD(:to_date, INTERVAL 1 DAY)'; $params['to_date'] = $to . ' 00:00:00'; }
    $sql .= ' ORDER BY c.created_at ASC';
    if ($limit !== null) {
        $sql .= ' LIMIT :limit OFFSET :offset';
    }
    $statement = $pdo->prepare($sql);
    foreach ($params as $key => $val) {
        $statement->bindValue(":{$key}", $val);
    }
    if ($limit !== null) {
        $statement->bindValue(':limit', $limit, PDO::PARAM_INT);
        $statement->bindValue(':offset', $offset, PDO::PARAM_INT);
    }
    $statement->execute();
    $history = array_map(static function (array $row): array {
        $row['id'] = (int) $row['id']; $row['user_id'] = (int) $row['user_id']; $row['slept_well'] = (bool) $row['slept_well'];
        foreach (['age', 'mood', 'stress_level', 'movement_minutes', 'focus_level', 'study_performance'] as $key) { $row[$key] = $row[$key] === null ? null : (int) $row[$key]; }
        return $row;
    }, $statement->fetchAll());
    respond(200, ['ok' => true, 'history' => $history]);
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    respond(500, ['ok' => false, 'message' => 'No se pudo cargar el historial.']);
}

function validDate(?string $value): string|false|null
{
    if ($value === null || $value === '') { return null; }
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    return $date && $date->format('Y-m-d') === $value ? $value : false;
}

function authenticateUser(PDO $pdo): array
{
    $header = $_SERVER['HTTP_X_AUTH_TOKEN'] ?? '';
    if ($header === '') $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (str_starts_with(strtolower($header), 'bearer ')) $header = trim(substr($header, 7));
    $parts = explode('.', $header, 2);
    if (count($parts) !== 2) respond(401, ['ok' => false, 'message' => 'Se requiere autenticación.']);
    $expected = rtrim(strtr(base64_encode(hash_hmac('sha256', $parts[0], AUTH_SECRET, true)), '+/', '-_'), '=');
    if (!hash_equals($expected, $parts[1])) respond(401, ['ok' => false, 'message' => 'Token inválido.']);
    $encoded = strtr($parts[0], '-_', '+/');
    $encoded .= str_repeat('=', (4 - strlen($encoded) % 4) % 4);
    $payload = json_decode(base64_decode($encoded), true);
    if (!is_array($payload) || !isset($payload['sub'], $payload['exp']) || (int) $payload['exp'] < time()) {
        respond(401, ['ok' => false, 'message' => 'Token expirado.']);
    }
    $statement = $pdo->prepare('SELECT id, role FROM users WHERE id = :id AND is_active = 1 LIMIT 1');
    $statement->execute(['id' => (int) $payload['sub']]);
    $user = $statement->fetch();
    if (!$user) respond(401, ['ok' => false, 'message' => 'Usuario no autorizado.']);
    return $user;
}

function respond(int $statusCode, array $body): never
{
    http_response_code($statusCode);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
