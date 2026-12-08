<?php
/**
 * Финансовые операции клиентов и сотрудника банка.
 * Принимает POST-запросы с полем action:
 *   deposit        — пополнение счета (внесение наличных);
 *   transfer_own   — перевод между своими счетами;
 *   transfer_client— перевод другому клиенту по номеру счёта;
 *   payment        — оплата услуг (ЖКХ, связь, штрафы, налоги);
 *   interest       — начисление процентов по счёту (только сотрудник).
 * Балансы счетов и список операций изменяются в одной транзакции MySQL.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

$user = require_auth();

$data = json_decode(file_get_contents('php://input') ?: '', true);

if (!is_array($data)) {
    $data = $_POST;
}

$action = $data['action'] ?? '';
$amountRaw = $data['amount'] ?? '';

if (!in_array($action, ['deposit', 'transfer_own', 'transfer_client', 'payment', 'interest'], true)) {
    respond(['success' => false, 'message' => 'Неизвестный тип операции'], 400);
}

if ($action !== 'interest' && (!is_numeric($amountRaw) || (float) $amountRaw <= 0)) {
    respond(['success' => false, 'message' => 'Укажите корректную сумму операции'], 422);
}

$amount = round((float) ($amountRaw ?: 0), 2);

if ($action === 'interest') {
    apply_interest($data, $amount);
}

$accountId = (int) ($data['accountId'] ?? 0);
$account = find_account_for_user($accountId, $user);

$mysqli = db_connect();
$mysqli->begin_transaction();

try {
    if ($action === 'deposit') {
        deposit_funds($mysqli, $user, $account, $data, $amount);
    } elseif ($action === 'transfer_own') {
        transfer_own($mysqli, $user, $account, $data, $amount);
    } elseif ($action === 'transfer_client') {
        transfer_client($mysqli, $user, $account, $data, $amount);
    } else {
        pay_service($mysqli, $account, $data, $amount);
    }

    $mysqli->commit();
} catch (Throwable $e) {
    $mysqli->rollback();

    if ($e instanceof TransactionException) {
        respond(['success' => false, 'message' => $e->getMessage()], 422);
    }

    respond(['success' => false, 'message' => 'Ошибка выполнения операции'], 500);
}

respond([
    'success' => true,
    'message' => 'Операция выполнена успешно',
]);

/**
 * Ищет счёт, принадлежащий текущему пользователю.
 */
function find_account_for_user(int $accountId, array $user): array
{
    if ($accountId <= 0) {
        respond(['success' => false, 'message' => 'Укажите счёт списания'], 422);
    }

    $account = db_fetch_one(
        'SELECT id, account_number, balance, client_id FROM accounts WHERE id = ?',
        [$accountId],
        'i'
    );

    if ($account === null || ((int) $account['client_id'] !== (int) $user['id'] && $user['role'] !== 'employee')) {
        respond(['success' => false, 'message' => 'Счёт не найден или принадлежит другому клиенту'], 404);
    }

    return $account;
}

/**
 * Пополнение счета: увеличение баланса и запись в историю операций.
 */
function deposit_funds(mysqli $mysqli, array $user, array $source, array $data, float $amount): void
{
    db_query(
        'UPDATE accounts SET balance = balance + ? WHERE id = ?',
        [$amount, $source['id']],
        'di'
    );

    db_query(
        'INSERT INTO operations (account_id, op_type, amount, description) VALUES (?, ?, ?, ?)',
        [$source['id'], 'deposit', $amount, 'Пополнение счета (внесение наличных)'],
        'idss'
    );
}

/**
 * Перевод между своими счетами: списание и зачисление в одной транзакции.
 */
function transfer_own(mysqli $mysqli, array $user, array $source, array $data, float $amount): void
{
    $targetId = (int) ($data['targetAccountId'] ?? 0);

    if ($targetId === (int) $source['id']) {
        throw new TransactionException('Выберите разные счета для перевода');
    }

    $target = db_fetch_one(
        'SELECT id, account_number FROM accounts WHERE id = ? AND client_id = ?',
        [$targetId, $user['id']],
        'ii'
    );

    if ($target === null) {
        throw new TransactionException('Счёт зачисления не найден среди ваших счетов');
    }

    if ((float) $source['balance'] < $amount) {
        throw new TransactionException('Недостаточно средств на счёте списания');
    }

    db_query(
        'UPDATE accounts SET balance = balance - ? WHERE id = ?',
        [$amount, $source['id']],
        'di'
    );

    db_query(
        'UPDATE accounts SET balance = balance + ? WHERE id = ?',
        [$amount, $target['id']],
        'di'
    );

    db_query(
        'INSERT INTO operations (account_id, op_type, amount, description) VALUES (?, ?, ?, ?)',
        [$source['id'], 'transfer', $amount, 'Перевод на счёт ' . $target['account_number']],
        'idss'
    );

    db_query(
        'INSERT INTO operations (account_id, op_type, amount, description) VALUES (?, ?, ?, ?)',
        [$target['id'], 'transfer', $amount, 'Зачисление перевода со счёта ' . $source['account_number']],
        'idss'
    );
}

/**
 * Перевод другому клиенту по номеру счёта.
 */
