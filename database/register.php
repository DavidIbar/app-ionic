<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
header('Access-Control-Allow-Methods: POST, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') { http_response_code(204); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { respond(405, ['ok' => false, 'message' => 'Método no permitido.']); }

$payload = json_decode(file_get_contents('php://input'), true);
if (!is_array($payload)) { respond(400, ['ok' => false, 'message' => 'El cuerpo debe ser JSON válido.']); }

$name = trim((string) ($payload['name'] ?? ''));
$email = filter_var(trim((string) ($payload['email'] ?? '')), FILTER_VALIDATE_EMAIL);
$password = (string) ($payload['password'] ?? '');

if ($name === '' || mb_strlen($name) > 120 || $email === false || strlen($password) < 8) {
    respond(422, ['ok' => false, 'message' => 'Nombre, correo y una contraseña de al menos 8 caracteres son obligatorios.']);
}

try {
    $pdo = new PDO(
        'mysql:host=127.0.0.1;port=3306;dbname=ionic_app;charset=utf8mb4',
        'root',
        '',
        [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false],
    );
    $statement = $pdo->prepare(
        'INSERT INTO users (name, email, password_hash, role) VALUES (:name, :email, :password_hash, \'USER\')',
    );
    $statement->execute([
        'name' => $name,
        'email' => strtolower((string) $email),
        'password_hash' => password_hash($password, PASSWORD_DEFAULT),
    ]);
    respond(201, ['ok' => true, 'message' => 'Cuenta creada correctamente.']);
} catch (PDOException $exception) {
    if ((int) $exception->errorInfo[1] === 1062) {
        respond(409, ['ok' => false, 'message' => 'Ya existe una cuenta con ese correo.']);
    }
    error_log($exception->getMessage());
    respond(500, ['ok' => false, 'message' => 'No se pudo crear la cuenta.']);
}

function respond(int $statusCode, array $body): never
{
    http_response_code($statusCode);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
