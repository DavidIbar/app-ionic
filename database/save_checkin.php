<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
header('Access-Control-Allow-Methods: POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { respond(405, ['ok' => false, 'message' => 'Método no permitido.']); }

const DB_DSN = 'mysql:host=127.0.0.1;port=3306;dbname=ionic_app;charset=utf8mb4';
const DB_USER = 'root';
const DB_PASSWORD = '';
const AUTH_SECRET = 'pausa-local-auth-change-this-secret';
const APP_TIMEZONE = 'America/Mexico_City';

$payload = json_decode(file_get_contents('php://input'), true);
if (!is_array($payload)) { respond(400, ['ok' => false, 'message' => 'El cuerpo debe ser JSON válido.']); }

$userId = null;
$energy = (string) ($payload['energy'] ?? '');
$allowedEnergy = ['high', 'medium', 'low'];
$mood = filter_var($payload['mood'] ?? null, FILTER_VALIDATE_INT);
$stress = filter_var($payload['stress_level'] ?? null, FILTER_VALIDATE_INT);
$movement = filter_var($payload['movement_minutes'] ?? 0, FILTER_VALIDATE_INT);
$focus = filter_var($payload['focus_level'] ?? null, FILTER_VALIDATE_INT);
$studyScore = $payload['study_performance'] ?? null;

if (!in_array($energy, $allowedEnergy, true)
    || $mood === false || $mood < 1 || $mood > 5 || $stress === false || $stress < 1 || $stress > 5
    || $movement === false || $movement < 0 || $focus === false || $focus < 1 || $focus > 5) {
    respond(422, ['ok' => false, 'message' => 'Revisa los campos del check-in.']);
}

if ($studyScore !== null && (!is_int($studyScore) && !ctype_digit((string) $studyScore))) {
    respond(422, ['ok' => false, 'message' => 'El rendimiento de estudio debe ser un número.']);
}
$studyScore = $studyScore === null || $studyScore === '' ? null : (int) $studyScore;
if ($studyScore !== null && ($studyScore < 1 || $studyScore > 5)) {
    respond(422, ['ok' => false, 'message' => 'El rendimiento de estudio debe estar entre 1 y 5.']);
}

try {
    $pdo = new PDO(DB_DSN, DB_USER, DB_PASSWORD, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]);
    $pdo->beginTransaction();
    $authenticatedUser = authenticateUser($pdo);
    $userId = (int) $authenticatedUser['id'];
    $userStatement = $pdo->prepare('SELECT name, email FROM users WHERE id = :user_id AND is_active = 1');
    $userStatement->execute(['user_id' => $userId]);
    $user = $userStatement->fetch(PDO::FETCH_ASSOC);
    if (!$user) { $pdo->rollBack(); respond(403, ['ok' => false, 'message' => 'El usuario no es válido.']); }

    $today = new DateTimeImmutable('now', new DateTimeZone(APP_TIMEZONE));
    $startOfDay = $today->setTime(0, 0, 0)->format('Y-m-d H:i:s');
    $startOfNextDay = $today->modify('+1 day')->setTime(0, 0, 0)->format('Y-m-d H:i:s');
    $dailyCheckin = $pdo->prepare('SELECT id FROM wellness_checkins WHERE user_id = :user_id AND created_at >= :start_of_day AND created_at < :start_of_next_day LIMIT 1');
    $dailyCheckin->execute([
        'user_id' => $userId,
        'start_of_day' => $startOfDay,
        'start_of_next_day' => $startOfNextDay,
    ]);
    if ($dailyCheckin->fetchColumn() !== false) {
        $pdo->rollBack();
        respond(409, ['ok' => false, 'message' => 'Ya registraste tu check-in de hoy. Podrás volver a responder después de las 12:00 a. m. (hora del centro).']);
    }

    $statement = $pdo->prepare('INSERT INTO wellness_checkins (user_id, name, email, age, role, energy, slept_well, mood, stress_level, movement_minutes, focus_level, note) VALUES (:user_id, :name, :email, :age, :role, :energy, :slept_well, :mood, :stress, :movement, :focus, :note)');
    $statement->execute([
        'user_id' => $userId, 'name' => $user['name'], 'email' => $user['email'],
        'age' => $payload['age'] ?? null, 'role' => trim((string) ($payload['role'] ?? '')),
        'energy' => $energy, 'slept_well' => !empty($payload['slept_well']) ? 1 : 0,
        'mood' => $mood, 'stress' => $stress, 'movement' => $movement, 'focus' => $focus,
        'note' => trim((string) ($payload['note'] ?? '')) ?: null,
    ]);
    $checkinId = (int) $pdo->lastInsertId();
    if ($studyScore !== null) {
        $performance = $pdo->prepare('INSERT INTO study_performance (checkin_id, user_id, score) VALUES (:checkin_id, :user_id, :score)');
        $performance->execute(['checkin_id' => $checkinId, 'user_id' => $userId, 'score' => $studyScore]);
    }
    $pdo->commit();
    respond(201, ['ok' => true, 'message' => 'Check-in guardado.', 'id' => $checkinId]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) { $pdo->rollBack(); }
    error_log($exception->getMessage());
    respond(500, ['ok' => false, 'message' => 'No se pudo guardar el check-in.']);
}

function respond(int $statusCode, array $body): never
{
    http_response_code($statusCode);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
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