function transfer_client(mysqli $mysqli, array $user, array $source, array $data, float $amount): void
{
    $targetNumber = trim($data['targetAccount'] ?? '');

    if ($targetNumber === '') {
        throw new TransactionException('Укажите номер счёта получателя');
    }

    if ($targetNumber === $source['account_number']) {
        throw new TransactionException('Нельзя перевести средства на тот же счёт');
    }

    $target = db_fetch_one(
        "SELECT a.id, a.account_number, CONCAT(c.last_name, ' ', c.first_name) AS client_name
         FROM accounts a
         JOIN clients c ON c.id = a.client_id
         WHERE a.account_number = ?",
        [$targetNumber],
        's'
    );

    if ($target === null) {
        throw new TransactionException('Счёт получателя не найден');
    }

    if ((float) $source['balance'] < $amount) {
        throw new TransactionException('Недостаточно средств на счёте списания');
    }

    $senderName = trim(($_SESSION['last_name'] ?? '') . ' ' . ($_SESSION['first_name'] ?? ''));

    db_query(
        'UPDATE accounts SET balance = balance - ? WHERE id = ?',
        [$amount, $source['id']],
        'di'
    );

    db_query(
        'UPDATE accounts SET balance = balance + ? WHERE id = ?',
        [$amount, $target['id']],
        'di'
    );

    db_query(
        'INSERT INTO operations (account_id, op_type, amount, description) VALUES (?, ?, ?, ?)',
        [$source['id'], 'transfer_client', $amount, 'Перевод клиенту ' . $target['client_name'] . ' (счёт ' . $target['account_number'] . ')'],
        'idss'
    );

    db_query(
        'INSERT INTO operations (account_id, op_type, amount, description) VALUES (?, ?, ?, ?)',
        [$target['id'], 'transfer_client', $amount, 'Зачисление: перевод от клиента ' . $senderName . ' (счёт ' . $source['account_number'] . ')'],
        'idss'
    );
}

/**
 * Оплата услуг: список поставщиков ограничен белым списком.
 */
function pay_service(mysqli $mysqli, array $source, array $data, float $amount): void
{
    $services = [
        'utility' => 'ЖКХ',
        'mobile' => 'Мобильная связь и интернет',
        'fines' => 'Штрафы ГИБДД',
        'taxes' => 'Налоги',
    ];

    $serviceKey = $data['service'] ?? '';

    if (!isset($services[$serviceKey])) {
        throw new TransactionException('Выберите услугу для оплаты');
    }

    if ((float) $source['balance'] < $amount) {
        throw new TransactionException('Недостаточно средств на счёте');
    }

    db_query(
        'UPDATE accounts SET balance = balance - ? WHERE id = ?',
        [$amount, $source['id']],
        'di'
    );

    db_query(
        'INSERT INTO operations (account_id, op_type, amount, description) VALUES (?, ?, ?, ?)',
        [$source['id'], 'payment', $amount, 'Оплата услуг: ' . $services[$serviceKey]],
        'idss'
    );
}

/**
 * Начисление процентов по счёту (только сотрудник): проценты за один месяц
 * от текущего остатка по годовой ставке.
 */
function apply_interest(array $data, float $amountRawIgnored): void
{
    if (($_SESSION['role'] ?? '') !== 'employee') {
        respond(['success' => false, 'message' => 'Начисление процентов доступно только сотруднику банка'], 403);
    }

    $accountId = (int) ($data['accountId'] ?? 0);
    $rate = $data['rate'] ?? '';

    if ($accountId <= 0) {
        respond(['success' => false, 'message' => 'Укажите счёт для начисления'], 422);
    }

    if (!is_numeric($rate) || (float) $rate <= 0 || (float) $rate > 100) {
        respond(['success' => false, 'message' => 'Укажите ставку от 0,1 до 100 процентов'], 422);
    }

    $rate = round((float) $rate, 2);

    $account = db_fetch_one(
        "SELECT a.id, a.balance, CONCAT(c.last_name, ' ', c.first_name) AS client_name
         FROM accounts a
         JOIN clients c ON c.id = a.client_id
         WHERE a.id = ?",
        [$accountId],
        'i'
    );

    if ($account === null) {
        respond(['success' => false, 'message' => 'Счёт не найден'], 404);
    }

    $interest = round((float) $account['balance'] * $rate / 100 / 12, 2);

    if ($interest <= 0) {
        respond(['success' => false, 'message' => 'Начисление невозможно: нулевой остаток по счёту'], 422);
    }

    db_query(
        'UPDATE accounts SET balance = balance + ? WHERE id = ?',
        [$interest, $accountId],
        'di'
    );

    db_query(
        'INSERT INTO operations (account_id, op_type, amount, description) VALUES (?, ?, ?, ?)',
        [$accountId, 'interest', $interest, 'Начисление процентов по ставке ' . str_replace('.', ',', (string) $rate) . '% годовых (за месяц)'],
        'idss'
    );

    respond([
        'success' => true,
        'message' => 'Начислено ' . number_format($interest, 2, ',', ' ') . ' — проценты за месяц по ставке ' . str_replace('.', ',', (string) $rate) . '%',
    ]);
}

/**
 * Ошибки бизнес-логики транзакций.
 */
class TransactionException extends RuntimeException
{
}
