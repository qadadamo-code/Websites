<?php
require __DIR__ . '/inc.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: public, max-age=60');
header('X-Content-Type-Options: nosniff');
$d = onair_get();
echo json_encode($d, JSON_UNESCAPED_UNICODE);
