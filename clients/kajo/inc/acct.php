<?php
// Accounting phase 1: tree chart, account mapping, branches, cost centers, fiscal periods/year close,
// manual journals with approval + attachments, reversing entries, recurring journals, ledgers and statements.
declare(strict_types=1);

const KJ_NATURE = ['dr' => 'مدين', 'cr' => 'دائن'];
const KJ_CC_KINDS = ['line' => 'خط إنتاج / صنف', 'dept' => 'قسم', 'project' => 'مشروع / حملة'];
const KJ_JKINDS = ['auto' => 'تلقائي', 'manual' => 'يدوي', 'opening' => 'أرصدة افتتاحية', 'adjust' => 'تسوية', 'depreciation' => 'إهلاك', 'recurring' => 'متكرر', 'reversal' => 'عكسي', 'closing' => 'إقفال سنة', 'voucher' => 'سند', 'bank' => 'حركة بنكية'];

/** Every operation the system posts by itself, with the default account code it uses. Changing the target here re-routes it everywhere. */
const KJ_ACC_OPS = [
    'المبيعات والإيرادات' => [
        '4100' => 'إيراد المبيعات', '4200' => 'إيراد رسوم التوصيل', '4900' => 'مرتجعات المبيعات',
    ],
    'المخزون والتكلفة' => [
        '1200' => 'المخزون', '5100' => 'تكلفة البضاعة المباعة', '5200' => 'الهالك وتسويات الجرد',
    ],
    'النقدية' => [
        '1100' => 'نقدية الدرج (مبيعات الكاش)', '1110' => 'الخزنة (توريد الدرج، الدفع للموردين)', '6850' => 'عجز وزيادة الخزينة والتقريب',
    ],
    'الموردين والعملاء' => [
        '2100' => 'ذمم الموردين', '1400' => 'ذمم العملاء الآجل',
    ],
    'الموظفين والرواتب' => [
        '6200' => 'مصروف الرواتب', '2200' => 'رواتب مستحقة', '1300' => 'سلف الموظفين',
    ],
    'التوصيل والتطبيقات' => [
        '1160' => 'نقدية مع السائقين (تحصيل عند الاستلام)', '6710' => 'عمولات تطبيقات الطلبات', '6720' => 'أجور شركات التوصيل',
    ],
    'حقوق الملكية' => [
        '3100' => 'رأس المال', '3200' => 'مسحوبات المالك', '3300' => 'أرباح محتجزة (إقفال السنة)',
    ],
];
const KJ_CHANNEL_OPS = ['4100', '4200', '4900', '5100'];

