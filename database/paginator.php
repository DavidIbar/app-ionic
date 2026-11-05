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
const STATIC_XAMPP_PORT = 80;
const STATIC_GRAPHQL_PORT = 4000;

$startTime = microtime(true);

try {
    $pdo = new PDO(DB_DSN, DB_USER, DB_PASSWORD, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    $input = $_GET;
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
        $json = json_decode((string) file_get_contents('php://input'), true);
        if (is_array($json)) {
            $input = array_merge($input, $json);
        }
    }

    $mode = strtolower(trim((string) ($input['mode'] ?? 'users')));
    $limit = max(1, min(1000, (int) ($input['limit'] ?? 25)));
    $offset = max(0, (int) ($input['offset'] ?? 0));
    $search = trim((string) ($input['search'] ?? ''));
    $role = trim((string) ($input['role'] ?? ''));
    $energy = trim((string) ($input['energy'] ?? ''));
    $userId = isset($input['userId']) && $input['userId'] !== '' ? (int) $input['userId'] : null;

    if ($mode === 'checkins') {
        $where = ['1=1'];
        $params = [];

        if ($userId !== null && $userId > 0) {
            $where[] = 'user_id = :user_id';
            $params['user_id'] = $userId;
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

        $whereSql = implode(' AND ', $where);

        $countStmt = $pdo->prepare("SELECT COUNT(*) FROM wellness_checkins WHERE {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $dataStmt = $pdo->prepare(
            "SELECT id, user_id, name, email, age, role, energy, slept_well, mood, stress_level, movement_minutes, focus_level, note, created_at
             FROM wellness_checkins
             WHERE {$whereSql}
             ORDER BY id DESC
             LIMIT :limit OFFSET :offset"
        );
        foreach ($params as $key => $val) {
            $dataStmt->bindValue(":{$key}", $val);
        }
        $dataStmt->bindValue(':limit', $limit, PDO::PARAM_INT);
        $dataStmt->bindValue(':offset', $offset, PDO::PARAM_INT);
        $dataStmt->execute();

        $checkins = array_map(static function (array $row): array {
            $row['id'] = (string) $row['id'];
            $row['user_id'] = (string) $row['user_id'];
            $row['age'] = $row['age'] === null ? null : (int) $row['age'];
            $row['slept_well'] = (int) $row['slept_well'];
            $row['mood'] = (int) $row['mood'];
            $row['stress_level'] = (int) $row['stress_level'];
            $row['movement_minutes'] = (int) $row['movement_minutes'];
            $row['focus_level'] = (int) $row['focus_level'];
            return $row;
        }, $dataStmt->fetchAll());

        $latencyMs = (int) round((microtime(true) - $startTime) * 1000);
        echo json_encode([
            'ok' => true,
            'mode' => 'checkins',
            'totalCheckins' => $total,
            'total' => $total,
            'limit' => $limit,
            'offset' => $offset,
            'page' => (int) floor($offset / $limit) + 1,
            'totalPages' => max(1, (int) ceil($total / $limit)),
            'responseTimeMs' => $latencyMs,
            'ports' => [
                'xampp' => STATIC_XAMPP_PORT,
                'graphql' => STATIC_GRAPHQL_PORT,
            ],
            'checkins' => $checkins,
        ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }

    // Default: users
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

    $whereSql = implode(' AND ', $where);

    $countStmt = $pdo->prepare("SELECT COUNT(*) FROM users WHERE {$whereSql}");
    $countStmt->execute($params);
    $total = (int) $countStmt->fetchColumn();

    $dataStmt = $pdo->prepare(
        "SELECT id, name, email, role, is_active, created_at, updated_at
         FROM users
         WHERE {$whereSql}
         ORDER BY id ASC
         LIMIT :limit OFFSET :offset"
    );
    foreach ($params as $key => $val) {
        $dataStmt->bindValue(":{$key}", $val);
    }
    $dataStmt->bindValue(':limit', $limit, PDO::PARAM_INT);
    $dataStmt->bindValue(':offset', $offset, PDO::PARAM_INT);
    $dataStmt->execute();

    $users = array_map(static function (array $row): array {
        $row['id'] = (string) $row['id'];
        $row['is_active'] = (int) $row['is_active'];
        return $row;
    }, $dataStmt->fetchAll());

    $latencyMs = (int) round((microtime(true) - $startTime) * 1000);
    echo json_encode([
        'ok' => true,
        'mode' => 'users',
        'totalUsers' => $total,
        'total' => $total,
        'limit' => $limit,
        'offset' => $offset,
        'page' => (int) floor($offset / $limit) + 1,
        'totalPages' => max(1, (int) ceil($total / $limit)),
        'responseTimeMs' => $latencyMs,
        'ports' => [
            'xampp' => STATIC_XAMPP_PORT,
            'graphql' => STATIC_GRAPHQL_PORT,
        ],
        'users' => $users,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'message' => 'Error al paginar datos: ' . $e->getMessage(),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
