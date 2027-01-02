<?php
// WhatsApp order notifications through the official WhatsApp Cloud API (Meta).
// Works once the owner fills the token + phone number id in Settings. Until then nothing is sent and the
// cashier / admin get one-click wa.me buttons with the same ready text (wa_link()).
// Messages are queued during the request and sent after the response went out, so the POS never waits on Meta.
declare(strict_types=1);

const KJ_WA_EVENTS = [
    'new'       => 'طلب جديد اتسجل (للزبون)',
    'accepted'  => 'الطلب اتقبل وبيتحضر',
    'ready'     => 'الطلب جاهز',
    'out'       => 'الطلب خرج مع السواق',
    'paid'      => 'الطلب اتسلم',
    'cancelled' => 'الطلب اتلغى',
];

function wa_cfg(): array
{
    $raw = qv('SELECT value FROM settings WHERE key=?', ['wa_cfg']); // not the cached setting(): settings page saves then tests in one request
    $c = $raw ? json_decode((string)$raw, true) : [];
    return (is_array($c) ? $c : []) + ['token' => '', 'phone_id' => '', 'notify_to' => '', 'events' => ['new', 'accepted', 'ready', 'out', 'cancelled'], 'owner_new' => true, 'tpl' => '', 'tpl_lang' => 'ar', 'on' => false];
}
function wa_ready(): bool { $c = wa_cfg(); return !empty($c['on']) && $c['token'] !== '' && $c['phone_id'] !== ''; }

/** Egyptian 01xxxxxxxxx -> 201xxxxxxxxx; anything else: digits only. */
function wa_norm(string $phone): string
{
    $d = preg_replace('/\D+/', '', $phone) ?? '';
    if (str_starts_with($d, '00')) $d = substr($d, 2);
    if (preg_match('/^01\d{9}$/', $d)) $d = '2' . $d;
    return $d;
}

function wa_base_url(): string
{
    $host = $_SERVER['HTTP_HOST'] ?? '';
    if ($host === '') return '';
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
    return ($https ? 'https' : 'http') . '://' . $host . kj_base_path();
}

function wa_status_line(string $event, array $o): string
{
    $pick = ($o['fulfil'] ?? '') === 'pickup';
    return match ($event) {
        'new'       => 'وصلنا طلبك وهنأكده معاك حالاً.',
        'accepted'  => 'طلبك اتأكد وبنجهزه دلوقتي.' . ($pick ? ' هيكون جاهز خلال حوالي ' . (int)setting('order_eta_pickup', 20) . ' دقيقة.' : ' التوصيل المتوقع خلال حوالي ' . (int)setting('order_eta_delivery', 60) . ' دقيقة.'),
        'ready'     => $pick ? 'طلبك جاهز، تقدر تستلمه من الفرع.' : 'طلبك جاهز وهيخرج مع السواق قريب.',
        'out'       => 'طلبك خرج مع السواق وفي الطريق ليك.',
        'paid'      => 'طلبك اتسلم. بالهنا والشفا، ويسعدنا نشوفك تاني.',
        'cancelled' => 'للأسف طلبك اتلغى.' . (!empty($o['void_reason']) ? ' السبب: ' . $o['void_reason'] : '') . ' لو عندك أي سؤال كلمنا.',
        default     => '',
    };
}

/** Customer message for an order event. */
function wa_order_text(array $o, string $event): string
{
    $name = trim((string)($o['customer_name'] ?? ''));
    $t = 'كاچو و بن' . "\n" . ($name !== '' ? 'أهلاً ' . $name . '، ' : 'أهلاً، ') . wa_status_line($event, $o) . "\n" . 'رقم الطلب: ' . $o['code'];
    if (!in_array($event, ['paid', 'cancelled'], true) && !empty($o['track_key']) && ($b = wa_base_url()) !== '') $t .= "\n" . 'تابع طلبك: ' . $b . 'order/#track=' . $o['code'] . '.' . $o['track_key'];
    return $t;
}

/** Message to the shop owner / manager when a new website order comes in. */
function wa_owner_text(array $o): string
{
    $t = 'طلب جديد من الموقع ' . $o['code'] . "\n" . ($o['customer_name'] ?? '') . ' · ' . ($o['customer_phone'] ?? '') . "\n"
        . (($o['fulfil'] ?? '') === 'delivery' ? 'توصيل: ' . ($o['address'] ?? '') : 'استلام من الفرع') . "\n" . 'الإجمالي: ' . money((int)$o['total']);
    if (($b = wa_base_url()) !== '') $t .= "\n" . $b . 'pos/';
    return $t;
}

