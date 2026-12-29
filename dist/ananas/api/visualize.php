<?php
/**
 * Ananas "your curtain in your room" preview.
 * Takes the client's room photo + answers, asks Nano Banana 2 (Vercel AI Gateway) to dress the window,
 * then stamps the Ananas watermark on the result with GD. Only the watermarked JPEG ever leaves this file.
 * Photos are not stored. The AI key lives outside git in api/uploads/ananas/ai-key.php (see setup.php).
 */
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

function out($code, $data) { http_response_code($code); echo json_encode($data, JSON_UNESCAPED_UNICODE); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') out(405, ['error' => 'method']);

$DATA = dirname(__DIR__, 2) . '/api/uploads/ananas';
$KEYF = $DATA . '/ai-key.php';
$MODEL = 'google/gemini-3.1-flash-image';
$PER_IP_DAY = 10;
$ALL_DAY = 150;

if (!is_file($KEYF)) out(503, ['error' => 'not_ready']);
if (!function_exists('imagecreatefromstring') || !function_exists('curl_init')) out(500, ['error' => 'server']);

$raw = file_get_contents('php://input', false, null, 0, 6 * 1024 * 1024 + 1);
if ($raw === false || strlen($raw) > 6 * 1024 * 1024) out(413, ['error' => 'too_big']);
$in = json_decode($raw, true);
if (!is_array($in)) out(400, ['error' => 'bad']);

/* ---------- image ---------- */
$img = (string)($in['image'] ?? '');
if (!preg_match('#^data:image/(jpeg|png|webp);base64,#', $img, $m)) out(400, ['error' => 'image']);
$bin = base64_decode(substr($img, strpos($img, ',') + 1), true);
if ($bin === false || strlen($bin) < 2000) out(400, ['error' => 'image']);
$info = @getimagesizefromstring($bin);
if (!$info || $info[0] < 200 || $info[1] < 200 || $info[0] > 4096 || $info[1] > 4096) out(400, ['error' => 'image']);
$mime = $info['mime'];
if (!in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) out(400, ['error' => 'image']);

/* ---------- answers: only whitelisted words reach the prompt ---------- */
$ROOMS = [
  'salon' => 'formal reception salon', 'living' => 'family living room', 'bedroom' => 'master bedroom',
  'kids' => "children's bedroom", 'kitchen' => 'kitchen', 'office' => 'home or work office',
  'dining' => 'dining room', 'majlis' => 'Arabic majlis sitting room', 'other' => 'room',
];
$LAYERS = [
  'single' => 'a single layer of curtains',
  'double' => 'two layers: a soft white sheer curtain in front of the window and heavier main curtains on the sides on a double track',
  'sheer' => 'only light, translucent sheer curtains',
];
$STYLES = [
  'wave' => ['wave-fold (S-fold) curtains with even soft ripples', 'c'],
  'pinch' => ['pinch-pleat curtains with classic triple pleats at the heading', 'c'],
  'eyelet' => ['eyelet (grommet) curtains with metal rings along the top', 'c'],
  'roman' => ['a Roman blind with flat horizontal folds, mounted at the top of the window', 'b'],
  'roller' => ['a smooth roller blind', 'b'],
  'zebra' => ['a zebra (day-and-night) roller blind with alternating sheer and solid stripes', 'b'],
  'blinds' => ['horizontal wooden slat blinds', 'b'],
  'cafe' => ['a short café curtain covering only the lower half of the window on a slim tension rod', 'b'],
];
$HARD = [
  'ceiling' => 'a slim track recessed into the ceiling so no hardware is visible',
  'motor' => 'a slim motorised curtain track fixed to the ceiling',
  'brass' => 'a thin brushed-brass curtain rod with round finials',
  'black' => 'a thin matte black metal curtain rod',
  'wood' => 'a natural oak wooden curtain rod',
  'double' => 'a double curtain rod (front and back)',
];
$MOUNT = ['inside' => 'fitted inside the window recess', 'outside' => 'mounted on the wall just above the window frame, slightly wider than the frame'];
$FABRIC = [
  'velvet' => 'soft cotton velvet with a subtle sheen', 'linen' => 'natural textured linen', 'sheer' => 'light translucent voile',
  'jacquard' => 'woven jacquard with a subtle geometric pattern', 'blackout' => 'thick matte blackout fabric', 'cotton' => 'smooth plain cotton',
];
$COLOUR = [
  'white' => 'pure white', 'cream' => 'warm cream', 'oat' => 'oatmeal beige', 'grey' => 'light grey', 'charcoal' => 'charcoal grey',
  'navy' => 'deep navy blue', 'sage' => 'sage green', 'gold' => 'champagne gold', 'terra' => 'terracotta', 'pink' => 'dusty pink',
  'sky' => 'soft sky blue', 'mustard' => 'mustard yellow',
];
$LENGTH = ['floor' => 'falling exactly to the floor', 'puddle' => 'long enough to pool slightly on the floor', 'sill' => 'ending just below the window sill'];
$PATTERN = ['plain' => '', 'stars' => 'with a small scattered star print', 'clouds' => 'with a soft cloud print', 'stripes' => 'with soft vertical stripes'];

$a = is_array($in['answers'] ?? null) ? $in['answers'] : [];
$pick = function ($map, $k, $def = null) use ($a) { $v = (string)($a[$k] ?? ''); return array_key_exists($v, $map) ? $v : $def; };
$room = $pick($ROOMS, 'room');
$style = $pick($STYLES, 'style');
$fabric = $pick($FABRIC, 'fabric', 'linen');
$colour = $pick($COLOUR, 'colour', 'cream');
if (!$room || !$style) out(400, ['error' => 'answers']);
$roomTxt = $ROOMS[$room];
if ($room === 'other') {
  $o = trim(preg_replace('/[^\p{L}\p{N} \-]/u', '', mb_substr((string)($a['other'] ?? ''), 0, 40)));
  if ($o !== '') $roomTxt = 'room (the owner calls it: "' . $o . '")';
}
$isBlind = $STYLES[$style][1] === 'b';
$parts = [];
if ($isBlind) {
  $parts[] = 'Dress the window with ' . $STYLES[$style][0] . ', ' . $MOUNT[$pick($MOUNT, 'mount', 'outside')] . '.';
  if ($style === 'roman' || $style === 'cafe') $parts[] = 'Fabric: ' . $FABRIC[$fabric] . ' in ' . $COLOUR[$colour] . '.';
  else $parts[] = 'Colour: ' . $COLOUR[$colour] . '.';
  if ($pick($LAYERS, 'layers') === 'double') $parts[] = 'Also add a pair of light white sheer curtains on a slim rod in front of it, open to the sides.';
} else {
  $layers = $pick($LAYERS, 'layers', 'single');
  $parts[] = 'Dress the window with ' . $LAYERS[$layers] . '. The main curtains are ' . $STYLES[$style][0] . '.';
  $parts[] = 'Main fabric: ' . ($layers === 'sheer' ? $FABRIC['sheer'] : $FABRIC[$fabric]) . ' in ' . $COLOUR[$colour] . ($room === 'kids' ? ' ' . $PATTERN[$pick($PATTERN, 'pattern', 'plain')] : '') . '.';
  $parts[] = 'Hang them from ' . $HARD[$pick($HARD, 'hardware', 'ceiling')] . ', ' . $LENGTH[$pick($LENGTH, 'length', 'floor')] . '.';
  $parts[] = 'Curtains are drawn mostly open, framing the window, and wider than the window frame.';
}
$prompt = 'This is a real photo of a client\'s ' . $roomTxt . '. Edit the photo to show how new window treatments from a curtain showroom will look in this exact room. '
  . implode(' ', $parts)
  . ' Keep everything else exactly as in the photo: same room, walls, furniture, floor, decor, lighting, camera angle, perspective and framing. Do not add or remove furniture. '
  . 'If several windows are visible, dress each of them the same way. If no window is visible, place the treatment on the most natural window position on the main wall. '
  . 'The result must be photorealistic, correctly scaled to the window, with natural folds, shadows and the room\'s own light. No text, no logos, no borders.';

/* ---------- rate limit (per IP and per day, no photos kept) ---------- */
if (!is_dir($DATA)) @mkdir($DATA, 0750, true);
$rf = $DATA . '/rate-' . gmdate('Ymd') . '.json';
$fh = @fopen($rf, 'c+');
if (!$fh) out(500, ['error' => 'server']);
flock($fh, LOCK_EX);
$rate = json_decode(stream_get_contents($fh) ?: '{}', true) ?: [];
$ip = hash('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . '|ananas');
$mine = (int)($rate[$ip] ?? 0); $all = (int)($rate['_all'] ?? 0);
if ($mine >= $PER_IP_DAY) { flock($fh, LOCK_UN); out(429, ['error' => 'limit_ip']); }
if ($all >= $ALL_DAY) { flock($fh, LOCK_UN); out(429, ['error' => 'limit_all']); }
$rate[$ip] = $mine + 1; $rate['_all'] = $all + 1;
ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($rate)); fflush($fh);
flock($fh, LOCK_UN); fclose($fh);

/* ---------- AI call ---------- */
$key = include $KEYF;
$body = json_encode([
  'model' => $MODEL,
  'modalities' => ['image', 'text'],
  'messages' => [[ 'role' => 'user', 'content' => [
    ['type' => 'text', 'text' => $prompt],
    ['type' => 'image_url', 'image_url' => ['url' => 'data:' . $mime . ';base64,' . base64_encode($bin)]],
  ]]],
]);
$ch = curl_init(getenv('ANANAS_GW') ?: 'https://ai-gateway.vercel.sh/v1/chat/completions');
curl_setopt_array($ch, [
  CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_RETURNTRANSFER => true,
  CURLOPT_TIMEOUT => 150, CURLOPT_CONNECTTIMEOUT => 20,
  CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Authorization: Bearer ' . $key],
]);
@set_time_limit(180);
$res = curl_exec($ch);
$code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);
$j = json_decode((string)$res, true);
$url = $j['choices'][0]['message']['images'][0]['image_url']['url'] ?? '';
if ($code !== 200 || !preg_match('#^data:image/[a-z]+;base64,#', $url)) {
  @file_put_contents($DATA . '/errors.log', gmdate('c') . " http $code " . substr(preg_replace('/\s+/', ' ', (string)$res), 0, 300) . "\n", FILE_APPEND);
  // give the attempt back to the visitor
  if ($fh = @fopen($rf, 'c+')) { flock($fh, LOCK_EX); $r = json_decode(stream_get_contents($fh) ?: '{}', true) ?: []; $r[$ip] = max(0, ($r[$ip] ?? 1) - 1); $r['_all'] = max(0, ($r['_all'] ?? 1) - 1); ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($r)); flock($fh, LOCK_UN); fclose($fh); }
  out(502, ['error' => 'ai']);
}
$gen = @imagecreatefromstring(base64_decode(substr($url, strpos($url, ',') + 1)));
if (!$gen) out(502, ['error' => 'ai']);

