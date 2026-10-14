<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
header('Access-Control-Allow-Methods: DELETE, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'DELETE') respond(405, ['ok' => false, 'message' => 'Método no permitido.']);

const DB_DSN = 'mysql:host=127.0.0.1;port=3306;dbname=ionic_app;charset=utf8mb4';
const AUTH_SECRET = 'pausa-local-auth-change-this-secret';
$id = filter_var($_GET['id'] ?? null, FILTER_VALIDATE_INT);
if ($id === false || $id < 1) respond(422, ['ok' => false, 'message' => 'El id del check-in es obligatorio.']);

try {
    $pdo = new PDO(DB_DSN, 'root', '', [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    $user = authenticateUser($pdo);
    $statement = $pdo->prepare('DELETE FROM wellness_checkins WHERE id = :id AND user_id = :user_id');
    $statement->execute(['id' => $id, 'user_id' => $user['id']]);
    if ($statement->rowCount() !== 1) respond(404, ['ok' => false, 'message' => 'No se encontró el check-in.']);
    respond(200, ['ok' => true, 'message' => 'Check-in eliminado.', 'id' => $id]);
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    respond(500, ['ok' => false, 'message' => 'No se pudo eliminar el check-in.']);
}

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
