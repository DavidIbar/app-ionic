<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
header('Access-Control-Allow-Methods: POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(405, ['ok' => false, 'message' => 'Método no permitido.']);
}
        
const DB_HOST = '127.0.0.1';
const DB_NAME = 'ionic_app';
const DB_USER = 'root';
const DB_PASSWORD = '';
const AUTH_SECRET = 'pausa-local-auth-change-this-secret';

$payload = json_decode(file_get_contents('php://input'), true);

if (!is_array($payload)) {
    respond(400, ['ok' => false, 'message' => 'El cuerpo debe ser JSON válido.']);
}

$email = filter_var(trim((string) ($payload['email'] ?? '')), FILTER_VALIDATE_EMAIL);
$password = (string) ($payload['password'] ?? '');

if ($email === false || $password === '') {
    respond(422, ['ok' => false, 'message' => 'Correo y contraseña son obligatorios.']);
}

try {
    $pdo = new PDO(
        'mysql:host=' . DB_HOST . ';port=3306;dbname=' . DB_NAME . ';charset=utf8mb4',
        DB_USER,
        DB_PASSWORD,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]
    );

    $statement = $pdo->prepare(
        'SELECT id, name, email, password_hash, role, is_active
         FROM users
         WHERE email = :email
         LIMIT 1'
    );
    $statement->execute(['email' => strtolower($email)]);
    $user = $statement->fetch();

    if (!$user || !(bool) $user['is_active'] || !password_verify($password, $user['password_hash'])) {
        respond(401, ['ok' => false, 'message' => 'Correo o contraseña incorrectos.']);
    }

    respond(200, [
        'ok' => true,
        'message' => 'Inicio de sesión correcto.',
        'user' => [
            'id' => (int) $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role' => $user['role'] === 'ADMIN' ? 'ADMIN' : 'USER',
        ],
        'token' => createToken((int) $user['id'], $user['role']),
    ]);
} catch (PDOException $exception) {
    error_log($exception->getMessage());
    respond(500, ['ok' => false, 'message' => 'No se pudo procesar el inicio de sesión.']);
}

function createToken(int $userId, string $role): string
{
    $payload = base64url(json_encode(['sub' => $userId, 'role' => $role, 'exp' => time() + 86400], JSON_THROW_ON_ERROR));
    return $payload . '.' . base64url(hash_hmac('sha256', $payload, AUTH_SECRET, true));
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