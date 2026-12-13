<?php
// Accounting setup: tree chart of accounts, account mapping (per operation, branch, channel), branches, cost centers,
// fiscal settings (year start, currency, VAT, approval limit), monthly periods and year-end close.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
$u = require_perm('finance.setup');
$tab = $_GET['tab'] ?? 'chart';
$cfg = acct_cfg();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = $_POST['act'] ?? '';
    try {
        db()->beginTransaction();
        switch ($act) {
            case 'account': {
                $id = (int)($_POST['id'] ?? 0);
                $name = trim((string)($_POST['name'] ?? ''));
                if ($name === '') throw new RuntimeException('اكتب اسم الحساب');
                $row = ['name' => $name, 'name_en' => trim((string)($_POST['name_en'] ?? '')), 'nature' => ($_POST['nature'] ?? 'dr') === 'cr' ? 'cr' : 'dr',
                    'currency' => strtoupper(substr(preg_replace('/[^A-Za-z]/', '', (string)($_POST['currency'] ?? 'EGP')), 0, 3)) ?: 'EGP',
                    'is_cash' => !empty($_POST['is_cash']) ? 1 : 0, 'note' => trim((string)($_POST['note'] ?? ''))];
                if ($id) {
                    $a = q1('SELECT * FROM accounts WHERE id=?', [$id]);
                    if (!$a) throw new RuntimeException('الحساب مش موجود');
                    $hasLines = (int)qv('SELECT COUNT(*) FROM journal_lines WHERE account_id=?', [$id]);
                    $hasKids = (int)qv('SELECT COUNT(*) FROM accounts WHERE parent_code=?', [$a['code']]);
                    $postable = !empty($_POST['postable']) ? 1 : 0;
                    if ($postable && $hasKids) throw new RuntimeException('الحساب ده تحته حسابات فرعية، لازم يفضل تجميعي');
                    if (!$postable && $hasLines) throw new RuntimeException('الحساب ده عليه قيود، ما ينفعش يتحول لتجميعي');
                    $active = !empty($_POST['active']) ? 1 : 0;
                    if (!$active) {
                        $b = (int)qv('SELECT COALESCE(SUM(debit-credit),0) FROM journal_lines WHERE account_id=?', [$id]);
                        if ($b) throw new RuntimeException('ما ينفعش توقف حساب رصيده مش صفر (' . money(abs($b)) . ')');
                        if ($hasKids) throw new RuntimeException('وقف الحسابات الفرعية الأول');
                        $mapped = array_merge(array_values(setting('acc_map', []) ?: []), array_values(setting('pay_accounts', []) ?: []));
                        if (in_array($a['code'], array_map('strval', $mapped), true) || (int)$a['system'] && !isset((setting('acc_map', []) ?: [])[$a['code']])) throw new RuntimeException('الحساب ده مربوط بعملية في النظام. غيّر الربط الأول من «ربط الحسابات»');
                    }
                    update('accounts', $id, $row + ['postable' => $postable, 'active' => $active]);
                    audit('account.edit', 'account', $id);
                    flash('اتحفظ الحساب');
                } else {
                    $parent = q1('SELECT * FROM accounts WHERE code=?', [(string)($_POST['parent'] ?? '')]);
                    if (!$parent) throw new RuntimeException('اختار الحساب الأب');
                    if ((int)qv('SELECT COUNT(*) FROM journal_lines WHERE account_id=?', [$parent['id']])) throw new RuntimeException('الحساب الأب عليه قيود مباشرة. اختار حساب تجميعي، أو اعمل حساب أب جديد');
                    $depth = 1; $c = $parent;
                    while ($c && $c['parent_code']) { $depth++; $c = q1('SELECT * FROM accounts WHERE code=?', [$c['parent_code']]); }
                    if ($depth >= 6) throw new RuntimeException('أقصى عمق للشجرة 6 مستويات');
                    $code = preg_replace('/\D/', '', (string)($_POST['code'] ?? ''));
                    if ($code === '' || qv('SELECT id FROM accounts WHERE code=?', [$code])) throw new RuntimeException('الكود فاضي أو مستخدم قبل كده');
                    if (!str_starts_with($code, substr($parent['code'], 0, 1))) throw new RuntimeException('كود الحساب لازم يبدأ بنفس أول رقم في الحساب الأب (' . substr($parent['code'], 0, 1) . ')');
                    insert('accounts', $row + ['code' => $code, 'type' => $parent['type'], 'parent_code' => $parent['code'], 'system' => 0, 'active' => 1, 'postable' => !empty($_POST['postable']) ? 1 : 0]);
                    if ((int)$parent['postable']) q('UPDATE accounts SET postable=0 WHERE id=?', [$parent['id']]);
                    audit('account.add', 'account', null, ['code' => $code]);
                    flash('اتضاف الحساب ' . $code);
                }
                break;
            }
            case 'map': {
                $ok = array_column(postable_accounts(), 'code');
                $map = [];
                foreach (($_POST['map'] ?? []) as $def => $code) if ($code !== '' && $code !== (string)$def && in_array((string)$code, $ok, true)) $map[(string)$def] = (string)$code;
                set_setting('acc_map', (object)$map);
                $pay = setting('pay_accounts', []) ?: [];
                foreach (($_POST['pay'] ?? []) as $m => $code) if (in_array((string)$code, $ok, true)) $pay[$m] = (string)$code;
                set_setting('pay_accounts', $pay);
                audit('acc_map.save', 'settings');
                flash('اتحفظ ربط الحسابات. كل الحركات الجاية هتنزل على الحسابات الجديدة');
                break;
            }
            case 'scope_add': case 'scope_del': {
                $scope = setting('acc_map_scope', []) ?: [];
                $key = (string)($_POST['scope'] ?? '');
                $op = (string)($_POST['op'] ?? '');
                if (!preg_match('/^(br:\d+|ch:[a-z_]+)$/', $key)) throw new RuntimeException('اختار الفرع أو القناة');
                if ($act === 'scope_del') unset($scope[$key][$op]);
                else {
                    $code = (string)($_POST['code'] ?? '');
                    if (!in_array($code, array_column(postable_accounts(), 'code'), true)) throw new RuntimeException('اختار حساب فرعي');
                    $scope[$key][$op] = $code;
                }
                foreach ($scope as $k => $v) if (!$v) unset($scope[$k]);
                set_setting('acc_map_scope', (object)$scope);
                flash('اتحفظ');
                break;
            }
            case 'branch': {
                $id = (int)($_POST['id'] ?? 0);
                $row = ['code' => trim((string)$_POST['code']), 'name' => trim((string)$_POST['name']), 'name_en' => trim((string)($_POST['name_en'] ?? '')),
                    'address' => trim((string)($_POST['address'] ?? '')), 'phone' => trim((string)($_POST['phone'] ?? '')),
                    'wh_id' => (int)($_POST['wh_id'] ?? 0) ?: null, 'cash_acc' => (int)($_POST['cash_acc'] ?? 0) ?: null, 'active' => $id && empty($_POST['active']) ? 0 : 1];
                if ($row['name'] === '' || $row['code'] === '') throw new RuntimeException('اكتب الكود والاسم');
                if ($id) update('branches', $id, $row); else insert('branches', $row + ['created_at' => now()]);
                flash('اتحفظ الفرع');
                break;
            }
            case 'cc': {
                $id = (int)($_POST['id'] ?? 0);
                $row = ['code' => trim((string)$_POST['code']), 'name' => trim((string)$_POST['name']), 'kind' => array_key_exists($_POST['kind'] ?? '', KJ_CC_KINDS) ? $_POST['kind'] : 'dept',
                    'parent_id' => (int)($_POST['parent_id'] ?? 0) ?: null, 'active' => $id && empty($_POST['active']) ? 0 : 1];
                if ($row['name'] === '' || $row['code'] === '') throw new RuntimeException('اكتب الكود والاسم');
                if ($id) update('cost_centers', $id, $row); else insert('cost_centers', $row + ['created_at' => now()]);
                flash('اتحفظ مركز التكلفة');
                break;
            }
            case 'cat_cc': {
                foreach (($_POST['cat'] ?? []) as $cid => $cc) q('UPDATE categories SET cc_id=? WHERE id=?', [(int)$cc ?: null, (int)$cid]);
                flash('اتحفظ ربط الأقسام بمراكز التكلفة');
                break;
            }
            case 'cfg': {
                set_setting('acct', ['fy_start' => max(1, min(12, (int)$_POST['fy_start'])), 'currency' => strtoupper(substr(preg_replace('/[^A-Za-z]/', '', (string)$_POST['currency']), 0, 3)) ?: 'EGP',
                    'vat_on' => !empty($_POST['vat_on']), 'vat_rate' => max(0, min(50, (float)$_POST['vat_rate'])), 'prices_incl_vat' => !empty($_POST['prices_incl_vat']),
                    'approve_over' => to_cents($_POST['approve_over'] ?? 0), 'late_to_open' => true]);
                audit('acct.settings', 'settings');
                flash('اتحفظت الإعدادات المحاسبية');
                break;
            }
            case 'user_branch': {
                foreach (($_POST['ub'] ?? []) as $uid => $b) q('UPDATE users SET branch_id=? WHERE id=?', [max(1, (int)$b), (int)$uid]);
                flash('اتحفظ');
                break;
            }
            case 'period': {
                if (!can('finance.approve')) throw new RuntimeException('إقفال الفترات محتاج صلاحية الاعتماد');
                close_period((string)$_POST['ym'], ($_POST['do'] ?? '') === 'close');
                flash(($_POST['do'] ?? '') === 'close' ? 'اتقفل الشهر. محدش يقدر يسجل فيه قيود يدوية' : 'اتفتح الشهر');
                break;
            }
            case 'year': {
                if (!can('finance.approve')) throw new RuntimeException('إقفال السنة محتاج صلاحية الاعتماد');
                if (($_POST['do'] ?? '') === 'close') { $jid = close_year((string)$_POST['starts']); flash('اتقفلت السنة' . ($jid ? '، وقيد الإقفال رقم #' . $jid : '')); }
                else { reopen_year((string)$_POST['starts']); flash('اتفتحت السنة واتلغى قيد الإقفال'); }
                break;
            }
        }
        db()->commit();
    } catch (Throwable $e) {
        if (db()->inTransaction()) db()->rollBack();
        flash($e->getMessage(), 'err');
    }
    redirect('accounting.php?tab=' . urlencode($tab));
}

