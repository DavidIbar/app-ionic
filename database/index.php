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

const STATIC_XAMPP_PORT = 80;
const STATIC_GRAPHQL_PORT = 4000;
const DB_DSN = 'mysql:host=127.0.0.1;port=3306;dbname=ionic_app;charset=utf8mb4';
const DB_USER = 'root';
const DB_PASSWORD = '';

$host = $_SERVER['HTTP_HOST'] ?? 'localhost';
$cleanHost = preg_replace('/:\d+$/', '', $host) ?: 'localhost';

try {
    $pdo = new PDO(DB_DSN, DB_USER, DB_PASSWORD, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);

    $totalUsers = (int) $pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
    $totalCheckins = (int) $pdo->query('SELECT COUNT(*) FROM wellness_checkins')->fetchColumn();
    $totalStudy = (int) $pdo->query('SELECT COUNT(*) FROM study_performance')->fetchColumn();

    echo json_encode([
        'ok' => true,
        'status' => 'online',
        'message' => 'Backend XAMPP REST (Puerto 80) y GraphQL (Puerto 4000) configurados correctamente.',
        'ports' => [
            'STATIC_XAMPP_PORT' => STATIC_XAMPP_PORT,
            'STATIC_GRAPHQL_PORT' => STATIC_GRAPHQL_PORT,
        ],
        'endpoints' => [
            'xampp_base' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/',
            'graphql' => "http://{$cleanHost}:" . STATIC_GRAPHQL_PORT . '/graphql',
            'graphql_php_fallback' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/graphql.php',
            'rest_paginator' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/paginator.php',
            'login' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/login.php',
            'register' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/register.php',
            'checkin_history' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/checkin_history.php',
            'save_checkin' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/save_checkin.php',
            'update_checkin' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/update_checkin.php',
            'delete_checkin' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/delete_checkin.php',
            'update_profile' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/update_profile.php',
            'admin_dashboard' => "http://{$cleanHost}:" . STATIC_XAMPP_PORT . '/ionic_api/admin_dashboard.php',
        ],
        'database' => [
            'name' => 'ionic_app',
            'total_users' => $totalUsers,
            'total_checkins' => $totalCheckins,
            'total_study_records' => $totalStudy,
        ],
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode([
        'ok' => false,
        'message' => 'Error al conectar con MySQL (ionic_app): ' . $e->getMessage(),
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
