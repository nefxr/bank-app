<?php
/**
 * Выборка счетов текущего пользователя из базы данных.
 * Сотрудник банка получает список счетов всех клиентов.
 * Ответ возвращается в формате JSON.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

$user = require_auth();

if ($user['role'] === 'employee') {
    $rows = db_fetch_all(
        'SELECT a.id, a.account_number, a.currency, a.balance, a.opened_at,
                CONCAT(c.last_name, " ", c.first_name) AS client_name
         FROM accounts a
         JOIN clients c ON c.id = a.client_id
         ORDER BY a.opened_at DESC, a.id DESC'
    );
} else {
    $rows = db_fetch_all(
        'SELECT id, account_number, currency, balance, opened_at
         FROM accounts
         WHERE client_id = ?
         ORDER BY opened_at DESC, id DESC',
        [$user['id']],
        'i'
    );
}

respond(['success' => true, 'accounts' => $rows]);