function kj_acct_schema(PDO $pdo): void
{
    $pdo->exec(<<<SQL
    ALTER TABLE accounts ADD COLUMN name_en TEXT NOT NULL DEFAULT '';
    ALTER TABLE accounts ADD COLUMN nature TEXT NOT NULL DEFAULT 'dr';
    ALTER TABLE accounts ADD COLUMN currency TEXT NOT NULL DEFAULT 'EGP';
    ALTER TABLE accounts ADD COLUMN postable INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE accounts ADD COLUMN note TEXT NOT NULL DEFAULT '';
    ALTER TABLE journal ADD COLUMN kind TEXT NOT NULL DEFAULT 'auto';
    ALTER TABLE journal ADD COLUMN attachment TEXT;
    ALTER TABLE journal ADD COLUMN approved_by INTEGER;
    ALTER TABLE journal ADD COLUMN reversal_of INTEGER;
    ALTER TABLE journal ADD COLUMN reversed_by INTEGER;
    ALTER TABLE journal ADD COLUMN branch_id INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE journal_lines ADD COLUMN branch_id INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE journal_lines ADD COLUMN cc_id INTEGER;
    CREATE INDEX jl_cc ON journal_lines(cc_id);
    CREATE INDEX jl_branch ON journal_lines(branch_id);
    CREATE TABLE branches (
        id INTEGER PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, name_en TEXT NOT NULL DEFAULT '', address TEXT DEFAULT '', phone TEXT DEFAULT '',
        wh_id INTEGER, cash_acc INTEGER, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    );
    CREATE TABLE cost_centers (
        id INTEGER PRIMARY KEY, code TEXT NOT NULL, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'dept', parent_id INTEGER,
        active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    );
    CREATE TABLE fiscal_periods (id INTEGER PRIMARY KEY, ym TEXT UNIQUE NOT NULL, status TEXT NOT NULL DEFAULT 'open', closed_by INTEGER, closed_at TEXT);
    CREATE TABLE fiscal_years (
        id INTEGER PRIMARY KEY, label TEXT NOT NULL, starts TEXT NOT NULL, ends TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open',
        closing_journal INTEGER, closed_by INTEGER, closed_at TEXT
    );
    CREATE TABLE journal_drafts (
        id INTEGER PRIMARY KEY, at TEXT NOT NULL, memo TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'manual', lines TEXT NOT NULL, total INTEGER NOT NULL,
        branch_id INTEGER NOT NULL DEFAULT 1, attachment TEXT, status TEXT NOT NULL DEFAULT 'pending', user_id INTEGER, decided_by INTEGER,
        decided_at TEXT, reject_reason TEXT, journal_id INTEGER, created_at TEXT NOT NULL
    );
    CREATE TABLE recurring_journals (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, memo TEXT NOT NULL, lines TEXT NOT NULL, every TEXT NOT NULL DEFAULT 'month',
        next_date TEXT NOT NULL, ends TEXT, branch_id INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1, runs INTEGER NOT NULL DEFAULT 0,
        last_journal INTEGER, user_id INTEGER, created_at TEXT NOT NULL
    );
    ALTER TABLE categories ADD COLUMN cc_id INTEGER;
    ALTER TABLE users ADD COLUMN branch_id INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE orders ADD COLUMN branch_id INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE shifts ADD COLUMN branch_id INTEGER NOT NULL DEFAULT 1;
    SQL);
    $now = date('Y-m-d H:i:s');
    // Natures and posting flags for the existing chart.
    $pdo->exec("UPDATE accounts SET nature = CASE WHEN type IN ('asset','expense') THEN 'dr' ELSE 'cr' END");
    $pdo->exec("UPDATE accounts SET nature='dr' WHERE code IN ('3200','4900')");
    $pdo->exec("UPDATE accounts SET postable=0 WHERE parent_code IS NULL OR code='1450'");
    $en = ['1000' => 'Assets', '1100' => 'Cash drawer', '1110' => 'Main safe', '1120' => 'Bank', '1130' => 'InstaPay wallet', '1140' => 'Vodafone Cash',
        '1150' => 'Card terminal', '1160' => 'Cash with drivers', '1200' => 'Inventory', '1300' => 'Employee advances', '1400' => 'Accounts receivable', '1450' => 'Delivery partners',
        '2000' => 'Liabilities', '2100' => 'Accounts payable', '2200' => 'Salaries payable', '2300' => 'Taxes payable', '3000' => 'Equity', '3100' => 'Capital',
        '3200' => 'Owner drawings', '3300' => 'Retained earnings', '4000' => 'Revenue', '4100' => 'Sales', '4200' => 'Delivery fees', '4900' => 'Sales returns',
        '5000' => 'Cost of sales', '5100' => 'Cost of goods sold', '5200' => 'Waste & count adjustments', '6000' => 'Expenses', '6100' => 'Rent', '6200' => 'Salaries & wages',
        '6300' => 'Utilities', '6400' => 'Packaging', '6500' => 'Marketing', '6600' => 'Maintenance', '6700' => 'Transport', '6710' => 'Ordering app commissions',
        '6720' => 'Courier fees', '6800' => 'Bank & e-payment fees', '6850' => 'Cash over/short', '6900' => 'Miscellaneous'];
    $st = $pdo->prepare('UPDATE accounts SET name_en=? WHERE code=?');
    foreach ($en as $c => $n) $st->execute([$n, $c]);
    // Fixed assets, depreciation and VAT input/output, so the chart covers a trading company.
    $ins = $pdo->prepare('INSERT OR IGNORE INTO accounts(code,name,name_en,type,parent_code,is_cash,system,nature,postable) VALUES(?,?,?,?,?,0,1,?,?)');
    foreach ([
        ['1500', 'الأصول الثابتة', 'Fixed assets', 'asset', '1000', 'dr', 0],
        ['1510', 'محامص ومعدات', 'Roasters & equipment', 'asset', '1500', 'dr', 1],
        ['1520', 'أثاث وديكور', 'Furniture & fit-out', 'asset', '1500', 'dr', 1],
        ['1530', 'سيارات', 'Vehicles', 'asset', '1500', 'dr', 1],
        ['1540', 'أجهزة وكمبيوتر', 'Computers & devices', 'asset', '1500', 'dr', 1],
        ['1590', 'مجمع الإهلاك', 'Accumulated depreciation', 'asset', '1500', 'cr', 1],
        ['1600', 'ضريبة القيمة المضافة على المشتريات', 'Input VAT', 'asset', '1000', 'dr', 1],
        ['2310', 'ضريبة القيمة المضافة على المبيعات', 'Output VAT', 'liability', '2000', 'cr', 1],
        ['6950', 'مصروف الإهلاك', 'Depreciation expense', 'expense', '6000', 'dr', 1],
    ] as $a) $ins->execute($a);
    $pdo->prepare('INSERT INTO branches(code,name,name_en,wh_id,cash_acc,created_at) VALUES(?,?,?,?,?,?)')
        ->execute(['01', 'الفرع الرئيسي', 'Main branch', 1, (int)$pdo->query("SELECT id FROM accounts WHERE code='1110'")->fetchColumn(), $now]);
    // Cost centers: product lines (from the categories) + departments.
    $cc = $pdo->prepare('INSERT INTO cost_centers(code,name,kind,created_at) VALUES(?,?,?,?)');
    $ccId = [];
    foreach ([['L1', 'البن', 'line'], ['L2', 'الكاچو', 'line'], ['L3', 'المكسرات', 'line'], ['L4', 'العسل', 'line'], ['L5', 'الهدايا والعلب', 'line'],
        ['D1', 'المحمصة', 'dept'], ['D2', 'المتجر', 'dept'], ['D3', 'الأونلاين والتوصيل', 'dept'], ['D4', 'الإدارة', 'dept']] as [$c, $n, $k]) {
        $cc->execute([$c, $n, $k, $now]);
        $ccId[$c] = (int)$pdo->lastInsertId();
    }
    foreach ($pdo->query('SELECT id, name_ar, line FROM categories')->fetchAll(PDO::FETCH_ASSOC) as $c) {
        $code = str_contains($c['name_ar'], 'كاچو') || str_contains($c['name_ar'], 'كاجو') ? 'L2' : (['coffee' => 'L1', 'nuts' => 'L3', 'honey' => 'L4', 'gifts' => 'L5'][$c['line']] ?? null);
        if ($code) $pdo->prepare('UPDATE categories SET cc_id=? WHERE id=?')->execute([$ccId[$code], $c['id']]);
    }
    $set = $pdo->prepare('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)');
    $set->execute(['acct', json_encode(['fy_start' => 1, 'currency' => 'EGP', 'vat_on' => false, 'vat_rate' => 14, 'prices_incl_vat' => true,
        'approve_over' => 0, 'late_to_open' => true], JSON_UNESCAPED_UNICODE)]);
    $set->execute(['acc_map', '{}']);
    $set->execute(['acc_map_scope', '{}']);
}

