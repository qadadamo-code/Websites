<?php
// Egyptian Tax Authority e-Receipt (B2C, receipt type "s" v1.2).
// Each paid sale becomes one receipt chained to the previous one from the same POS (previousUUID).
// uuid = lowercase hex SHA-256 of the receipt serialized the ETA way (upper-case quoted names, quoted values,
// array name repeated before every element) with header.uuid = "".
// Sending needs the shop's own credentials from the ETA portal (client id/secret of the registered POS, POS serial,
// pre-shared key), so nothing is sent until the owner fills them and switches it on.
declare(strict_types=1);

function kv_get(string $k) { $v = qv('SELECT value FROM kv WHERE key=?', [$k]); return $v === null || $v === false ? null : json_decode((string)$v, true); }
function kv_set(string $k, $v): void { q('INSERT INTO kv(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', [$k, json_encode($v)]); }

function eta_cfg(): array
{
    $raw = qv('SELECT value FROM settings WHERE key=?', ['eta_cfg']);
    $c = $raw ? (json_decode((string)$raw, true) ?: []) : [];
    return $c + [
        'on' => false, 'env' => 'preprod', 'client_id' => '', 'client_secret' => '', 'pos_serial' => '', 'pos_os' => 'os', 'pos_model' => '', 'psk' => '',
        'rin' => '', 'trade_name' => 'كاچو و بن', 'branch_code' => '0', 'activity' => '', 'governate' => 'Cairo', 'city' => '', 'street' => '', 'building' => '',
        'vat_on' => false, 'vat_rate' => 14, 'vat_sub' => 'V009', 'incl' => true, 'unit_kg' => 'KGM', 'unit_pc' => 'EA', 'item_type' => 'EGS',
        'default_code' => '', 'delivery_code' => '', 'start' => '',
    ];
}
function eta_ready(): bool
{
    $c = eta_cfg();
    foreach (['client_id', 'client_secret', 'pos_serial', 'rin', 'activity', 'street'] as $k) if (trim((string)$c[$k]) === '') return false;
    return !empty($c['on']);
}
function eta_hosts(array $c): array
{
    return $c['env'] === 'prod'
        ? ['id' => 'https://id.eta.gov.eg', 'api' => 'https://api.invoicing.eta.gov.eg', 'web' => 'https://invoicing.eta.gov.eg']
        : ['id' => 'https://id.preprod.eta.gov.eg', 'api' => 'https://api.preprod.invoicing.eta.gov.eg', 'web' => 'https://preprod.invoicing.eta.gov.eg'];
}

/** Money/qty as a JSON number with at most 5 decimals; the same text is hashed and sent. */
function eta_n(float $v): float { return round($v, 5); }

/** ETA canonical serialization of one JSON value. */
function eta_serialize($v, string $name = ''): string
{
    if (is_array($v)) {
        if (array_is_list($v)) {
            $s = '';
            foreach ($v as $el) $s .= '"' . strtoupper($name) . '"' . eta_serialize($el, $name);
            return $s;
        }
        $s = '';
        foreach ($v as $k => $el) {
            $s .= '"' . strtoupper((string)$k) . '"';
            $s .= eta_serialize($el, (string)$k);
        }
        return $s;
    }
    if (is_bool($v)) return '"' . ($v ? 'true' : 'false') . '"';
    if ($v === null) return '""';
    if (is_int($v) || is_float($v)) return '"' . json_encode($v) . '"';
    return '"' . (string)$v . '"';
}
function eta_uuid(array $receipt): string
{
    $receipt['header']['uuid'] = '';
    return hash('sha256', eta_serialize($receipt));
}

function eta_pay_code(?string $m): string
{
    return match ((string)$m) { 'cash', 'cod' => 'C', 'card', 'visa', 'pos_card' => 'V', 'points' => 'P', 'voucher', 'credit_note' => 'VO', default => 'O' };
}

