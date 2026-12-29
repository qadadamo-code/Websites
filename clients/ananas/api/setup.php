<?php
/**
 * One-time setup: stores the AI Gateway key for visualize.php outside git.
 * POST token=<setup token> key=<vck_...>. The token's SHA-256 is below; the token itself is never in git.
 * Writes api/uploads/ananas/ai-key.php (a .php file, so the key can't be read over the web).
 */
header('Content-Type: application/json');
header('Cache-Control: no-store');
const TOKEN_SHA256 = 'bbdaaf462aa11dbb3ea2c33c301b4d3ad7b2ed335dcc7afb15fec6c4156d525c';
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(404); exit; }
if (!hash_equals(TOKEN_SHA256, hash('sha256', (string)($_POST['token'] ?? '')))) { sleep(2); http_response_code(403); echo '{"ok":false}'; exit; }
$DATA = dirname(__DIR__, 2) . '/api/uploads/ananas';
if (!is_dir($DATA)) @mkdir($DATA, 0750, true);
if (!is_file($DATA . '/.htaccess')) @file_put_contents($DATA . '/.htaccess', "Require all denied\nDeny from all\n");
$key = trim((string)($_POST['key'] ?? ''));
if ($key === 'test') { echo json_encode(['ok' => true, 'has_key' => is_file($DATA . '/ai-key.php'), 'gd' => function_exists('imagecreatefromstring'), 'curl' => function_exists('curl_init'), 'php' => PHP_VERSION]); exit; }
if (!preg_match('/^[A-Za-z0-9_\-\.]{20,200}$/', $key)) { http_response_code(400); echo '{"ok":false}'; exit; }
$ok = file_put_contents($DATA . '/ai-key.php', "<?php\nreturn " . var_export($key, true) . ";\n", LOCK_EX) !== false;
@chmod($DATA . '/ai-key.php', 0640);
echo json_encode(['ok' => $ok]);