/* ---------------- settings & mapping ---------------- */

function acct_cfg(): array
{
    return array_merge(['fy_start' => 1, 'currency' => 'EGP', 'vat_on' => false, 'vat_rate' => 14, 'prices_incl_vat' => true, 'approve_over' => 0, 'late_to_open' => true], setting('acct', []) ?: []);
}

/** Context used by acc_id(): while an order posts, its branch and channel pick scoped mappings. */
function acc_ctx(?array $set = null): array
{
    static $ctx = ['branch' => null, 'channel' => null];
    if ($set !== null) $ctx = array_merge(['branch' => null, 'channel' => null], $set);
    return $ctx;
}

/** Resolve a default account code through the mapping screen: channel scope, then branch scope, then the global map. */
function acc_resolve(string $code): string
{
    static $map = null, $scope = null;
    if ($map === null) { $map = setting('acc_map', []) ?: []; $scope = setting('acc_map_scope', []) ?: []; }
    $ctx = acc_ctx();
    if ($ctx['channel'] && !empty($scope['ch:' . $ctx['channel']][$code])) return (string)$scope['ch:' . $ctx['channel']][$code];
    if ($ctx['branch'] && !empty($scope['br:' . $ctx['branch']][$code])) return (string)$scope['br:' . $ctx['branch']][$code];
    return (string)($map[$code] ?? $code);
}