/** Build the receipt for a paid order (no uuid chaining yet). */
function eta_build(array $o, string $prevUuid): array
{
    $c = eta_cfg();
    $lines = qall('SELECT l.*, p.eta_code, p.sku FROM order_lines l LEFT JOIN products p ON p.id=l.product_id WHERE l.order_id=?', [(int)$o['id']]);
    $rate = !empty($c['vat_on']) ? (float)$c['vat_rate'] : 0.0;
    $items = []; $totSales = 0.0; $totItemDisc = 0.0; $net = 0.0; $tax = 0.0;
    $mk = function (string $code, string $desc, string $unit, float $qty, float $gross, float $disc) use ($c, $rate, &$items, &$totSales, &$totItemDisc, &$net, &$tax) {
        // gross = qty * shelf price (what the customer saw), disc = line discount, both in EGP
        $f = ($rate > 0 && !empty($c['incl'])) ? 1 + $rate / 100 : 1.0;
        $totalSale = eta_n($gross / $f);
        $d = eta_n($disc / $f);
        $netSale = eta_n($totalSale - $d);
        $t = eta_n($netSale * $rate / 100);
        $it = ['internalCode' => $code, 'description' => mb_substr($desc, 0, 500), 'itemType' => $c['item_type'], 'itemCode' => $code, 'unitType' => $unit,
            'quantity' => eta_n($qty), 'unitPrice' => eta_n($qty > 0 ? $totalSale / $qty : $totalSale), 'netSale' => $netSale, 'totalSale' => $totalSale, 'total' => eta_n($netSale + $t)];
        if ($d > 0) $it['itemDiscountData'] = [['amount' => $d, 'description' => 'خصم']];
        if ($rate > 0) $it['taxableItems'] = [['taxType' => 'T1', 'amount' => $t, 'subType' => $c['vat_sub'], 'rate' => eta_n($rate)]];
        $items[] = $it; $totSales += $totalSale; $totItemDisc += $d; $net += $netSale; $tax += $t;
    };
    foreach ($lines as $l) {
        $code = trim((string)($l['eta_code'] ?: $c['default_code']));
        $unit = $l['unit'] === 'kg' ? $c['unit_kg'] : $c['unit_pc'];
        $gross = ((float)$l['qty'] * (int)$l['price']) / 100;
        $disc = max(0.0, $gross - (int)$l['total'] / 100);
        $mk($code, (string)$l['name'], $unit, (float)$l['qty'], $gross, $disc);
    }
    if ((int)$o['delivery_fee'] > 0) $mk(trim((string)($c['delivery_code'] ?: $c['default_code'])), 'رسوم توصيل', $c['unit_pc'], 1, (int)$o['delivery_fee'] / 100, 0);
    $f = ($rate > 0 && !empty($c['incl'])) ? 1 + $rate / 100 : 1.0;
    $extra = eta_n(((int)$o['discount'] + (int)$o['points_value']) / 100 / $f);
    $r = [
        'header' => ['dateTimeIssued' => gmdate('Y-m-d\TH:i:s\Z', strtotime((string)($o['paid_at'] ?: $o['created_at']))), 'receiptNumber' => (string)$o['code'] . '-' . (int)$o['id'],
            'uuid' => '', 'previousUUID' => $prevUuid, 'referenceOldUUID' => '', 'currency' => 'EGP', 'exchangeRate' => 0, 'sOrderNameCode' => '', 'orderdeliveryMode' => '', 'grossWeight' => 0, 'netWeight' => 0],
        'documentType' => ['receiptType' => 's', 'typeVersion' => '1.2'],
        'seller' => ['rin' => $c['rin'], 'companyTradeName' => $c['trade_name'], 'branchCode' => (string)$c['branch_code'],
            'branchAddress' => ['country' => 'EG', 'governate' => $c['governate'], 'regionCity' => $c['city'], 'street' => $c['street'], 'buildingNumber' => $c['building'] ?: '0'],
            'deviceSerialNumber' => $c['pos_serial'], 'activityCode' => $c['activity']],
        'buyer' => ['type' => 'P'] + (!empty($o['customer_name']) ? ['name' => mb_substr((string)$o['customer_name'], 0, 100)] : []) + (!empty($o['customer_phone']) ? ['mobileNumber' => (string)$o['customer_phone']] : []),
        'itemData' => $items,
        'totalSales' => eta_n($totSales), 'totalCommercialDiscount' => 0, 'totalItemsDiscount' => eta_n($totItemDisc),
    ];
    if ($extra > 0) $r['extraReceiptDiscountData'] = [['amount' => $extra, 'description' => 'خصم الفاتورة']];
    $r += ['netAmount' => eta_n($net), 'feesAmount' => 0, 'totalAmount' => eta_n($net + $tax - $extra)];
    if ($tax > 0) $r['taxTotals'] = [['taxType' => 'T1', 'amount' => eta_n($tax)]];
    $r += ['paymentMethod' => eta_pay_code($o['pay_method'] ?? 'cash'), 'adjustment' => 0];
    return $r;
}

