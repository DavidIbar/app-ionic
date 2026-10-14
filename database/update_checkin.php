<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
header('Access-Control-Allow-Methods: PUT, PATCH, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if (!in_array($_SERVER['REQUEST_METHOD'], ['PUT', 'PATCH'], true)) {
    respond(405, ['ok' => false, 'message' => 'Método no permitido.']);
}

const DB_DSN = 'mysql:host=127.0.0.1;port=3306;dbname=ionic_app;charset=utf8mb4';
const AUTH_SECRET = 'pausa-local-auth-change-this-secret';
$payload = json_decode(file_get_contents('php://input'), true);
if (!is_array($payload)) respond(400, ['ok' => false, 'message' => 'El cuerpo debe ser JSON válido.']);

$id = filter_var($payload['id'] ?? null, FILTER_VALIDATE_INT);
if ($id === false || $id < 1) respond(422, ['ok' => false, 'message' => 'El id del check-in es obligatorio.']);

$required = ['age', 'role', 'energy', 'slept_well', 'mood', 'stress_level', 'movement_minutes', 'focus_level', 'note', 'study_performance'];
if ($_SERVER['REQUEST_METHOD'] === 'PUT' && array_diff($required, array_keys($payload))) {
    respond(422, ['ok' => false, 'message' => 'PUT requiere todos los campos editables del check-in.']);
}
$allowed = array_flip($required);
$changes = array_intersect_key($payload, $allowed);
if (!$changes) respond(422, ['ok' => false, 'message' => 'PATCH requiere al menos un campo editable.']);

try {
    $pdo = new PDO(DB_DSN, 'root', '', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $user = authenticateUser($pdo);
    $statement = $pdo->prepare(
        'SELECT c.*, p.score AS study_performance
         FROM wellness_checkins c LEFT JOIN study_performance p ON p.checkin_id = c.id
         WHERE c.id = :id AND c.user_id = :user_id LIMIT 1',
    );
    $statement->execute(['id' => $id, 'user_id' => $user['id']]);
    $current = $statement->fetch();
    if (!$current) respond(404, ['ok' => false, 'message' => 'No se encontró el check-in.']);

    $effective = $current;
    foreach ($changes as $key => $value) $effective[$key] = $value;
    validateCheckin($effective);

    $pdo->beginTransaction();
    $fields = ['age', 'role', 'energy', 'slept_well', 'mood', 'stress_level', 'movement_minutes', 'focus_level', 'note'];
    $set = [];
    $params = ['id' => $id, 'user_id' => $user['id']];
    foreach ($fields as $field) {
        if (array_key_exists($field, $changes)) {
            $set[] = "$field = :$field";
            $params[$field] = $effective[$field];
        }
    }
    if ($set) {
        $update = $pdo->prepare('UPDATE wellness_checkins SET ' . implode(', ', $set) . ' WHERE id = :id AND user_id = :user_id');
        $update->execute($params);
    }

    if (array_key_exists('study_performance', $changes)) {
        $score = $effective['study_performance'];
        if ($score === null || $score === '') {
            $pdo->prepare('DELETE FROM study_performance WHERE checkin_id = :id AND user_id = :user_id')
                ->execute(['id' => $id, 'user_id' => $user['id']]);
        } else {
            $existingPerformance = $pdo->prepare(
                'SELECT id FROM study_performance WHERE checkin_id = :checkin_id AND user_id = :user_id LIMIT 1',
            );
            $existingPerformance->execute(['checkin_id' => $id, 'user_id' => $user['id']]);
            $performanceId = $existingPerformance->fetchColumn();
            if ($performanceId !== false) {
                $performance = $pdo->prepare('UPDATE study_performance SET score = :score WHERE id = :id');
                $performance->execute(['score' => (int) $score, 'id' => $performanceId]);
            } else {
                $performance = $pdo->prepare(
                    'INSERT INTO study_performance (checkin_id, user_id, score) VALUES (:checkin_id, :user_id, :score)',
                );
                $performance->execute(['checkin_id' => $id, 'user_id' => $user['id'], 'score' => (int) $score]);
            }
        }
    }
    $pdo->commit();

    $result = $pdo->prepare(
        'SELECT c.id, c.user_id, c.name, c.email, c.age, c.role, c.energy, c.slept_well,
                c.mood, c.stress_level, c.movement_minutes, c.focus_level, c.note, c.created_at,
                p.score AS study_performance
         FROM wellness_checkins c LEFT JOIN study_performance p ON p.checkin_id = c.id
         WHERE c.id = :id AND c.user_id = :user_id',
    );
    $result->execute(['id' => $id, 'user_id' => $user['id']]);
    $checkin = $result->fetch();
    foreach (['id', 'user_id', 'age', 'mood', 'stress_level', 'movement_minutes', 'focus_level', 'study_performance'] as $field) {
        $checkin[$field] = $checkin[$field] === null ? null : (int) $checkin[$field];
    }
    $checkin['slept_well'] = (bool) $checkin['slept_well'];
    respond(200, ['ok' => true, 'message' => 'Check-in actualizado.', 'checkin' => $checkin]);
} catch (PDOException $exception) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    error_log($exception->getMessage());
    respond(500, ['ok' => false, 'message' => 'No se pudo actualizar el check-in.']);
}