/* ---------------- branches, cost centers ---------------- */

function branches(bool $all = false): array { return qall('SELECT * FROM branches' . ($all ? '' : ' WHERE active=1') . ' ORDER BY code'); }
function cost_centers(bool $all = false): array { return qall('SELECT * FROM cost_centers' . ($all ? '' : ' WHERE active=1') . ' ORDER BY kind, code'); }
function user_branch(): int { return (int)(user()['branch_id'] ?? 1) ?: 1; }

/* ---------------- periods ---------------- */

function period_closed(string $date, bool $reset = false): bool
{
    static $closed = null;
    if ($reset) $closed = null;
    if ($closed === null) $closed = array_flip(array_column(qall("SELECT ym FROM fiscal_periods WHERE status='closed'"), 'ym'));
    return isset($closed[substr($date, 0, 7)]);
}

/** Fiscal year that contains $date, from the configured start month. Returns [label, starts, ends]. */
function fiscal_year_of(string $date): array
{
    $m = max(1, min(12, (int)acct_cfg()['fy_start']));
    $y = (int)substr($date, 0, 4); $mo = (int)substr($date, 5, 2);
    $startY = $mo >= $m ? $y : $y - 1;
    $starts = sprintf('%04d-%02d-01', $startY, $m);
    $ends = date('Y-m-d', strtotime($starts . ' +1 year -1 day'));
    return [$m === 1 ? (string)$startY : $startY . '/' . ($startY + 1), $starts, $ends];
}

/* ---------------- tree helpers ---------------- */

/** Accounts ordered as a tree (depth-first), each with 'depth' and 'path' (root code). */
function account_tree(bool $activeOnly = true): array
{
    $rows = qall('SELECT * FROM accounts' . ($activeOnly ? ' WHERE active=1' : '') . ' ORDER BY code');
    $kids = [];
    foreach ($rows as $r) $kids[(string)$r['parent_code']][] = $r;
    $out = [];
    $walk = function (string $parent, int $depth, string $root) use (&$walk, &$out, $kids) {
        foreach ($kids[$parent] ?? [] as $r) {
            $r['depth'] = $depth; $r['root'] = $root ?: $r['code'];
            $out[] = $r;
            $walk($r['code'], $depth + 1, $root ?: $r['code']);
        }
    };
    $walk('', 0, '');
    // orphans (parent missing or inactive) still show
    $seen = array_flip(array_column($out, 'id'));
    foreach ($rows as $r) if (!isset($seen[$r['id']])) { $r['depth'] = 0; $r['root'] = $r['code']; $out[] = $r; }
    return $out;
}

/** Sum leaf balances up the tree: returns [code => debit-minus-credit] including parents. */
function tree_rollup(array $tree, array $bal): array
{
    $byCode = []; $parent = [];
    foreach ($tree as $a) { $byCode[$a['code']] = 0; $parent[$a['code']] = (string)$a['parent_code']; }
    foreach ($tree as $a) {
        $v = ($bal[(int)$a['id']]['d'] ?? 0) - ($bal[(int)$a['id']]['c'] ?? 0);
        if (!$v) continue;
        $c = $a['code'];
        while ($c !== '' && isset($byCode[$c])) { $byCode[$c] += $v; $c = $parent[$c]; }
    }
    return $byCode;
}

function postable_accounts(): array { return qall('SELECT id, code, name, type, currency FROM accounts WHERE active=1 AND postable=1 ORDER BY code'); }

/** Balances per account with optional branch / cost center filters. Closing entries can be left out (for P&L). */
function account_balances_f(?string $from, ?string $to, int $branch = 0, int $cc = 0, bool $noClosing = false): array
{
    $w = '1=1'; $a = [];
    if ($from) { $w .= ' AND j.at>=?'; $a[] = $from . ' 00:00:00'; }
    if ($to) { $w .= ' AND j.at<=?'; $a[] = $to . ' 23:59:59'; }
    if ($branch) { $w .= ' AND l.branch_id=?'; $a[] = $branch; }
    if ($cc) { $w .= ' AND l.cc_id=?'; $a[] = $cc; }
    if ($noClosing) $w .= " AND j.kind<>'closing'";
    $out = [];
    foreach (qall("SELECT l.account_id, SUM(l.debit) d, SUM(l.credit) c FROM journal_lines l JOIN journal j ON j.id=l.journal_id WHERE $w GROUP BY l.account_id", $a) as $r) $out[(int)$r['account_id']] = ['d' => (int)$r['d'], 'c' => (int)$r['c']];
    return $out;
}