/** Queue every paid sale since the start date that has no receipt yet, in order, building the uuid chain. Returns how many were added. */
function eta_queue_pending(int $limit = 200): int
{
    $c = eta_cfg();
    if (trim((string)$c['pos_serial']) === '') return 0;
    $start = preg_match('/^\d{4}-\d\d-\d\d$/', (string)$c['start']) ? $c['start'] . ' 00:00:00' : date('Y-m-d 00:00:00');
    $rows = qall("SELECT * FROM orders WHERE status='paid' AND refund_of IS NULL AND total>0 AND COALESCE(paid_at, created_at)>=? AND id NOT IN (SELECT order_id FROM eta_receipts) ORDER BY COALESCE(paid_at, created_at), id LIMIT " . (int)$limit, [$start]);
    $n = 0;
    foreach ($rows as $o) {
        $prev = (string)(qv('SELECT uuid FROM eta_receipts WHERE pos_serial=? ORDER BY id DESC LIMIT 1', [$c['pos_serial']]) ?: '');
        $r = eta_build($o, $prev);
        $r['header']['uuid'] = eta_uuid($r);
        insert('eta_receipts', ['order_id' => (int)$o['id'], 'pos_serial' => $c['pos_serial'], 'receipt_number' => $r['header']['receiptNumber'], 'uuid' => $r['header']['uuid'],
            'prev_uuid' => $prev, 'json' => json_encode($r, JSON_UNESCAPED_UNICODE), 'status' => 'queued', 'at' => now()]);
        $n++;
    }
    return $n;
}

function eta_http(string $url, string $method, array $headers, ?string $body): array
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 30, CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_HTTPHEADER => $headers]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, $body);
    $res = curl_exec($ch);
    $http = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    return [$http, $res === false ? null : (string)$res, $err];
}

/** POS login: client credentials + the POS headers. Token cached in kv until it expires. */
function eta_token(bool $fresh = false): string
{
    $c = eta_cfg();
    $cacheKey = 'eta:token:' . md5($c['env'] . $c['client_id'] . $c['pos_serial']);
    if (!$fresh && ($t = kv_get($cacheKey)) && is_array($t) && ($t['exp'] ?? 0) > time() + 60) return (string)$t['token'];
    [$http, $res, $err] = eta_http(eta_hosts($c)['id'] . '/connect/token', 'POST', [
        'Content-Type: application/x-www-form-urlencoded', 'posserial: ' . $c['pos_serial'], 'pososversion: ' . ($c['pos_os'] ?: 'os'),
        'posmodelframework: ' . ($c['pos_model'] ?: ''), 'presharedkey: ' . ($c['psk'] ?: ''),
    ], http_build_query(['grant_type' => 'client_credentials', 'client_id' => $c['client_id'], 'client_secret' => $c['client_secret']]));
    $j = json_decode((string)$res, true) ?: [];
    if ($http !== 200 || empty($j['access_token'])) throw new RuntimeException('تسجيل الدخول لمنظومة الضرائب فشل: ' . ($j['error_description'] ?? $j['error'] ?? ($err ?: 'HTTP ' . $http)));
    kv_set($cacheKey, ['token' => $j['access_token'], 'exp' => time() + (int)($j['expires_in'] ?? 3600)]);
    return (string)$j['access_token'];
}

