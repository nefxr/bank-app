<?php
/**
 * Выборка операций по счетам текущего пользователя.
 * Сотрудник банка получает операции по всем счетам.
 * Поддерживаются фильтры: type (deposit | withdrawal | transfer), dateFrom, dateTo.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

$user = require_auth();

$allowedTypes = ['deposit', 'withdrawal', 'transfer', 'transfer_client', 'payment', 'interest'];

$type = in_array($_GET['type'] ?? '', $allowedTypes, true) ? $_GET['type'] : '';
$dateFrom = $_GET['dateFrom'] ?? '';
$dateTo = $_GET['dateTo'] ?? '';

$sql = 'SELECT o.id, o.account_id, o.op_type, o.amount, o.op_date, o.description,
               a.account_number, a.currency
        FROM operations o
        JOIN accounts a ON a.id = o.account_id';

$conditions = [];
$params = [];
$types = '';

if ($user['role'] !== 'employee') {
    $conditions[] = 'a.client_id = ?';
    $params[] = $user['id'];
    $types .= 'i';
}

if ($type !== '') {
    $conditions[] = 'o.op_type = ?';
    $params[] = $type;
    $types .= 's';
}

if ($dateFrom !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom)) {
    $conditions[] = 'o.op_date >= ?';
    $params[] = $dateFrom . ' 00:00:00';
    $types .= 's';
}

if ($dateTo !== '' && preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
    $conditions[] = 'o.op_date <= ?';
    $params[] = $dateTo . ' 23:59:59';
    $types .= 's';
}

if ($conditions !== []) {
    $sql .= ' WHERE ' . implode(' AND ', $conditions);
}

$sql .= ' ORDER BY o.op_date DESC, o.id DESC LIMIT 500';

respond(['success' => true, 'operations' => db_fetch_all($sql, $params, $types)]);