/* ---------- watermark ---------- */
$W = imagesx($gen); $H = imagesy($gen);
$maxW = 1400;
if ($W > $maxW) { $nh = (int)round($H * $maxW / $W); $s = imagecreatetruecolor($maxW, $nh); imagecopyresampled($s, $gen, 0, 0, 0, 0, $maxW, $nh, $W, $H); imagedestroy($gen); $gen = $s; $W = $maxW; $H = $nh; }
imagealphablending($gen, true);
$tile = imagecreatefrompng(__DIR__ . '/wm-tile.png');
$tw0 = imagesx($tile); $th0 = imagesy($tile);
$tw = max(260, (int)round($W / 2.6)); $th = (int)round($th0 * $tw / $tw0);
$t2 = imagecreatetruecolor($tw, $th); imagealphablending($t2, false); imagesavealpha($t2, true);
imagefill($t2, 0, 0, imagecolorallocatealpha($t2, 0, 0, 0, 127));
imagecopyresampled($t2, $tile, 0, 0, 0, 0, $tw, $th, $tw0, $th0);
for ($y = -$th / 2, $row = 0; $y < $H; $y += $th, $row++) {
  for ($x = ($row % 2) ? -$tw / 2 : 0; $x < $W; $x += $tw) imagecopy($gen, $t2, (int)$x, (int)$y, 0, 0, $tw, $th);
}
$badge = imagecreatefrompng(__DIR__ . '/wm-badge.png');
$bw0 = imagesx($badge); $bh0 = imagesy($badge);
$bw = (int)round($W * 0.34); $bh = (int)round($bh0 * $bw / $bw0);
$b2 = imagecreatetruecolor($bw, $bh); imagealphablending($b2, false); imagesavealpha($b2, true);
imagefill($b2, 0, 0, imagecolorallocatealpha($b2, 0, 0, 0, 127));
imagecopyresampled($b2, $badge, 0, 0, 0, 0, $bw, $bh, $bw0, $bh0);
$pad = (int)round($W * 0.018);
imagecopy($gen, $b2, $W - $bw - $pad, $H - $bh - $pad, 0, 0, $bw, $bh);

ob_start(); imagejpeg($gen, null, 84); $jpg = ob_get_clean();
imagedestroy($gen);
out(200, ['image' => 'data:image/jpeg;base64,' . base64_encode($jpg), 'left' => max(0, $PER_IP_DAY - $mine - 1)]);