/** Send queued receipts in batches (in chain order). Returns [sent, rejected, message]. */
function eta_submit(int $batch = 50): array
{
    if (!eta_ready()) return [0, 0, 'الربط مش متفعل أو البيانات ناقصة'];
    $c = eta_cfg();
    $sent = 0; $rej = 0; $msg = '';
    $rows = qall("SELECT * FROM eta_receipts WHERE status IN ('queued','error') ORDER BY id LIMIT " . (int)$batch);
    if (!$rows) return [0, 0, 'مفيش إيصالات مستنية'];
    $token = eta_token();
    $body = json_encode(['receipts' => array_map(fn($r) => json_decode($r['json'], true), $rows)], JSON_UNESCAPED_UNICODE);
    [$http, $res, $err] = eta_http(eta_hosts($c)['api'] . '/api/v1/receiptsubmissions', 'POST', ['Content-Type: application/json', 'Authorization: Bearer ' . $token], $body);
    $j = json_decode((string)$res, true) ?: [];
    $byUuid = [];
    foreach ($rows as $r) $byUuid[$r['uuid']] = $r;
    if ($http === 202 || $http === 200) {
        foreach ((array)($j['acceptedDocuments'] ?? []) as $d) if (isset($byUuid[$d['uuid'] ?? ''])) {
            q("UPDATE eta_receipts SET status='submitted', submission_uuid=?, long_id=?, error=NULL, sent_at=? WHERE id=?", [$j['submissionUUID'] ?? null, $d['longId'] ?? null, now(), $byUuid[$d['uuid']]['id']]); $sent++;
        }
        foreach ((array)($j['rejectedDocuments'] ?? []) as $d) if (isset($byUuid[$d['uuid'] ?? ''])) {
            q("UPDATE eta_receipts SET status='rejected', submission_uuid=?, error=?, sent_at=? WHERE id=?", [$j['submissionUUID'] ?? null, mb_substr(json_encode($d['error'] ?? $d, JSON_UNESCAPED_UNICODE), 0, 1500), now(), $byUuid[$d['uuid']]['id']]); $rej++;
        }
        $msg = 'اتبعت ' . $sent . ($rej ? '، واترفض ' . $rej : '');
    } else {
        $e = mb_substr(($j['error']['message'] ?? '') . ' ' . json_encode($j['error']['details'] ?? ($j ?: $err), JSON_UNESCAPED_UNICODE), 0, 1500);
        foreach ($rows as $r) q("UPDATE eta_receipts SET status='error', error=? WHERE id=?", ['HTTP ' . $http . ' ' . $e, $r['id']]);
        $msg = 'الإرسال فشل (HTTP ' . $http . '): ' . mb_substr($e, 0, 300);
    }
    return [$sent, $rej, $msg];
}

/** Fetch the final status of submitted receipts (Valid / Invalid). */
function eta_refresh(int $limit = 30): int
{
    if (!eta_ready()) return 0;
    $c = eta_cfg(); $n = 0;
    $token = eta_token();
    foreach (qall("SELECT * FROM eta_receipts WHERE status='submitted' ORDER BY id LIMIT " . (int)$limit) as $r) {
        [$http, $res] = eta_http(eta_hosts($c)['api'] . '/api/v1/receipts/' . rawurlencode($r['uuid']) . '/raw', 'GET', ['Authorization: Bearer ' . $token], null);
        $j = json_decode((string)$res, true) ?: [];
        $st = strtolower((string)($j['metadata']['status'] ?? $j['status'] ?? ''));
        if ($http === 200 && in_array($st, ['valid', 'invalid'], true)) {
            q('UPDATE eta_receipts SET status=?, error=? WHERE id=?', [$st === 'valid' ? 'valid' : 'invalid', $st === 'invalid' ? mb_substr(json_encode($j['validationResults'] ?? $j['metadata'] ?? [], JSON_UNESCAPED_UNICODE), 0, 1500) : null, $r['id']]);
            $n++;
        }
    }
    return $n;
}

/** Cheap background run: at most every 5 minutes, queue + send. Called after POS syncs. */
function eta_tick(): void
{
    if (!eta_ready()) return;
    if ((int)kv_get('eta:last') > time() - 300) return;
    kv_set('eta:last', time());
    register_shutdown_function(function () {
        if (function_exists('fastcgi_finish_request')) @fastcgi_finish_request();
        try { eta_queue_pending(); eta_submit(); } catch (Throwable $e) { error_log('kajo eta: ' . $e->getMessage()); }
    });
}
