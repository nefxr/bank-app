<?php
/**
 * Приём и обработка заявки на кредит или депозит.
 * Проверяет данные формы и записывает заявку
 * в соответствующую таблицу базы данных.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

$user = require_auth();

$data = json_decode(file_get_contents('php://input') ?: '', true);

if (!is_array($data)) {
    $data = $_POST;
}

$applyType = $data['applyType'] ?? '';
$product = trim($data['applyProduct'] ?? '');
$amount = $data['applyAmount'] ?? '';
$term = $data['applyTerm'] ?? '';

if (!in_array($applyType, ['credit', 'deposit'], true)) {
    respond(['success' => false, 'message' => 'Укажите тип заявки'], 422);
}

if ($product === '') {
    respond(['success' => false, 'message' => 'Выберите банковский продукт'], 422);
}

if (!is_numeric($amount) || (float) $amount <= 0) {
    respond(['success' => false, 'message' => 'Укажите корректную сумму заявки'], 422);
}

if (!is_numeric($term) || (int) $term < 3 || (int) $term > 84) {
    respond(['success' => false, 'message' => 'Срок должен составлять от 3 до 84 месяцев'], 422);
}

$amount = round((float) $amount, 2);
$term = (int) $term;

$rates = [
    'credit' => [
        'Потребительский кредит' => 14.90,
        'Автокредит' => 12.50,
    ],
    'deposit' => [
        'Вклад «Надёжный»' => 9.50,
        'Вклад «Накопительный»' => 8.20,
    ],
];

if (!isset($rates[$applyType][$product])) {
    respond(['success' => false, 'message' => 'Выбранный продукт недоступен'], 422);
}

$rate = $rates[$applyType][$product];
$table = $applyType === 'credit' ? 'credits' : 'deposits';

db_query(
    "INSERT INTO {$table} (client_id, product_name, amount, term_months, rate) VALUES (?, ?, ?, ?, ?)",
    [$user['id'], $product, $amount, $term, $rate],
    'isddd'
);

respond([
    'success' => true,
    'message' => 'Заявка отправлена. Сотрудник банка свяжется с вами.',
]);
