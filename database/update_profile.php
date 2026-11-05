<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
header('Access-Control-Allow-Methods: PUT, PATCH, POST, OPTIONS');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if (!in_array($_SERVER['REQUEST_METHOD'] ?? '', ['PUT', 'PATCH', 'POST'], true)) {
    respond(405, ['ok' => false, 'message' => 'Método no permitido.']);
}

const DB_DSN = 'mysql:host=127.0.0.1;port=3306;dbname=ionic_app;charset=utf8mb4';
const DB_USER = 'root';
const DB_PASSWORD = '';
const AUTH_SECRET = 'pausa-local-auth-change-this-secret';

$payload = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($payload)) {
    respond(400, ['ok' => false, 'message' => 'El cuerpo debe ser JSON válido.']);
}

$name = trim((string) ($payload['name'] ?? ''));
$email = filter_var(trim((string) ($payload['email'] ?? '')), FILTER_VALIDATE_EMAIL);

if ($name === '' || mb_strlen($name) > 120 || $email === false) {
    respond(422, ['ok' => false, 'message' => 'Nombre válido (máx. 120 caracteres) y correo electrónico son obligatorios.']);
}

try {
    $pdo = new PDO(DB_DSN, DB_USER, DB_PASSWORD, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    $authenticatedUser = authenticateUser($pdo);
    $userId = (int) $authenticatedUser['id'];
    $normalizedEmail = strtolower((string) $email);

    $updateStmt = $pdo->prepare(
        'UPDATE users
         SET name = :name, email = :email, updated_at = CURRENT_TIMESTAMP
         WHERE id = :id AND is_active = 1'
    );
    $updateStmt->execute([
        'name' => $name,
        'email' => $normalizedEmail,
        'id' => $userId,
    ]);

    // Actualizar también el nombre y correo reflejados en check-ins del usuario
    $syncCheckinsStmt = $pdo->prepare(
        'UPDATE wellness_checkins
         SET name = :name, email = :email
         WHERE user_id = :user_id'
    );
    $syncCheckinsStmt->execute([
        'name' => $name,
        'email' => $normalizedEmail,
        'user_id' => $userId,
    ]);

    respond(200, [
        'ok' => true,
        'message' => 'Perfil actualizado correctamente en el servidor.',
        'user' => [
            'id' => $userId,
            'name' => $name,
            'email' => $normalizedEmail,
            'role' => $authenticatedUser['role'] === 'ADMIN' ? 'ADMIN' : 'USER',
        ],
    ]);
} catch (PDOException $exception) {
    if ((int) ($exception->errorInfo[1] ?? 0) === 1062) {
        respond(409, ['ok' => false, 'message' => 'Ese correo electrónico ya está registrado por otro usuario.']);
    }
    error_log($exception->getMessage());
    respond(500, ['ok' => false, 'message' => 'No se pudo actualizar el perfil en el servidor.']);
}

function authenticateUser(PDO $pdo): array
{
    $header = $_SERVER['HTTP_X_AUTH_TOKEN'] ?? '';
    if ($header === '') {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    }
    if (str_starts_with(strtolower($header), 'bearer ')) {
        $header = trim(substr($header, 7));
    }
    $parts = explode('.', $header, 2);
    if (count($parts) !== 2) {
        respond(401, ['ok' => false, 'message' => 'Se requiere autenticación.']);
    }
    $expected = rtrim(strtr(base64_encode(hash_hmac('sha256', $parts[0], AUTH_SECRET, true)), '+/', '-_'), '=');
    if (!hash_equals($expected, $parts[1])) {
        respond(401, ['ok' => false, 'message' => 'Token inválido.']);
    }
    $encoded = strtr($parts[0], '-_', '+/') . str_repeat('=', (4 - strlen($parts[0]) % 4) % 4);
    $token = json_decode((string) base64_decode($encoded), true);
    if (!is_array($token) || !isset($token['sub'], $token['exp']) || (int) $token['exp'] < time()) {
        respond(401, ['ok' => false, 'message' => 'Token expirado.']);
    }
    $statement = $pdo->prepare('SELECT id, role FROM users WHERE id = :id AND is_active = 1 LIMIT 1');
    $statement->execute(['id' => (int) $token['sub']]);
    $user = $statement->fetch();
    if (!$user) {
        respond(401, ['ok' => false, 'message' => 'Usuario no autorizado.']);
    }
    return $user;
}

function respond(int $statusCode, array $body): never
{
    http_response_code($statusCode);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
