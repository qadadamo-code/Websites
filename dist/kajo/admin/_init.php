<?php
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
require_once __DIR__ . '/_layout.php';

// Admin error capture: any uncaught error is written to storage/admin-errors.log (web access denied by storage/.htaccess)
// with a short reference, and the user sees a clean page instead of a blank/500 one. The owner reads the log in Settings.
function kj_admin_fail(string $msg, string $file, int $line): void
{
    $ref = strtoupper(substr(bin2hex(random_bytes(3)), 0, 6));
    @file_put_contents(KJ_STORAGE . '/admin-errors.log', date('Y-m-d H:i:s') . " [$ref] " . ($_SERVER['REQUEST_URI'] ?? '') . ' :: ' . str_replace(["\n", "\r"], ' ', $msg) . ' @ ' . basename($file) . ':' . $line . "\n", FILE_APPEND | LOCK_EX);
    if (!headers_sent()) { http_response_code(500); header('Content-Type: text/html; charset=utf-8'); }
    echo '<div dir="rtl" style="font-family:system-ui,sans-serif;max-width:520px;margin:12vh auto;padding:24px;border:1px solid #e3d6c0;border-radius:14px;background:#fbf8f2;color:#2B1D16">'
        . '<h2 style="margin-top:0">حصلت مشكلة في الصفحة دي</h2><p>اتسجلت تلقائيًا برقم مرجع <b dir="ltr">' . $ref . '</b>. باقي النظام شغال عادي.</p><p><a href="index.php">رجوع للرئيسية</a></p></div>';
}
set_exception_handler(function (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); kj_admin_fail(get_class($e) . ': ' . $e->getMessage(), $e->getFile(), $e->getLine()); });
register_shutdown_function(function () { $e = error_get_last(); if ($e && in_array($e['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) kj_admin_fail($e['message'], $e['file'], $e['line']); });
// Force a password change on first login.
if (($u = user()) && (int)$u['must_change'] && basename($_SERVER['SCRIPT_NAME']) !== 'account.php' && basename($_SERVER['SCRIPT_NAME']) !== 'logout.php') {
    header('Location: account.php?first=1');
    exit;
}
if ($_SERVER['REQUEST_METHOD'] === 'POST') csrf_check();