$tree = account_tree(false);
$bal = account_balances_f(null, null);
$roll = tree_rollup($tree, $bal);
$post = postable_accounts();
$accOpt = function (string $cur, bool $blank = false) use ($post): string {
    $h = $blank ? '<option value="">— الافتراضي —</option>' : '';
    foreach ($post as $a) $h .= '<option value="' . e($a['code']) . '"' . ($a['code'] === $cur ? ' selected' : '') . '>' . e($a['code'] . ' · ' . $a['name']) . '</option>';
    return $h;
};
$brs = branches(true);
$ccs = cost_centers(true);
$months = ['', 'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

layout_head('إعداد الحسابات', 'accounting.php');
$tabs = ['chart' => 'دليل الحسابات (شجري)', 'map' => 'ربط الحسابات', 'branches' => 'الفروع ومراكز التكلفة', 'periods' => 'الفترات والإقفال', 'cfg' => 'الإعدادات المحاسبية'];
?>
<div class="tabs-nav"><?php foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>'; ?><a href="finance.php">← المالية والقيود والقوائم</a></div>

<?php if ($tab === 'chart'):
    $edit = (int)($_GET['edit'] ?? 0) ? q1('SELECT * FROM accounts WHERE id=?', [(int)$_GET['edit']]) : null;
    $addTo = (string)($_GET['add'] ?? '');
    $suggest = function (string $parent): string {
        $kids = array_column(qall('SELECT code FROM accounts WHERE parent_code=? ORDER BY code', [$parent]), 'code');
        if ($kids) { $last = end($kids); return (string)((int)$last + (strlen($last) > 4 ? 1 : 10)); }
        if (substr($parent, -1) !== '0') return $parent . '1';
        return (string)((int)$parent + (substr($parent, -3) === '000' ? 100 : (substr($parent, -2) === '00' ? 10 : 1)));
    };
?>
<div class="grid2" style="grid-template-columns:2fr 1fr">
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">دليل الحسابات</h3><span class="grow"></span><span class="small muted">الحسابات التجميعية بالخط العريض، والقيود بتنزل على الفرعية بس</span><button class="btn sm" onclick="print()">طباعة</button></div>
<table class="t"><tr><th>الكود</th><th>الحساب</th><th>الطبيعة</th><th>العملة</th><th>الرصيد</th><th></th></tr>
<?php foreach ($tree as $a): $v = $roll[$a['code']] ?? 0; $shown = $a['nature'] === 'cr' ? -$v : $v; ?>
<tr class="<?= $a['postable'] ? '' : 'sub' ?><?= $a['active'] ? '' : ' muted' ?>"><td dir="ltr" class="small"><?= e($a['code']) ?></td>
<td style="padding-inline-start:<?= 8 + $a['depth'] * 18 ?>px"><?= $a['postable'] ? '' : '<b>' ?><?= e($a['name']) ?><?= $a['postable'] ? '' : '</b>' ?><?= $a['name_en'] ? ' <span class="small muted" dir="ltr">' . e($a['name_en']) . '</span>' : '' ?><?= $a['is_cash'] ? ' <span class="badge ok">نقدية</span>' : '' ?><?= $a['active'] ? '' : ' <span class="badge mute">موقوف</span>' ?></td>
<td class="small"><?= KJ_NATURE[$a['nature']] ?? '' ?></td><td class="small" dir="ltr"><?= e($a['currency']) ?></td><td class="n"><?= $v ? money($shown) : '' ?></td>
<td class="small" style="white-space:nowrap"><a href="?tab=chart&edit=<?= $a['id'] ?>">تعديل</a><?= $a['postable'] && (int)qv('SELECT COUNT(*) FROM journal_lines WHERE account_id=?', [$a['id']]) ? '' : ' · <a href="?tab=chart&add=' . e($a['code']) . '">+ فرعي</a>' ?><?= $a['postable'] ? ' · <a href="finance.php?tab=ledger&acc=' . $a['id'] . '">كشف</a>' : '' ?></td></tr>
<?php endforeach; ?></table></div>
<div>
<?php if ($edit): ?>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="account"><input type="hidden" name="id" value="<?= $edit['id'] ?>">
  <h3>تعديل <?= e($edit['code']) ?></h3>
  <label>الاسم بالعربي</label><input name="name" value="<?= e($edit['name']) ?>" required>
  <label>الاسم بالإنجليزي</label><input name="name_en" value="<?= e($edit['name_en']) ?>" dir="ltr">
  <div class="row"><div><label>الطبيعة</label><select name="nature"><?= sel(KJ_NATURE, $edit['nature']) ?></select></div><div><label>العملة</label><input name="currency" value="<?= e($edit['currency']) ?>" dir="ltr" maxlength="3"></div></div>
  <label>ملاحظة</label><input name="note" value="<?= e($edit['note']) ?>">
  <label class="chk"><input type="checkbox" name="postable" value="1"<?= $edit['postable'] ? ' checked' : '' ?>> حساب فرعي (بتنزل عليه قيود)</label>
  <label class="chk"><input type="checkbox" name="is_cash" value="1"<?= $edit['is_cash'] ? ' checked' : '' ?>> حساب نقدية (خزنة، بنك، محفظة)</label>
  <label class="chk"><input type="checkbox" name="active" value="1"<?= $edit['active'] ? ' checked' : '' ?>> شغال</label>
  <div class="bar-actions" style="margin-top:14px"><a class="btn" href="?tab=chart">إلغاء</a><button class="btn primary">حفظ</button></div></form>
<?php else: $pc = $addTo ?: '6000'; ?>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="account"><h3>حساب جديد</h3>
  <label>تحت الحساب</label><select name="parent" onchange="location='?tab=chart&add='+this.value"><?php foreach ($tree as $a) if (!$a['postable'] || !(int)qv('SELECT COUNT(*) FROM journal_lines WHERE account_id=?', [$a['id']])) echo '<option value="' . e($a['code']) . '"' . ($a['code'] === $pc ? ' selected' : '') . '>' . str_repeat('— ', $a['depth']) . e($a['code'] . ' · ' . $a['name']) . '</option>'; ?></select>
  <div class="row"><div><label>الكود</label><input name="code" inputmode="numeric" required value="<?= e($suggest($pc)) ?>" dir="ltr"></div><div><label>العملة</label><input name="currency" value="<?= e($cfg['currency']) ?>" dir="ltr" maxlength="3"></div></div>
  <label>الاسم بالعربي</label><input name="name" required placeholder="مثال: بنزين عربية التوصيل">
  <label>الاسم بالإنجليزي</label><input name="name_en" dir="ltr">
  <label>الطبيعة</label><select name="nature"><?= sel(KJ_NATURE, in_array(substr($pc, 0, 1), ['1', '5', '6'], true) ? 'dr' : 'cr') ?></select>
  <label class="chk"><input type="checkbox" name="postable" value="1" checked> حساب فرعي (بتنزل عليه قيود). شيل العلامة لو هيبقى تحته حسابات</label>
  <label class="chk"><input type="checkbox" name="is_cash" value="1"> حساب نقدية</label>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">إضافة</button></div></form>
<?php endif; ?>
<div class="card"><h3>إزاي الشجرة شغالة</h3><p class="help">لحد 6 مستويات. الحساب التجميعي (زي «المصروفات») رصيده مجموع اللي تحته، والفرعي هو اللي بتنزل عليه القيود. لو ضفت حساب تحت حساب فرعي ما عليهوش قيود، بيتحول لتجميعي لوحده. الحسابات اللي عليها قيود ما بتتمسحش، بتتوقف بس لما رصيدها يبقى صفر.</p></div>
</div></div>

<?php elseif ($tab === 'map'):
    $map = setting('acc_map', []) ?: [];
    $scope = setting('acc_map_scope', []) ?: [];
    $pay = setting('pay_accounts', []) ?: [];
    $methods = (setting('pay_methods', []) ?: []);
    $payNames = ['cash' => 'كاش', 'card' => 'فيزا', 'instapay' => 'InstaPay', 'vfcash' => 'فودافون كاش', 'bank' => 'تحويل بنكي'];
    $allOps = array_merge(...array_values(KJ_ACC_OPS));
    $chs = KJ_CHANNELS;
?>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="map">
<div class="bar-actions" style="margin:0"><h3 style="margin:0">ربط الحسابات</h3><span class="grow"></span><button class="btn primary">حفظ الربط</button></div>
<p class="help">كل عملية في النظام بتعمل قيدها لوحدها. من هنا بتحدد كل عملية بتنزل على أنهي حساب. التغيير بيسري على الحركات الجاية، والقديمة بتفضل زي ما هي.</p>
<div class="grid2">
<?php foreach (KJ_ACC_OPS as $grp => $ops): ?>
<div><h4><?= e($grp) ?></h4><table class="t"><?php foreach ($ops as $def => $label): ?><tr><td><?= e($label) ?><div class="small muted">الافتراضي <?= e($def) ?></div></td><td><select name="map[<?= e($def) ?>]"><?= $accOpt((string)($map[$def] ?? $def)) ?></select></td></tr><?php endforeach; ?></table></div>
<?php endforeach; ?>
<div><h4>طرق الدفع</h4><table class="t"><?php foreach (array_unique(array_merge(array_keys($payNames), array_map(fn($m) => is_array($m) ? ($m['key'] ?? '') : (string)$m, $methods))) as $m): if ($m === '') continue; ?><tr><td><?= e($payNames[$m] ?? $m) ?></td><td><select name="pay[<?= e($m) ?>]"><?= $accOpt((string)($pay[$m] ?? '1100')) ?></select></td></tr><?php endforeach; ?>
<tr><td class="small muted" colspan="2">الدفع عن طريق تطبيقات الطلبات بينزل على الحساب الجاري لكل تطبيق، والتحصيل عند الاستلام على «نقدية مع السائقين».</td></tr></table></div>
</div></form>

<div class="grid2">
<div class="card"><h3>ربط خاص بفرع أو قناة بيع</h3><p class="help">مثال: مبيعات تطبيق طلبات على حساب «مبيعات التطبيقات»، أو مبيعات الفرع التاني على حساب لوحده. الربط الخاص بالقناة بيكسب على الفرع، والفرع بيكسب على العام.</p>
<table class="t"><tr><th>النطاق</th><th>العملية</th><th>الحساب</th><th></th></tr>
<?php $any = false; foreach ($scope as $key => $ops) foreach ($ops as $op => $code): $any = true;
    $lbl = str_starts_with($key, 'br:') ? 'فرع: ' . ((string)qv('SELECT name FROM branches WHERE id=?', [(int)substr($key, 3)])) : 'قناة: ' . ($chs[substr($key, 3)] ?? substr($key, 3)); ?>
<tr><td><?= e($lbl) ?></td><td><?= e($allOps[$op] ?? $op) ?></td><td dir="ltr" class="small"><?= e($code . ' · ' . (string)qv('SELECT name FROM accounts WHERE code=?', [$code])) ?></td>
<td><form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="scope_del"><input type="hidden" name="scope" value="<?= e($key) ?>"><input type="hidden" name="op" value="<?= e($op) ?>"><button class="btn sm">شيل</button></form></td></tr>
<?php endforeach; ?><?php if (!$any): ?><tr><td colspan="4" class="muted">مفيش ربط خاص. كل الفروع والقنوات على الربط العام.</td></tr><?php endif; ?></table></div>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="scope_add"><h3>إضافة ربط خاص</h3>
  <label>النطاق</label><select name="scope"><?php foreach ($brs as $b) echo '<option value="br:' . $b['id'] . '">فرع: ' . e($b['name']) . '</option>'; foreach ($chs as $k => $l) echo '<option value="ch:' . e($k) . '">قناة: ' . e(is_array($l) ? ($l[0] ?? $k) : $l) . '</option>'; ?></select>
  <label>العملية</label><select name="op"><?php foreach ($allOps as $k => $l) echo '<option value="' . e($k) . '"' . ($k === '4100' ? ' selected' : '') . '>' . e($l) . '</option>'; ?></select>
  <label>الحساب</label><select name="code"><?= $accOpt('4100') ?></select>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">إضافة</button></div></form>
</div>

<?php elseif ($tab === 'branches'):
    $whs = qall('SELECT id, name FROM warehouses WHERE active=1 ORDER BY sort, id');
    $cash = cash_accounts();
    $eb = (int)($_GET['b'] ?? 0) ? q1('SELECT * FROM branches WHERE id=?', [(int)$_GET['b']]) : null;
    $ec = (int)($_GET['c'] ?? 0) ? q1('SELECT * FROM cost_centers WHERE id=?', [(int)$_GET['c']]) : null;
    $cats = qall('SELECT id, name_ar, cc_id FROM categories WHERE active=1 ORDER BY sort');
    $users = qall('SELECT id, name, role, branch_id FROM users WHERE active=1 ORDER BY name');
?>
<div class="grid2">
<div class="card"><h3>الفروع</h3><table class="t"><tr><th>الكود</th><th>الفرع</th><th>المخزن</th><th>الخزنة</th><th></th></tr>
<?php foreach ($brs as $b): ?><tr class="<?= $b['active'] ? '' : 'muted' ?>"><td dir="ltr"><?= e($b['code']) ?></td><td><b><?= e($b['name']) ?></b><div class="small muted"><?= e((string)$b['address']) ?></div></td><td class="small"><?= e((string)qv('SELECT name FROM warehouses WHERE id=?', [(int)$b['wh_id']])) ?></td><td class="small"><?= e((string)qv('SELECT name FROM accounts WHERE id=?', [(int)$b['cash_acc']])) ?></td><td><a href="?tab=branches&b=<?= $b['id'] ?>">تعديل</a></td></tr><?php endforeach; ?></table>
<p class="help">كل قيد بيتسجل عليه الفرع، فبتطلع قائمة الدخل والميزان لكل فرع لوحده أو للشركة كلها. فاتورة الكاشير بتاخد فرع الكاشير.</p></div>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="branch"><input type="hidden" name="id" value="<?= (int)($eb['id'] ?? 0) ?>"><h3><?= $eb ? 'تعديل فرع' : 'فرع جديد' ?></h3>
  <div class="row"><div><label>الكود</label><input name="code" value="<?= e($eb['code'] ?? sprintf('%02d', count($brs) + 1)) ?>" dir="ltr" required></div><div style="flex:2"><label>الاسم</label><input name="name" value="<?= e($eb['name'] ?? '') ?>" required></div></div>
  <label>الاسم بالإنجليزي</label><input name="name_en" value="<?= e($eb['name_en'] ?? '') ?>" dir="ltr">
  <div class="row"><div><label>العنوان</label><input name="address" value="<?= e($eb['address'] ?? '') ?>"></div><div><label>التليفون</label><input name="phone" value="<?= e($eb['phone'] ?? '') ?>" dir="ltr"></div></div>
  <div class="row"><div><label>مخزن البيع</label><select name="wh_id"><option value="">—</option><?php foreach ($whs as $w) echo '<option value="' . $w['id'] . '"' . ((int)($eb['wh_id'] ?? 0) === (int)$w['id'] ? ' selected' : '') . '>' . e($w['name']) . '</option>'; ?></select></div>
  <div><label>خزنة الفرع</label><select name="cash_acc"><option value="">—</option><?php foreach ($cash as $a) echo '<option value="' . $a['id'] . '"' . ((int)($eb['cash_acc'] ?? 0) === (int)$a['id'] ? ' selected' : '') . '>' . e($a['name']) . '</option>'; ?></select></div></div>
  <?php if ($eb): ?><label class="chk"><input type="checkbox" name="active" value="1"<?= $eb['active'] ? ' checked' : '' ?>> شغال</label><?php endif; ?>
  <div class="bar-actions" style="margin-top:14px"><?php if ($eb): ?><a class="btn" href="?tab=branches">إلغاء</a><?php endif; ?><button class="btn primary">حفظ</button></div></form>
</div>

<div class="grid2">
<div class="card"><h3>مراكز التكلفة</h3><table class="t"><tr><th>الكود</th><th>المركز</th><th>النوع</th><th></th></tr>
<?php foreach ($ccs as $c): ?><tr class="<?= $c['active'] ? '' : 'muted' ?>"><td dir="ltr"><?= e($c['code']) ?></td><td><?= e($c['name']) ?></td><td class="small"><?= e(KJ_CC_KINDS[$c['kind']] ?? $c['kind']) ?></td><td><a href="?tab=branches&c=<?= $c['id'] ?>">تعديل</a></td></tr><?php endforeach; ?></table>
<p class="help">مبيعات كل فاتورة وتكلفتها بتتقسم لوحدها على مراكز التكلفة حسب قسم كل صنف، فبتطلع ربحية البن والكاچو والمكسرات والعسل كل واحد لوحده. المصروفات بتختار مركزها في القيد.</p></div>
<div>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="cc"><input type="hidden" name="id" value="<?= (int)($ec['id'] ?? 0) ?>"><h3><?= $ec ? 'تعديل مركز تكلفة' : 'مركز تكلفة جديد' ?></h3>
  <div class="row"><div><label>الكود</label><input name="code" value="<?= e($ec['code'] ?? '') ?>" dir="ltr" required></div><div style="flex:2"><label>الاسم</label><input name="name" value="<?= e($ec['name'] ?? '') ?>" required></div></div>
  <div class="row"><div><label>النوع</label><select name="kind"><?= sel(KJ_CC_KINDS, $ec['kind'] ?? 'dept') ?></select></div>
  <div><label>تحت مركز</label><select name="parent_id"><option value="">—</option><?php foreach ($ccs as $c) if ((int)$c['id'] !== (int)($ec['id'] ?? 0)) echo '<option value="' . $c['id'] . '"' . ((int)($ec['parent_id'] ?? 0) === (int)$c['id'] ? ' selected' : '') . '>' . e($c['name']) . '</option>'; ?></select></div></div>
  <?php if ($ec): ?><label class="chk"><input type="checkbox" name="active" value="1"<?= $ec['active'] ? ' checked' : '' ?>> شغال</label><?php endif; ?>
  <div class="bar-actions" style="margin-top:14px"><?php if ($ec): ?><a class="btn" href="?tab=branches">إلغاء</a><?php endif; ?><button class="btn primary">حفظ</button></div></form>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="cat_cc"><h3>أقسام الأصناف ← مراكز التكلفة</h3>
  <table class="t"><?php foreach ($cats as $c): ?><tr><td><?= e($c['name_ar']) ?></td><td><select name="cat[<?= $c['id'] ?>]"><option value="">—</option><?php foreach ($ccs as $x) echo '<option value="' . $x['id'] . '"' . ((int)$c['cc_id'] === (int)$x['id'] ? ' selected' : '') . '>' . e($x['name']) . '</option>'; ?></select></td></tr><?php endforeach; ?></table>
  <div class="bar-actions" style="margin-top:10px"><button class="btn">حفظ</button></div></form>
</div></div>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="user_branch"><h3>فرع كل مستخدم</h3>
  <table class="t"><?php foreach ($users as $x): ?><tr><td><?= e($x['name']) ?> <span class="small muted"><?= e(KJ_ROLES[$x['role']][0] ?? $x['role']) ?></span></td><td><select name="ub[<?= $x['id'] ?>]"><?php foreach ($brs as $b) echo '<option value="' . $b['id'] . '"' . ((int)$x['branch_id'] === (int)$b['id'] ? ' selected' : '') . '>' . e($b['name']) . '</option>'; ?></select></td></tr><?php endforeach; ?></table>
  <div class="bar-actions" style="margin-top:10px"><button class="btn">حفظ</button></div></form>

<?php elseif ($tab === 'periods'):
    [$fyLabel, $fyS, $fyE] = fiscal_year_of(today());
    $years = [];
    foreach ([2, 1, 0] as $back) { $d = date('Y-m-d', strtotime($fyS . " -$back year")); $years[] = fiscal_year_of($d); }
    $closedY = []; foreach (qall('SELECT * FROM fiscal_years') as $y) $closedY[$y['starts']] = $y;
    $per = []; foreach (qall('SELECT * FROM fiscal_periods') as $p) $per[$p['ym']] = $p;
    $first = (string)qv('SELECT MIN(at) FROM journal');
    $approver = can('finance.approve');
?>
<?php foreach (array_reverse($years) as [$label, $s, $e]): if ($first && $e < substr($first, 0, 10) && !isset($closedY[$s])) continue; $yc = ($closedY[$s]['status'] ?? '') === 'closed'; ?>
<div class="card"><div class="bar-actions" style="margin:0"><h3 style="margin:0">السنة المالية <?= e($label) ?> <span class="small muted"><?= e($s) ?> → <?= e($e) ?></span> <?= $yc ? '<span class="badge mute">مقفلة</span>' : '<span class="badge ok">مفتوحة</span>' ?></h3><span class="grow"></span>
<?php if ($approver): ?><form method="post" onsubmit="return confirm('<?= $yc ? 'إعادة فتح السنة هتلغي قيد الإقفال وتفتح كل شهورها. متأكد؟' : 'إقفال السنة: كل الإيرادات والمصروفات هتترحّل للأرباح المحتجزة وكل الشهور هتتقفل. متأكد؟' ?>')"><?= csrf_field() ?><input type="hidden" name="act" value="year"><input type="hidden" name="starts" value="<?= e($s) ?>"><input type="hidden" name="do" value="<?= $yc ? 'open' : 'close' ?>"><button class="btn <?= $yc ? '' : 'primary' ?>" <?= !$yc && $e >= today() ? 'disabled title="السنة لسه ما خلصتش"' : '' ?>><?= $yc ? 'إعادة فتح السنة' : 'إقفال السنة' ?></button></form><?php endif; ?></div>
<?php if ($yc && $closedY[$s]['closing_journal']): ?><p class="small">قيد الإقفال: <a href="finance.php?tab=journal&jid=<?= (int)$closedY[$s]['closing_journal'] ?>">#<?= (int)$closedY[$s]['closing_journal'] ?></a></p><?php endif; ?>
<div class="periods"><?php $m = $s; while ($m <= $e): $ym = substr($m, 0, 7); $c = ($per[$ym]['status'] ?? 'open') === 'closed'; $future = $m > today(); ?>
  <div class="period <?= $c ? 'closed' : '' ?>"><b><?= $months[(int)substr($ym, 5, 2)] ?> <?= substr($ym, 0, 4) ?></b><span class="small"><?= $c ? 'مقفل' : ($future ? 'لسه' : 'مفتوح') ?></span>
  <?php if ($approver && !$future && !$yc): ?><form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="period"><input type="hidden" name="ym" value="<?= $ym ?>"><input type="hidden" name="do" value="<?= $c ? 'open' : 'close' ?>"><button class="btn sm"><?= $c ? 'فتح' : 'إقفال' ?></button></form><?php endif; ?></div>
<?php $m = date('Y-m-d', strtotime($m . ' +1 month')); endwhile; ?></div></div>
<?php endforeach; ?>
<div class="card"><p class="help">الشهر المقفل ما بيقبلش قيود يدوية ولا مصروفات بتاريخه. لو وصلت فاتورة من كاشير كان أوفلاين بتاريخ شهر مقفل، بتتسجل بتاريخ النهارده وبيتكتب عليها تاريخها الأصلي. إقفال السنة بيعمل قيد واحد بيصفّر الإيرادات والمصروفات في «الأرباح المحتجزة»، وبيتلغي لو فتحت السنة تاني.<?= $approver ? '' : ' (الإقفال محتاج صلاحية «اعتماد القيود وإقفال الفترات»)' ?></p></div>

<?php elseif ($tab === 'cfg'): ?>
<form method="post" class="card" style="max-width:640px"><?= csrf_field() ?><input type="hidden" name="act" value="cfg"><h3>الإعدادات المحاسبية</h3>
  <div class="row"><div><label>بداية السنة المالية</label><select name="fy_start"><?php for ($i = 1; $i <= 12; $i++) echo '<option value="' . $i . '"' . ((int)$cfg['fy_start'] === $i ? ' selected' : '') . '>' . $months[$i] . '</option>'; ?></select></div>
  <div><label>العملة الأساسية</label><input name="currency" value="<?= e($cfg['currency']) ?>" dir="ltr" maxlength="3"></div></div>
  <label class="chk"><input type="checkbox" name="vat_on" value="1"<?= $cfg['vat_on'] ? ' checked' : '' ?>> الشركة مسجلة ضريبة قيمة مضافة (بتتفصل من المبيعات في حساب 2310)</label>
  <div class="row"><div><label>نسبة الضريبة %</label><input name="vat_rate" value="<?= e((string)$cfg['vat_rate']) ?>" inputmode="decimal"></div>
  <div><label class="chk" style="margin-top:28px"><input type="checkbox" name="prices_incl_vat" value="1"<?= $cfg['prices_incl_vat'] ? ' checked' : '' ?>> الأسعار شاملة الضريبة</label></div></div>
  <label>القيود اليدوية لحد المبلغ ده بتتسجل على طول، واللي أكبر منه بيستنى اعتماد (0 = كله بيستنى اعتماد إلا لو اللي كاتبه عنده صلاحية الاعتماد)</label><input name="approve_over" value="<?= money((int)$cfg['approve_over'], false) ?>" inputmode="decimal">
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button></div>
  <p class="help">القيم دي افتراضية لحد ما توصلنا بياناتكم، وتقدر تغيرها في أي وقت. الحسابات بعملة تانية بتتعرّف من دليل الحسابات، وتسجيل الحركات بسعر الصرف جاي في المرحلة التانية مع البنوك والاستيراد.</p>
</form>
<?php endif; ?>
<?php layout_foot();
