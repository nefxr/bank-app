<?php
/**
 * Регистрация, авторизация и выход из профиля.
 * Принимает POST-запросы с полем action: register | login | logout | status.
 */

declare(strict_types=1);

require_once __DIR__ . '/db.php';

$action = $_POST['action'] ?? $_GET['action'] ?? '';

switch ($action) {
    case 'register':
        api_register();
        break;

    case 'login':
        api_login();
        break;

    case 'logout':
        api_logout();
        break;

    case 'status':
        $user = current_user();

        if ($user !== null) {
            $extra = db_fetch_one('SELECT email, created_at FROM clients WHERE id = ?', [$user['id']], 'i');

            if ($extra !== null) {
                $user['email'] = $extra['email'];
                $user['registered_at'] = $extra['created_at'];
            }
        }

        respond(['success' => true, 'user' => $user]);

    default:
        respond(['success' => false, 'message' => 'Неизвестное действие'], 400);
}

function api_register(): void
{
    $lastName = trim($_POST['lastName'] ?? '');
    $firstName = trim($_POST['firstName'] ?? '');
    $email = trim($_POST['email'] ?? '');
    $password = $_POST['password'] ?? '';

    if ($lastName === '' || $firstName === '' || $email === '' || $password === '') {
        respond(['success' => false, 'message' => 'Заполните все поля формы'], 422);
    }

    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
        respond(['success' => false, 'message' => 'Укажите корректный адрес электронной почты'], 422);
    }

    if (mb_strlen($password) < 6) {
        respond(['success' => false, 'message' => 'Пароль должен содержать не менее 6 символов'], 422);
    }

    $existing = db_fetch_one('SELECT id FROM clients WHERE email = ?', [$email]);

    if ($existing !== null) {
        respond(['success' => false, 'message' => 'Пользователь с такой почтой уже зарегистрирован'], 409);
    }

    $passwordHash = password_hash($password, PASSWORD_BCRYPT);

    db_query(
        'INSERT INTO clients (last_name, first_name, email, password, role) VALUES (?, ?, ?, ?, ?)',
        [$lastName, $firstName, $email, $passwordHash, 'client'],
        'sssss'
    );

    $clientId = (int) db_connect()->insert_id;
    create_account_for_client($clientId);

    $_SESSION['user_id'] = $clientId;
    $_SESSION['last_name'] = $lastName;
    $_SESSION['first_name'] = $firstName;
    $_SESSION['role'] = 'client';

    respond([
        'success' => true,
        'message' => 'Регистрация выполнена успешно',
        'user' => current_user(),
    ]);
}

function api_login(): void
{
    $email = trim($_POST['email'] ?? '');
    $password = $_POST['password'] ?? '';

    if ($email === '' || $password === '') {
        respond(['success' => false, 'message' => 'Укажите почту и пароль'], 422);
    }

    $user = db_fetch_one('SELECT id, last_name, first_name, email, password, role FROM clients WHERE email = ?', [$email]);

    if ($user === null || !password_verify($password, $user['password'])) {
        respond(['success' => false, 'message' => 'Неверная почта или пароль'], 401);
    }

    session_regenerate_id(true);

    $_SESSION['user_id'] = (int) $user['id'];
    $_SESSION['last_name'] = $user['last_name'];
    $_SESSION['first_name'] = $user['first_name'];
    $_SESSION['role'] = $user['role'];

    respond([
        'success' => true,
        'message' => 'Вход выполнен',
        'user' => current_user(),
    ]);
}

function api_logout(): void
{
    $_SESSION = [];

    if (ini_get('session.use_cookies')) {
        $params = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $params['path'], $params['domain'], $params['secure'], $params['httponly']);
    }

    session_destroy();

    respond(['success' => true, 'message' => 'Выход выполнен']);
}

/**
 * Открывает новому клиенту первый рублевый счет с автоматически
 * сгенерированным уникальным 20-значным номером.
 */
function create_account_for_client(int $clientId): void
{
    for ($attempt = 0; $attempt < 10; $attempt++) {
        $number = '40817810' . str_pad((string) random_int(0, 999999999999), 12, '0', STR_PAD_LEFT);

        if (db_fetch_one('SELECT id FROM accounts WHERE account_number = ?', [$number], 's') === null) {
            db_query(
                'INSERT INTO accounts (client_id, account_number, currency, balance, opened_at) VALUES (?, ?, ?, 0.00, CURDATE())',
                [$clientId, $number, 'RUB'],
                'iss'
            );

            return;
        }
    }
}