function validateCheckin(array $value): void
{
    $energy = (string) ($value['energy'] ?? '');
    $ints = ['mood' => [1, 5], 'stress_level' => [1, 5], 'movement_minutes' => [0, 180], 'focus_level' => [1, 5]];
    if (!in_array($energy, ['high', 'medium', 'low'], true)
        || !is_boolish($value['slept_well'] ?? null)
        || !is_string($value['role']) || mb_strlen($value['role']) > 40
        || ($value['age'] !== null && (!is_numeric($value['age']) || (int) $value['age'] < 0 || (int) $value['age'] > 255))
        || ($value['note'] !== null && !is_string($value['note']))) {
        respond(422, ['ok' => false, 'message' => 'Revisa los campos del check-in.']);
    }
    foreach ($ints as $field => [$min, $max]) {
        if (filter_var($value[$field] ?? null, FILTER_VALIDATE_INT) === false
            || (int) $value[$field] < $min || (int) $value[$field] > $max) {
            respond(422, ['ok' => false, 'message' => 'Revisa los campos del check-in.']);
        }
    }
    $score = $value['study_performance'];
    if ($score !== null && $score !== '' && (filter_var($score, FILTER_VALIDATE_INT) === false || (int) $score < 1 || (int) $score > 5)) {
        respond(422, ['ok' => false, 'message' => 'El rendimiento de estudio debe estar entre 1 y 5.']);
    }
}

function is_boolish(mixed $value): bool { return in_array($value, [true, false, 0, 1, '0', '1'], true); }

function authenticateUser(PDO $pdo): array
{
    $header = $_SERVER['HTTP_X_AUTH_TOKEN'] ?? $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (str_starts_with(strtolower($header), 'bearer ')) $header = trim(substr($header, 7));
    $parts = explode('.', $header, 2);
    if (count($parts) !== 2) respond(401, ['ok' => false, 'message' => 'Se requiere autenticación.']);
    $expected = rtrim(strtr(base64_encode(hash_hmac('sha256', $parts[0], AUTH_SECRET, true)), '+/', '-_'), '=');
    if (!hash_equals($expected, $parts[1])) respond(401, ['ok' => false, 'message' => 'Token inválido.']);
    $encoded = strtr($parts[0], '-_', '+/') . str_repeat('=', (4 - strlen($parts[0]) % 4) % 4);
    $token = json_decode(base64_decode($encoded), true);
    if (!is_array($token) || !isset($token['sub'], $token['exp']) || (int) $token['exp'] < time()) {
        respond(401, ['ok' => false, 'message' => 'Token expirado.']);
    }
    $statement = $pdo->prepare('SELECT id, role FROM users WHERE id = :id AND is_active = 1 LIMIT 1');
    $statement->execute(['id' => (int) $token['sub']]);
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
