<?php
/**
 * Выборка счетов текущего пользователя из базы данных.
 * Сотрудник банка получает список счетов всех клиентов.
 * Ответ возвращается в формате JSON.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

$user = require_auth();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    open_account($user);
}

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

/**
 * Открывает новый счет: клиенту — свой, сотруднику — любой клиенту по clientId.
 */
function open_account(array $user): void
{
    $data = json_decode(file_get_contents('php://input') ?: '', true);

    if (!is_array($data)) {
        $data = $_POST;
    }

    $clientId = (int) $user['id'];

    if ($user['role'] === 'employee' && !empty($data['clientId'])) {
        $clientId = (int) $data['clientId'];
    }

    if (db_fetch_one('SELECT id FROM clients WHERE id = ?', [$clientId], 'i') === null) {
        respond(['success' => false, 'message' => 'Клиент не найден'], 404);
    }

    $currency = strtoupper(trim($data['currency'] ?? 'RUB'));

    if (!in_array($currency, ['RUB', 'USD', 'EUR'], true)) {
        respond(['success' => false, 'message' => 'Поддерживаются валюты RUB, USD и EUR'], 422);
    }

    for ($attempt = 0; $attempt < 10; $attempt++) {
        $number = '40817810' . str_pad((string) random_int(0, 999999999999), 12, '0', STR_PAD_LEFT);

        if (db_fetch_one('SELECT id FROM accounts WHERE account_number = ?', [$number], 's') !== null) {
            continue;
        }

        db_query(
            'INSERT INTO accounts (client_id, account_number, currency, balance, opened_at) VALUES (?, ?, ?, 0.00, CURDATE())',
            [$clientId, $number, $currency],
            'iss'
        );

        respond([
            'success' => true,
            'message' => 'Счет открыт. Номер счета: ' . $number,
            'account' => [
                'id' => (int) db_connect()->insert_id,
                'account_number' => $number,
                'currency' => $currency,
                'balance' => 0.00,
            ],
        ]);
    }

    respond(['success' => false, 'message' => 'Не удалось сгенерировать уникальный номер счета, попробуйте еще раз'], 500);
}