/* ---------------- manual journals, approval, reversal ---------------- */

/** Validate posted form lines into [[acc, dr, cr, note, cc, branch], ...]. */
function journal_lines_from_post(array $p): array
{
    $ok = array_flip(array_column(postable_accounts(), 'id'));
    $lines = [];
    foreach (($p['acc'] ?? []) as $i => $acc) {
        $acc = (int)$acc;
        $d = to_cents($p['dr'][$i] ?? 0); $c = to_cents($p['cr'][$i] ?? 0);
        if (!$acc || (!$d && !$c)) continue;
        if (!isset($ok[$acc])) throw new RuntimeException('في سطر على حساب رئيسي (تجميعي). القيود بتنزل على الحسابات الفرعية بس');
        if ($d && $c) throw new RuntimeException('السطر الواحد يا مدين يا دائن');
        $lines[] = [$acc, $d, $c, trim((string)($p['ln'][$i] ?? '')), (int)($p['cc'][$i] ?? 0) ?: null, (int)($p['br'][$i] ?? 0) ?: null];
    }
    if (count($lines) < 2) throw new RuntimeException('القيد محتاج سطرين على الأقل');
    $dr = array_sum(array_column($lines, 1)); $cr = array_sum(array_column($lines, 2));
    if ($dr !== $cr) throw new RuntimeException('القيد مش متزن: مدين ' . money($dr) . ' ودائن ' . money($cr));
    return $lines;
}

/** Manual entry: posts now if the user may approve it (or it is under the limit), otherwise waits for approval. Returns ['posted'|'pending', id]. */
function submit_manual_journal(string $memo, array $lines, string $at, string $kind, int $branch, ?string $file): array
{
    $total = array_sum(array_column($lines, 1));
    $limit = (int)acct_cfg()['approve_over'];
    if (can('finance.approve') || ($limit > 0 && $total <= $limit)) {
        $jid = post_journal($memo, $lines, 'manual', null, $at, ['kind' => $kind, 'branch' => $branch, 'attachment' => $file, 'approved_by' => user()['id'] ?? null]);
        audit('journal.manual', 'journal', $jid, ['total' => $total]);
        return ['posted', $jid];
    }
    $id = insert('journal_drafts', ['at' => $at, 'memo' => $memo, 'kind' => $kind, 'lines' => json_encode($lines), 'total' => $total, 'branch_id' => $branch,
        'attachment' => $file, 'user_id' => user()['id'] ?? null, 'created_at' => now()]);
    audit('journal.draft', 'journal_draft', $id, ['total' => $total]);
    return ['pending', $id];
}

function decide_draft(int $id, bool $approve, string $reason = ''): void
{
    $d = q1("SELECT * FROM journal_drafts WHERE id=? AND status='pending'", [$id]);
    if (!$d) throw new RuntimeException('القيد ده اتعامل معاه قبل كده');
    if (!$approve) {
        update('journal_drafts', $id, ['status' => 'rejected', 'decided_by' => user()['id'], 'decided_at' => now(), 'reject_reason' => $reason]);
        audit('journal.reject', 'journal_draft', $id);
        return;
    }
    $jid = post_journal($d['memo'], json_decode($d['lines'], true), 'manual', null, $d['at'], ['kind' => $d['kind'], 'branch' => (int)$d['branch_id'], 'attachment' => $d['attachment'], 'approved_by' => user()['id']]);
    update('journal_drafts', $id, ['status' => 'approved', 'decided_by' => user()['id'], 'decided_at' => now(), 'journal_id' => $jid]);
    audit('journal.approve', 'journal', $jid);
}

