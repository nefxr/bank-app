<?php
/**
 * Формирование сводной финансовой отчётности за период.
 * Суммирует поступления и списания по всем счетам банка
 * и выводит итоговую таблицу. Доступно только сотруднику банка.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

$user = require_employee();

$dateFrom = $_GET['dateFrom'] ?? '';
$dateTo = $_GET['dateTo'] ?? '';

if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateFrom) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dateTo)) {
    respond(['success' => false, 'message' => 'Укажите корректный период отчёта'], 422);
}

$rows = db_fetch_all(
    'SELECT o.op_type,
            COUNT(o.id) AS operations_count,
            SUM(o.amount) AS total_amount
     FROM operations o
     WHERE o.op_date >= ? AND o.op_date <= ?
     GROUP BY o.op_type',
    [$dateFrom . ' 00:00:00', $dateTo . ' 23:59:59'],
    'ss'
);

$typeNames = [
    'deposit' => 'Поступления (пополнение)',
    'withdrawal' => 'Списания (снятие, оплата)',
    'transfer' => 'Переводы между счетами',
    'transfer_client' => 'Переводы другим клиентам',
    'payment' => 'Оплата услуг',
    'interest' => 'Начисление процентов',
];

$report = [];
$totalIn = 0.0;
$totalOut = 0.0;
$totalCount = 0;

foreach ($typeNames as $type => $name) {
    $report[$type] = [
        'name' => $name,
        'count' => 0,
        'amount' => 0.0,
    ];
}

foreach ($rows as $row) {
    $type = $row['op_type'];
    $count = (int) $row['operations_count'];
    $amount = (float) $row['total_amount'];

    $report[$type]['count'] = $count;
    $report[$type]['amount'] = $amount;
    $totalCount += $count;

    if ($type === 'deposit' || $type === 'interest') {
        $totalIn += $amount;
    } elseif ($type === 'withdrawal' || $type === 'payment') {
        $totalOut += $amount;
    }
}

$credits = db_fetch_one(
    'SELECT COUNT(id) AS cnt, COALESCE(SUM(amount), 0) AS total FROM credits WHERE created_at >= ? AND created_at <= ?',
    [$dateFrom . ' 00:00:00', $dateTo . ' 23:59:59'],
    'ss'
);

$deposits = db_fetch_one(
    'SELECT COUNT(id) AS cnt, COALESCE(SUM(amount), 0) AS total FROM deposits WHERE created_at >= ? AND created_at <= ?',
    [$dateFrom . ' 00:00:00', $dateTo . ' 23:59:59'],
    'ss'
);

respond([
    'success' => true,
    'period' => ['from' => $dateFrom, 'to' => $dateTo],
    'operations' => array_values($report),
    'totals' => [
        'operationsCount' => $totalCount,
        'totalIn' => round($totalIn, 2),
        'totalOut' => round($totalOut, 2),
        'balance' => round($totalIn - $totalOut, 2),
        'creditsCount' => (int) $credits['cnt'],
        'creditsAmount' => (float) $credits['total'],
        'depositsCount' => (int) $deposits['cnt'],
        'depositsAmount' => (float) $deposits['total'],
    ],
]);
