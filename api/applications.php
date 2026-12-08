<?php
/**
 * Работа с заявками клиентов на кредиты и вклады.
 * GET  — список заявок из таблиц credits и deposits (фильтр по статусу: ?status=new|approved|rejected).
 *        Сотрудник видит все заявки, клиент — только свои.
 * POST — изменение статуса заявки сотрудником: { type: credit|deposit, id: N, status: approved|rejected }.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

$user = require_auth();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    change_application_status();
}

respond(['success' => true, 'applications' => load_applications($user)]);

/**
 * Возвращает объединённый список заявок: сначала новые, затем по дате убывания.
 */
function load_applications(array $user): array
{
    $allowedStatuses = ['new', 'approved', 'rejected'];
    $status = in_array($_GET['status'] ?? '', $allowedStatuses, true) ? $_GET['status'] : '';

    $conditions = [];
    $params = [];
    $types = '';

    if ($user['role'] !== 'employee') {
        $conditions[] = 'client_id = ?';
        $params[] = $user['id'];
        $types .= 'i';
    }

    if ($status !== '') {
        $conditions[] = 'status = ?';
        $params[] = $status;
        $types .= 's';
    }

    $where = $conditions !== [] ? ' WHERE ' . implode(' AND ', $conditions) : '';

    $sqlCredits = "SELECT c.id, c.product_name, c.amount, c.term_months, c.rate, c.status, c.created_at,
                          CONCAT(cl.last_name, ' ', cl.first_name) AS client_name
                   FROM credits c
                   JOIN clients cl ON cl.id = c.client_id"
        . $where .
        ' ORDER BY c.created_at DESC, c.id DESC LIMIT 500';

    $sqlDeposits = "SELECT d.id, d.product_name, d.amount, d.term_months, d.rate, d.status, d.created_at,
                           CONCAT(cl.last_name, ' ', cl.first_name) AS client_name
                    FROM deposits d
                    JOIN clients cl ON cl.id = d.client_id"
        . $where .
        ' ORDER BY d.created_at DESC, d.id DESC LIMIT 500';

    $applications = [];

    foreach (db_fetch_all($sqlCredits, $params, $types) as $row) {
        $row['type'] = 'credit';
        $applications[] = $row;
    }

    foreach (db_fetch_all($sqlDeposits, $params, $types) as $row) {
        $row['type'] = 'deposit';
        $applications[] = $row;
    }

    $statusRank = ['new' => 0, 'approved' => 1, 'rejected' => 2];

    usort($applications, static function (array $a, array $b) use ($statusRank): int {
        if ($statusRank[$a['status']] !== $statusRank[$b['status']]) {
            return $statusRank[$a['status']] <=> $statusRank[$b['status']];
        }
        return strcmp((string) $b['created_at'], (string) $a['created_at']);
    });

    return $applications;
}

/**
 * Одобряет или отклоняет заявку: статус записывается в таблицу credits или deposits.
 */
function change_application_status(): void
{
    if (($_SESSION['role'] ?? '') !== 'employee') {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Изменение статуса доступно только сотруднику банка'], JSON_UNESCAPED_UNICODE);
        exit;
    }

    $data = json_decode(file_get_contents('php://input') ?: '', true);

    if (!is_array($data)) {
        $data = $_POST;
    }

    $type = $data['type'] ?? '';
    $id = $data['id'] ?? '';
    $status = $data['status'] ?? '';

    if (!in_array($type, ['credit', 'deposit'], true)) {
        respond(['success' => false, 'message' => 'Укажите тип заявки'], 422);
    }

    if (!is_numeric($id) || (int) $id <= 0) {
        respond(['success' => false, 'message' => 'Укажите корректный номер заявки'], 422);
    }

    if (!in_array($status, ['approved', 'rejected'], true)) {
        respond(['success' => false, 'message' => 'Недопустимый статус заявки'], 422);
    }

    $table = $type === 'credit' ? 'credits' : 'deposits';

    $stmt = db_query(
        "UPDATE {$table} SET status = ? WHERE id = ?",
        [$status, (int) $id],
        'si'
    );

    if ($stmt->affected_rows === 0) {
        respond(['success' => false, 'message' => 'Заявка не найдена или её статус уже изменён'], 404);
    }

    respond([
        'success' => true,
        'message' => $status === 'approved' ? 'Заявка одобрена' : 'Заявка отклонена',
    ]);
}