/** Reversing entry instead of deleting: same lines with debit/credit swapped, linked both ways. */
function reverse_journal(int $jid, string $reason, ?string $at = null): int
{
    $j = q1('SELECT * FROM journal WHERE id=?', [$jid]);
    if (!$j) throw new RuntimeException('القيد مش موجود');
    if ($j['reversed_by']) throw new RuntimeException('القيد ده اتعكس قبل كده');
    if ($j['kind'] === 'reversal') throw new RuntimeException('ده قيد عكسي، اعكس الأصلي لو محتاج');
    if ($j['kind'] === 'closing') throw new RuntimeException('قيد إقفال السنة بيتلغي من «إعادة فتح السنة»');
    $lines = array_map(fn($l) => [(int)$l['account_id'], (int)$l['credit'], (int)$l['debit'], $l['note'], $l['cc_id'] ? (int)$l['cc_id'] : null, (int)$l['branch_id']],
        qall('SELECT * FROM journal_lines WHERE journal_id=?', [$jid]));
    $new = post_journal('عكس القيد #' . $jid . ': ' . $j['memo'] . ($reason ? ' · ' . $reason : ''), $lines, 'reversal', $jid, $at ?: now(), ['kind' => 'reversal', 'branch' => (int)$j['branch_id'], 'reversal_of' => $jid, 'approved_by' => user()['id'] ?? null,
        'party' => !empty($j['party_type']) ? [$j['party_type'], (int)$j['party_id'], (string)$j['party_name']] : null]);
    update('journal', $jid, ['reversed_by' => $new]);
    audit('journal.reverse', 'journal', $jid, ['by' => $new, 'reason' => $reason]);
    return $new;
}

/* ---------------- recurring ---------------- */

function next_run(string $date, string $every): string
{
    return date('Y-m-d', strtotime($date . ' +1 ' . (['week' => 'week', 'month' => 'month', 'quarter' => '3 months', 'year' => 'year'][$every] ?? 'month')));
}

/** Post every recurring entry that is due (catching up missed runs). Safe to call on every page load. */
function run_recurring(): int
{
    $n = 0;
    foreach (qall("SELECT * FROM recurring_journals WHERE active=1 AND next_date<=?", [today()]) as $r) {
        $date = $r['next_date']; $guard = 0;
        while ($date <= today() && (!$r['ends'] || $date <= $r['ends']) && $guard++ < 60) {
            $own = !db()->inTransaction();
            try {
                if ($own) db()->beginTransaction();
                if (period_closed($date)) { $date = next_run($date, $r['every']); if ($own) db()->commit(); continue; }
                $jid = post_journal($r['memo'] . ' (' . $date . ')', json_decode($r['lines'], true), 'recurring', (int)$r['id'], $date . ' 08:00:00', ['kind' => 'recurring', 'branch' => (int)$r['branch_id']]);
                $date = next_run($date, $r['every']);
                $n++; $r['runs'] = (int)$r['runs'] + 1;
                update('recurring_journals', (int)$r['id'], ['next_date' => $date, 'runs' => $r['runs'], 'last_journal' => $jid]);
                if ($own) db()->commit();
            } catch (Throwable $e) {
                if ($own && db()->inTransaction()) db()->rollBack();
                break;
            }
        }
        if ($r['ends'] && $date > $r['ends']) update('recurring_journals', (int)$r['id'], ['active' => 0, 'next_date' => $date]);
    }
    return $n;
}

/* ---------------- closing ---------------- */

function close_period(string $ym, bool $close): void
{
    if (!preg_match('/^\d{4}-\d{2}$/', $ym)) throw new RuntimeException('الشهر غلط');
    if (!$close) {
        [, $s, $e] = fiscal_year_of($ym . '-01');
        if (qv("SELECT id FROM fiscal_years WHERE starts=? AND status='closed'", [$s])) throw new RuntimeException('السنة المالية دي مقفلة. افتح السنة الأول');
    }
    if (qv('SELECT id FROM fiscal_periods WHERE ym=?', [$ym])) q('UPDATE fiscal_periods SET status=?, closed_by=?, closed_at=? WHERE ym=?', [$close ? 'closed' : 'open', user()['id'], now(), $ym]);
    else insert('fiscal_periods', ['ym' => $ym, 'status' => $close ? 'closed' : 'open', 'closed_by' => user()['id'], 'closed_at' => now()]);
    period_closed('', true);
    audit($close ? 'period.close' : 'period.open', 'period', null, ['ym' => $ym]);
}

