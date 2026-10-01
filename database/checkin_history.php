<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type');
header('Access-Control-Allow-Methods: GET, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'GET') { respond(405, ['ok' => false, 'message' => 'Método no permitido.']); }

const DB_DSN = 'mysql:host=127.0.0.1;port=3304;dbname=ionic_app;charset=utf8mb4';
const DB_USER = 'root';
const DB_PASSWORD = '';

$userId = filter_var($_GET['user_id'] ?? null, FILTER_VALIDATE_INT);
$from = validDate($_GET['from'] ?? null);
$to = validDate($_GET['to'] ?? null);
if (!$userId || ($from === false && isset($_GET['from'])) || ($to === false && isset($_GET['to']))) {
    respond(422, ['ok' => false, 'message' => 'Usuario o rango de fechas inválido.']);
}

try {
    $pdo = new PDO(DB_DSN, DB_USER, DB_PASSWORD, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    $sql = 'SELECT c.id, c.user_id, c.name, c.email, c.age, c.role, c.energy, c.slept_well, c.mood, c.stress_level, c.movement_minutes, c.focus_level, c.note, c.created_at, p.score AS study_performance FROM wellness_checkins c LEFT JOIN study_performance p ON p.checkin_id = c.id WHERE c.user_id = :user_id';
    $params = ['user_id' => $userId];
    if ($from !== null) { $sql .= ' AND c.created_at >= :from_date'; $params['from_date'] = $from . ' 00:00:00'; }
    if ($to !== null) { $sql .= ' AND c.created_at < DATE_ADD(:to_date, INTERVAL 1 DAY)'; $params['to_date'] = $to . ' 00:00:00'; }
    $sql .= ' ORDER BY c.created_at ASC';
    $statement = $pdo->prepare($sql);
    $statement->execute($params);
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

function respond(int $statusCode, array $body): never
{
    http_response_code($statusCode);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}