/** One-click link for manual sending (fallback while the API is not connected). */
function wa_link(string $phone, string $text): string { return 'https://wa.me/' . wa_norm($phone) . '?text=' . rawurlencode($text); }

function wa_queue(string $to, string $text, string $event, ?int $orderId = null): void
{
    static $hooked = false;
    $to = wa_norm($to);
    if (strlen($to) < 10) return;
    $id = insert('wa_log', ['order_id' => $orderId, 'to_phone' => $to, 'event' => $event, 'body' => $text, 'status' => wa_ready() ? 'queued' : 'off', 'at' => now()]);
    if (!wa_ready()) return;
    $GLOBALS['kj_wa_queue'][] = $id;
    if (!$hooked) {
        $hooked = true;
        register_shutdown_function(function () {
            if (function_exists('fastcgi_finish_request')) @fastcgi_finish_request();
            foreach ($GLOBALS['kj_wa_queue'] ?? [] as $lid) { try { wa_deliver((int)$lid); } catch (Throwable $e) { error_log('kajo wa: ' . $e->getMessage()); } }
        });
    }
}

/** Send one queued message. Free text first; outside the 24h window Meta needs an approved template. */
function wa_deliver(int $logId): bool
{
    $l = q1('SELECT * FROM wa_log WHERE id=?', [$logId]);
    if (!$l || !wa_ready()) return false;
    $c = wa_cfg();
    [$ok, $err, $code] = wa_post($c, ['messaging_product' => 'whatsapp', 'to' => $l['to_phone'], 'type' => 'text', 'text' => ['body' => $l['body'], 'preview_url' => true]]);
    if (!$ok && $c['tpl'] !== '' && in_array($code, [131047, 470, 131026], true)) {
        // Re-engagement window closed: fall back to the owner's approved template with one body variable (the message text, one line).
        [$ok, $err] = wa_post($c, ['messaging_product' => 'whatsapp', 'to' => $l['to_phone'], 'type' => 'template', 'template' => [
            'name' => $c['tpl'], 'language' => ['code' => $c['tpl_lang'] ?: 'ar'],
            'components' => [['type' => 'body', 'parameters' => [['type' => 'text', 'text' => mb_substr(str_replace("\n", ' · ', $l['body']), 0, 900)]]]],
        ]]);
    }
    q('UPDATE wa_log SET status=?, error=?, sent_at=? WHERE id=?', [$ok ? 'sent' : 'failed', $ok ? null : mb_substr((string)$err, 0, 300), now(), $logId]);
    return $ok;
}

/** @return array{0:bool,1:?string,2:int} */
function wa_post(array $c, array $body): array
{
    $ch = curl_init('https://graph.facebook.com/v21.0/' . rawurlencode((string)$c['phone_id']) . '/messages');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 8, CURLOPT_CONNECTTIMEOUT => 4,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $c['token'], 'Content-Type: application/json'],
        CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_UNICODE)]);
    $res = curl_exec($ch);
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $cerr = curl_error($ch);
    curl_close($ch);
    if ($res === false) return [false, 'network: ' . $cerr, 0];
    $j = json_decode((string)$res, true) ?: [];
    if ($http >= 200 && $http < 300 && !empty($j['messages'][0]['id'])) return [true, null, 0];
    return [false, ($j['error']['message'] ?? ('HTTP ' . $http)), (int)($j['error']['code'] ?? 0)];
}

/** Hook: call after an online order changes. Never throws. */
function wa_order_event(int $orderId, string $event): void
{
    try {
        $o = q1('SELECT * FROM orders WHERE id=?', [$orderId]);
        if (!$o || ($o['source'] ?? '') !== 'online') return;
        $c = wa_cfg();
        if (in_array($event, (array)$c['events'], true) && !empty($o['customer_phone'])) wa_queue((string)$o['customer_phone'], wa_order_text($o, $event), $event, $orderId);
        if ($event === 'new' && !empty($c['owner_new'])) foreach (array_filter(array_map('trim', explode(',', (string)$c['notify_to']))) as $to) wa_queue($to, wa_owner_text($o), 'owner_new', $orderId);
    } catch (Throwable $e) { error_log('kajo wa hook: ' . $e->getMessage()); }
}
