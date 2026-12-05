<?php
declare(strict_types=1);
require_once __DIR__ . '/../inc/logic.php';
if (user()) audit('logout', 'user', (int)user()['id']);
$_SESSION = [];
session_destroy();
header('Location: login.php');