/** Year-end close: zero every income/expense account into retained earnings with one closing entry, then lock all 12 months. */
function close_year(string $starts): int
{
    [$label, $s, $e] = fiscal_year_of($starts);
    if (qv("SELECT id FROM fiscal_years WHERE starts=? AND status='closed'", [$s])) throw new RuntimeException('السنة دي مقفلة بالفعل');
    if ($e >= today()) throw new RuntimeException('السنة لسه ما خلصتش (بتنتهي ' . $e . ')');
    if ((int)qv("SELECT COUNT(*) FROM journal_drafts WHERE status='pending' AND at BETWEEN ? AND ?", [$s . ' 00:00:00', $e . ' 23:59:59'])) throw new RuntimeException('في قيود مستنية اعتماد في السنة دي. اعتمدها أو ارفضها الأول');
    $bal = account_balances_f($s, $e, 0, 0, true);
    $lines = []; $net = 0;
    foreach (qall("SELECT id, code FROM accounts WHERE type IN ('income','expense')") as $a) {
        $v = ($bal[(int)$a['id']]['d'] ?? 0) - ($bal[(int)$a['id']]['c'] ?? 0);
        if (!$v) continue;
        $lines[] = [(int)$a['id'], $v < 0 ? -$v : 0, $v > 0 ? $v : 0, 'إقفال'];
        $net += $v; // debit-positive: expenses minus income = loss
    }
    $re = acc_id('3300');
    if ($lines) $lines[] = [$re, $net > 0 ? $net : 0, $net < 0 ? -$net : 0, $net < 0 ? 'صافي ربح السنة' : 'صافي خسارة السنة'];
    $jid = $lines ? post_journal('إقفال السنة المالية ' . $label, $lines, 'closing', null, $e . ' 23:59:59', ['kind' => 'closing', 'force' => true]) : null;
    $m = $s;
    while ($m <= $e) { if (!period_closed($m)) close_period(substr($m, 0, 7), true); $m = date('Y-m-d', strtotime($m . ' +1 month')); }
    $row = ['label' => $label, 'starts' => $s, 'ends' => $e, 'status' => 'closed', 'closing_journal' => $jid, 'closed_by' => user()['id'], 'closed_at' => now()];
    if ($id = qv('SELECT id FROM fiscal_years WHERE starts=?', [$s])) update('fiscal_years', (int)$id, $row); else insert('fiscal_years', $row);
    audit('year.close', 'fiscal_year', null, ['label' => $label, 'net' => -$net]);
    return (int)$jid;
}

function reopen_year(string $starts): void
{
    $y = q1("SELECT * FROM fiscal_years WHERE starts=? AND status='closed'", [$starts]);
    if (!$y) throw new RuntimeException('السنة دي مش مقفلة');
    if ($y['closing_journal']) { q('DELETE FROM journal_lines WHERE journal_id=?', [$y['closing_journal']]); q('DELETE FROM journal WHERE id=?', [$y['closing_journal']]); }
    update('fiscal_years', (int)$y['id'], ['status' => 'open', 'closing_journal' => null]);
    q("UPDATE fiscal_periods SET status='open' WHERE ym BETWEEN ? AND ?", [substr($y['starts'], 0, 7), substr($y['ends'], 0, 7)]);
    period_closed('', true);
    audit('year.reopen', 'fiscal_year', (int)$y['id']);
}

/* ---------------- order split by cost center ---------------- */

/** Split an amount across the order's product lines (cost centers) by their share of the line totals. Returns [[cc_id|null, amount], ...]. */
function order_cc_split(int $orderId, int $amount, string $field = 'total'): array
{
    if (!$amount) return [];
    $rows = qall("SELECT c.cc_id, SUM(ABS(l.$field)) v FROM order_lines l LEFT JOIN products p ON p.id=l.product_id LEFT JOIN categories c ON c.id=p.cat_id WHERE l.order_id=? GROUP BY c.cc_id", [$orderId]);
    $sum = array_sum(array_column($rows, 'v'));
    if (!$rows || !$sum) return [[null, $amount]];
    $out = []; $left = $amount;
    foreach ($rows as $i => $r) {
        $part = $i === count($rows) - 1 ? $left : (int)round($amount * (int)$r['v'] / $sum);
        $left -= $part;
        if ($part) $out[] = [$r['cc_id'] ? (int)$r['cc_id'] : null, $part];
    }
    return $out;
}
