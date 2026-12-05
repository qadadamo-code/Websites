<?php
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
require_once __DIR__ . '/_layout.php';
// Force a password change on first login.
if (($u = user()) && (int)$u['must_change'] && basename($_SERVER['SCRIPT_NAME']) !== 'account.php' && basename($_SERVER['SCRIPT_NAME']) !== 'logout.php') {
    header('Location: account.php?first=1');
    exit;
}
if ($_SERVER['REQUEST_METHOD'] === 'POST') csrf_check();
