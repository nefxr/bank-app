<?php
/**
 * Подключение к базе данных "bank" (MySQLi, prepared statements).
 * Единая точка доступа всех API-скриптов к СУБД.
 */

declare(strict_types=1);

session_start();

define('DB_HOST', 'localhost');
define('DB_NAME', 'bank');
define('DB_USER', 'root');
define('DB_PASS', '');

header('Content-Type: application/json; charset=utf-8');

function db_connect(): mysqli
{
    static $mysqli = null;

    if ($mysqli instanceof mysqli) {
        return $mysqli;
    }

    mysqli_report(MYSQLI_REPORT_ERROR | MYSQLI_REPORT_STRICT);

    try {
        $mysqli = new mysqli(DB_HOST, DB_USER, DB_PASS, DB_NAME);
        $mysqli->set_charset('utf8mb4');
    } catch (mysqli_sql_exception $e) {
        http_response_code(500);
        echo json_encode(['success' => false, 'message' => 'Ошибка подключения к базе данных'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    return $mysqli;
}

function db_query(string $sql, array $params = [], string $types = ''): mysqli_stmt
{
    $mysqli = db_connect();
    $stmt = $mysqli->prepare($sql);

    if ($params !== []) {
        if ($types === '') {
            $types = str_repeat('s', count($params));
        }
        $stmt->bind_param($types, ...$params);
    }

    $stmt->execute();

    return $stmt;
}

function db_fetch_all(string $sql, array $params = [], string $types = ''): array
{
    $result = db_query($sql, $params, $types)->get_result();

    return $result->fetch_all(MYSQLI_ASSOC);
}

function db_fetch_one(string $sql, array $params = [], string $types = ''): ?array
{
    $result = db_query($sql, $params, $types)->get_result();
    $row = $result->fetch_assoc();

    return $row === null ? null : $row;
}

/**
 * Возвращает данные текущего пользователя из сессии либо null.
 */
function current_user(): ?array
{
    if (!isset($_SESSION['user_id'], $_SESSION['role'])) {
        return null;
    }

    return [
        'id' => (int) $_SESSION['user_id'],
        'last_name' => $_SESSION['last_name'] ?? '',
        'first_name' => $_SESSION['first_name'] ?? '',
        'role' => $_SESSION['role'],
    ];
}

/**
 * Завершает запрос с ошибкой авторизации.
 */
function require_auth(): array
{
    $user = current_user();

    if ($user === null) {
        http_response_code(401);
        echo json_encode(['success' => false, 'message' => 'Требуется авторизация'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    return $user;
}

/**
 * Завершает запрос, если пользователь не сотрудник банка.
 */
function require_employee(): array
{
    $user = require_auth();

    if ($user['role'] !== 'employee') {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Доступ только для сотрудника банка'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    return $user;
}

function respond(array $data, int $code = 200): void
{
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
