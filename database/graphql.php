<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Auth-Token');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

const DB_DSN = 'mysql:host=127.0.0.1;port=3306;dbname=ionic_app;charset=utf8mb4';
const DB_USER = 'root';
const DB_PASSWORD = '';

try {
    $pdo = new PDO(DB_DSN, DB_USER, DB_PASSWORD, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    $rawBody = (string) file_get_contents('php://input');
    $payload = json_decode($rawBody, true);
    if (!is_array($payload)) {
        $payload = $_GET;
    }

    $query = (string) ($payload['query'] ?? '');
    $variables = is_array($payload['variables'] ?? null) ? $payload['variables'] : [];

    if (trim($query) === '') {
        echo json_encode([
            'data' => [
                'hello' => '¡Servidor GraphQL (XAMPP PHP) conectado exitosamente a MySQL (ionic_app)!',
            ],
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    $data = [];

    // Resolver: hello
    if (preg_match('/\bhello\b/', $query)) {
        $data['hello'] = '¡Servidor GraphQL conectado exitosamente a MySQL (ionic_app)!';
    }

    // Extraer parámetros combinando variables y argumentos inline si existen
    $limit = isset($variables['limit']) ? (int) $variables['limit'] : extractIntArg($query, 'limit', 50);
    $offset = isset($variables['offset']) ? (int) $variables['offset'] : extractIntArg($query, 'offset', 0);
    $search = isset($variables['search']) ? trim((string) $variables['search']) : extractStringArg($query, 'search', '');
    $role = isset($variables['role']) ? trim((string) $variables['role']) : extractStringArg($query, 'role', '');
    $energy = isset($variables['energy']) ? trim((string) $variables['energy']) : extractStringArg($query, 'energy', '');
    $userId = isset($variables['userId']) ? $variables['userId'] : extractStringArg($query, 'userId', '');

    $safeLimit = max(1, min(1000, $limit));
    $safeOffset = max(0, $offset);

    // Resolver: totalUsers
    if (preg_match('/\btotalUsers\b/', $query)) {
        $where = ['1=1'];
        $params = [];
        if ($search !== '') {
            $where[] = '(name LIKE :s1 OR email LIKE :s2)';
            $params['s1'] = "%{$search}%";
            $params['s2'] = "%{$search}%";
        }
        if ($role !== '') {
            $where[] = 'role = :role';
            $params['role'] = $role;
        }
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM users WHERE ' . implode(' AND ', $where));
        $stmt->execute($params);
        $data['totalUsers'] = (int) $stmt->fetchColumn();
    }

    // Resolver: users
    if (preg_match('/\busers\s*(\(|{)/', $query)) {
        $where = ['1=1'];
        $params = [];
        if ($search !== '') {
            $where[] = '(name LIKE :s1 OR email LIKE :s2)';
            $params['s1'] = "%{$search}%";
            $params['s2'] = "%{$search}%";
        }
        if ($role !== '') {
            $where[] = 'role = :role';
            $params['role'] = $role;
        }
        $sql = 'SELECT id, name, email, role, is_active, created_at, updated_at FROM users WHERE '
            . implode(' AND ', $where)
            . ' ORDER BY id ASC LIMIT :limit OFFSET :offset';
        $stmt = $pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue(":{$k}", $v);
        }
        $stmt->bindValue(':limit', $safeLimit, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $safeOffset, PDO::PARAM_INT);
        $stmt->execute();
        $data['users'] = array_map(static function (array $row): array {
            $row['id'] = (string) $row['id'];
            $row['is_active'] = (int) $row['is_active'];
            return $row;
        }, $stmt->fetchAll());
    }

    // Resolver: totalCheckins
    if (preg_match('/\btotalCheckins\b/', $query)) {
        $where = ['1=1'];
        $params = [];
        if ($userId !== '' && $userId !== null) {
            $where[] = 'user_id = :user_id';
            $params['user_id'] = (int) $userId;
        }
        if ($energy !== '') {
            $where[] = 'energy = :energy';
            $params['energy'] = $energy;
        }
        if ($search !== '') {
            $where[] = '(name LIKE :s1 OR email LIKE :s2 OR note LIKE :s3)';
            $params['s1'] = "%{$search}%";
            $params['s2'] = "%{$search}%";
            $params['s3'] = "%{$search}%";
        }
        $stmt = $pdo->prepare('SELECT COUNT(*) FROM wellness_checkins WHERE ' . implode(' AND ', $where));
        $stmt->execute($params);
        $data['totalCheckins'] = (int) $stmt->fetchColumn();
    }

    // Resolver: checkins
    if (preg_match('/\bcheckins\s*(\(|{)/', $query)) {
        $where = ['1=1'];
        $params = [];
        if ($userId !== '' && $userId !== null) {
            $where[] = 'user_id = :user_id';
            $params['user_id'] = (int) $userId;
        }
        if ($energy !== '') {
            $where[] = 'energy = :energy';
            $params['energy'] = $energy;
        }
        if ($search !== '') {
            $where[] = '(name LIKE :s1 OR email LIKE :s2 OR note LIKE :s3)';
            $params['s1'] = "%{$search}%";
            $params['s2'] = "%{$search}%";
            $params['s3'] = "%{$search}%";
        }
        $sql = 'SELECT * FROM wellness_checkins WHERE '
            . implode(' AND ', $where)
            . ' ORDER BY id DESC LIMIT :limit OFFSET :offset';
        $stmt = $pdo->prepare($sql);
        foreach ($params as $k => $v) {
            $stmt->bindValue(":{$k}", $v);
        }
        $stmt->bindValue(':limit', $safeLimit, PDO::PARAM_INT);
        $stmt->bindValue(':offset', $safeOffset, PDO::PARAM_INT);
        $stmt->execute();
        $data['checkins'] = array_map(static function (array $row): array {
            $row['id'] = (string) $row['id'];
            $row['user_id'] = (string) $row['user_id'];
            $row['age'] = $row['age'] === null ? null : (int) $row['age'];
            $row['slept_well'] = (int) $row['slept_well'];
            $row['mood'] = (int) $row['mood'];
            $row['stress_level'] = (int) $row['stress_level'];
            $row['movement_minutes'] = (int) $row['movement_minutes'];
            $row['focus_level'] = (int) $row['focus_level'];
            return $row;
        }, $stmt->fetchAll());
    }

    echo json_encode(['data' => $data], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'errors' => [
            ['message' => 'Error en GraphQL: ' . $e->getMessage()],
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}

function extractIntArg(string $query, string $name, int $default): int
{
    if (preg_match('/\b' . preg_quote($name, '/') . '\s*:\s*(\d+)/', $query, $matches)) {
        return (int) $matches[1];
    }
    return $default;
}

function extractStringArg(string $query, string $name, string $default): string
{
    if (preg_match('/\b' . preg_quote($name, '/') . '\s*:\s*"([^"]*)"/', $query, $matches)) {
        return trim($matches[1]);
    }
    return $default;
}
