<?php
/**
 * Диагностический скрипт (можно удалить после проверки).
 * Откройте в браузере: http://localhost/bank-app/check.php
 * Он проверяет: сессии, cookie, подключение к БД.
 */

declare(strict_types=1);

error_reporting(E_ALL);
ini_set('display_errors', '1');

session_start();

if (isset($_GET['reset'])) {
    $_SESSION = [];
    session_destroy();
    header('Location: check.php');
    exit;
}

if (!isset($_SESSION['counter'])) {
    $_SESSION['counter'] = 1;
} else {
    $_SESSION['counter']++;
}

$savePath = session_save_path() ?: (ini_get('session.save_path') ?: '(по умолчанию)');
$savePathWritable = $savePath === '(по умолчанию)' ? null : is_writable($savePath);

$cookieParams = session_get_cookie_params();

header('Content-Type: text/html; charset=utf-8');
?>
<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<title>Диагностика — банк «Донской»</title>
</head>
<body style="font-family: Arial, sans-serif; max-width: 720px; margin: 30px auto; line-height: 1.6;">
<h1>Диагностика сервера</h1>

<h2>1. Сессии</h2>
<p>Счётчик открытий страницы: <b><?= (int) $_SESSION['counter'] ?></b></p>
<ul>
  <li>ID сессии: <?= htmlspecialchars(session_id() ?: '(пусто)') ?></li>
  <li>Имя cookie: <?= htmlspecialchars(session_name()) ?></li>
  <li>session.save_path: <?= htmlspecialchars($savePath) ?>
      <?= $savePathWritable === null ? '' : ($savePathWritable ? '— доступен для записи' : '<b style="color:#b00">— НЕДОСТУПЕН для записи!</b>') ?></li>
  <li>Cookie path: <?= htmlspecialchars($cookieParams['path']) ?>, secure: <?= var_export($cookieParams['secure'], true) ?>, httponly: <?= var_export($cookieParams['httponly'], true) ?></li>
  <li>HTTPS: <?= isset($_SERVER['HTTPS']) ? 'да' : 'нет' ?></li>
</ul>
<p><b>Как читать:</b> обновите страницу (F5) несколько раз. Если счётчик растёт
(2, 3, 4...) — сессии работают. Если всё время 1 — PHP не сохраняет сессии,
это и есть причина проблемы со входом.</p>

<h2>2. База данных</h2>
<?php
try {
    $c = new mysqli('localhost', 'root', '', 'bank');
    $c->set_charset('utf8mb4');
    $r = $c->query('SELECT COUNT(*) AS cnt FROM clients');
    $row = $r->fetch_assoc();
    echo '<p style="color:#070">Подключение к БД «bank» работает. Клиентов в базе: ' . (int) $row['cnt'] . '.</p>';
    $c->close();
} catch (mysqli_sql_exception $e) {
    echo '<p style="color:#b00">Ошибка подключения к БД: ' . htmlspecialchars($e->getMessage()) . '</p>';
    echo '<p>Проверьте, что MySQL запущен и файл api/db.php содержит верные DB_USER / DB_PASS.</p>';
}
?>
<p><a href="check.php?reset">Сбросить счётчик</a></p>
</body>
</html>
