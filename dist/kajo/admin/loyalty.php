<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('customers.manage');
$tab = $_GET['tab'] ?? 'overview';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && post('act') === 'cfg') {
    $tiers = [];
    foreach ((array)($_POST['t_name'] ?? []) as $i => $n) {
        if (trim((string)$n) === '') continue;
        $tiers[] = ['name' => trim((string)$n), 'name_en' => trim((string)($_POST['t_en'][$i] ?? '')), 'min' => max(0, (float)($_POST['t_min'][$i] ?? 0)), 'mult' => max(0.1, min(5, (float)($_POST['t_mult'][$i] ?? 1)))];
    }
    usort($tiers, fn($a, $b) => $a['min'] <=> $b['min']);
    if ($tiers) $tiers[0]['min'] = 0;
    set_setting('loyalty', [
        'enabled' => (bool)post('enabled'), 'earn_per_egp' => max(0, (float)post('earn_per_egp')), 'point_value' => max(1, (int)round((float)post('point_value') * 100)),
        'min_redeem' => max(0, (int)post('min_redeem')), 'max_redeem_pct' => max(0, min(100, (float)post('max_redeem_pct'))), 'expiry_days' => max(0, (int)post('expiry_days')),
        'signup_bonus' => max(0, (int)post('signup_bonus')), 'birthday_bonus' => max(0, (int)post('birthday_bonus')), 'referral_bonus' => max(0, (int)post('referral_bonus')),
        'channels' => ['pos' => (bool)post('ch_pos'), 'online' => (bool)post('ch_online')],
        'tiers' => $tiers ?: [['name' => 'عضو', 'name_en' => 'Member', 'min' => 0, 'mult' => 1]],
    ]);
    audit('loyalty.settings', 'settings');
    flash('اتحفظ نظام النقاط');
    redirect('loyalty.php?tab=cfg');
}

layout_head('الولاء والنقاط', 'loyalty.php');
$cfg = loyalty_cfg();
$tabs = ['overview' => 'نظرة عامة', 'ledger' => 'حركة النقاط', 'cfg' => 'الإعدادات والمستويات'];
echo '<div class="tabs-h">';
foreach ($tabs as $k => $l) echo '<a href="?tab=' . $k . '" class="' . ($tab === $k ? 'on' : '') . '">' . $l . '</a>';
echo '</div>';

if ($tab === 'overview') {
    $out = (int)qv('SELECT COALESCE(SUM(points),0) FROM customers');
    $members = (int)qv('SELECT COUNT(*) FROM customers WHERE pin_hash IS NOT NULL');
    $m0 = date('Y-m-01');
    $earned = (int)qv("SELECT COALESCE(SUM(points),0) FROM loyalty WHERE points>0 AND at>=?", [$m0]);
    $redeemed = -(int)qv("SELECT COALESCE(SUM(points),0) FROM loyalty WHERE type='redeem' AND at>=?", [$m0]);
    echo '<div class="kpis"><div class="kpi"><small>النقاط القائمة عند الزبائن</small><b>' . number_format($out) . '</b><span>تساوي ' . money($out * (int)$cfg['point_value']) . '</span></div>';
    echo '<div class="kpi olive"><small>نقاط اتكسبت الشهر ده</small><b>' . number_format($earned) . '</b></div><div class="kpi"><small>نقاط اتصرفت الشهر ده</small><b>' . number_format($redeemed) . '</b><span>' . money($redeemed * (int)$cfg['point_value']) . ' خصم</span></div>';
    echo '<div class="kpi brown"><small>أعضاء الموقع</small><b>' . $members . '</b></div></div>';
    echo '<div class="grid2"><div class="card"><h3>المستويات</h3><table class="t"><tr><th>المستوى</th><th class="n">من مشتريات</th><th class="n">مضاعف النقاط</th><th class="n">الزبائن</th></tr>';
    $tiers = $cfg['tiers'];
    foreach ($tiers as $i => $t) {
        $min = (int)round((float)$t['min'] * 100); $max = isset($tiers[$i + 1]) ? (int)round((float)$tiers[$i + 1]['min'] * 100) : PHP_INT_MAX;
        $n = (int)qv('SELECT COUNT(*) FROM customers WHERE total_spent>=? AND total_spent<?', [$min, $max]);
        echo '<tr><td><b>' . e($t['name']) . '</b> <span class="muted small">' . e($t['name_en']) . '</span></td><td class="n">' . money($min) . '</td><td class="n">×' . e((string)$t['mult']) . '</td><td class="n">' . $n . '</td></tr>';
    }
    echo '</table></div><div class="card"><h3>أعلى الأرصدة</h3><table class="t"><tr><th>الزبون</th><th class="n">النقاط</th><th class="n">المشتريات</th></tr>';
    foreach (qall('SELECT id, name, phone, points, total_spent FROM customers WHERE points>0 ORDER BY points DESC LIMIT 10') as $c) echo '<tr><td><a href="customers.php?id=' . $c['id'] . '&tab=points">' . e($c['name'] ?: $c['phone']) . '</a></td><td class="n"><b>' . number_format((int)$c['points']) . '</b></td><td class="n muted">' . money($c['total_spent']) . '</td></tr>';
    echo '</table></div></div>';
    echo '<div class="card"><h3>القواعد الحالية</h3><ul class="small" style="margin:0;padding-inline-start:18px;line-height:2">';
    echo '<li>' . ($cfg['enabled'] ? 'النظام شغّال' : '<b class="neg">النظام متوقف</b>') . ' على ' . implode(' و', array_filter([!empty($cfg['channels']['pos']) ? 'الكاشير' : '', !empty($cfg['channels']['online']) ? 'الموقع' : ''])) . '.</li>';
    echo '<li>كل 1 ج.م = ' . e((string)$cfg['earn_per_egp']) . ' نقطة (يعني ' . ((float)$cfg['earn_per_egp'] > 0 ? 'نقطة كل ' . e((string)round(1 / (float)$cfg['earn_per_egp'], 2)) . ' ج.م' : 'مفيش كسب') . ')، مضروبة في مضاعف المستوى.</li>';
    echo '<li>النقطة = ' . money($cfg['point_value']) . '. أقل استبدال ' . (int)$cfg['min_redeem'] . ' نقطة، وبحد أقصى ' . e((string)$cfg['max_redeem_pct']) . '% من الفاتورة.</li>';
    echo '<li>هدايا: تسجيل ' . (int)$cfg['signup_bonus'] . '، عيد ميلاد ' . (int)$cfg['birthday_bonus'] . '، دعوة صديق ' . (int)$cfg['referral_bonus'] . ' لكل واحد (بعد أول طلب للصديق).</li>';
    echo '<li>' . ((int)$cfg['expiry_days'] ? 'النقاط بتنتهي لو الزبون مااشتراش ' . (int)$cfg['expiry_days'] . ' يوم.' : 'النقاط مابتنتهيش.') . '</li></ul></div>';
}

if ($tab === 'ledger') {
    [$from, $to, $f, $t] = date_range();
    $type = array_key_exists($_GET['type'] ?? '', KJ_LOYALTY_TYPES) ? $_GET['type'] : '';
    echo range_form($from, $to, '<input type="hidden" name="tab" value="ledger"><label>النوع <select name="type" style="height:42px;width:auto">' . sel(['' => 'الكل'] + KJ_LOYALTY_TYPES, $type) . '</select></label>');
    $rows = qall('SELECT l.*, c.name cname, c.phone, u.name uname, o.code ocode FROM loyalty l JOIN customers c ON c.id=l.customer_id LEFT JOIN users u ON u.id=l.user_id LEFT JOIN orders o ON o.id=l.order_id WHERE l.at BETWEEN ? AND ?' . ($type ? ' AND l.type=' . db()->quote($type) : '') . ' ORDER BY l.id DESC LIMIT 500', [$f, $t]);
    echo '<div class="card tbl-wrap"><table class="t"><tr><th>الوقت</th><th>الزبون</th><th>النوع</th><th class="n">النقاط</th><th>الفاتورة</th><th>بواسطة</th><th>ملاحظة</th></tr>';
    foreach ($rows as $r) echo '<tr><td class="muted small">' . e(substr($r['at'], 0, 16)) . '</td><td><a href="customers.php?id=' . $r['customer_id'] . '&tab=points">' . e($r['cname'] ?: $r['phone']) . '</a></td><td>' . e(KJ_LOYALTY_TYPES[$r['type']] ?? $r['type']) . '</td><td class="n ' . ((int)$r['points'] < 0 ? 'neg' : 'pos') . '" dir="ltr">' . ((int)$r['points'] > 0 ? '+' : '') . (int)$r['points'] . '</td><td class="muted small" dir="ltr">' . e($r['ocode']) . '</td><td class="muted">' . e($r['uname'] ?: 'النظام') . '</td><td class="muted small">' . e($r['note']) . '</td></tr>';
    if (!$rows) echo '<tr><td colspan="7" class="muted">مفيش حركة.</td></tr>';
    echo '</table></div>';
}

if ($tab === 'cfg') {
    $tiers = $cfg['tiers'];
    ?>
    <form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="cfg"><h3>نظام النقاط</h3>
      <div class="row"><label class="chk"><input type="checkbox" name="enabled" value="1"<?= $cfg['enabled'] ? ' checked' : '' ?>> النقاط شغّالة</label><label class="chk"><input type="checkbox" name="ch_pos" value="1"<?= !empty($cfg['channels']['pos']) ? ' checked' : '' ?>> في الكاشير</label><label class="chk"><input type="checkbox" name="ch_online" value="1"<?= !empty($cfg['channels']['online']) ? ' checked' : '' ?>> على الموقع</label></div>
      <div class="grid3">
        <div><label>نقاط لكل 1 ج.م</label><input name="earn_per_egp" inputmode="decimal" value="<?= e($cfg['earn_per_egp']) ?>"><div class="help">0.1 = نقطة كل 10 ج.م</div></div>
        <div><label>قيمة النقطة (ج.م)</label><input name="point_value" inputmode="decimal" value="<?= e((int)$cfg['point_value'] / 100) ?>"><div class="help">0.10 = كل 100 نقطة بـ 10 ج.م</div></div>
        <div><label>أقل عدد نقاط للاستبدال</label><input name="min_redeem" inputmode="numeric" value="<?= (int)$cfg['min_redeem'] ?>"></div>
        <div><label>أقصى خصم بالنقاط من الفاتورة (%)</label><input name="max_redeem_pct" inputmode="decimal" value="<?= e($cfg['max_redeem_pct']) ?>"></div>
        <div><label>النقاط تنتهي بعد (يوم بدون شراء)</label><input name="expiry_days" inputmode="numeric" value="<?= (int)$cfg['expiry_days'] ?>"><div class="help">0 = مابتنتهيش</div></div>
        <div></div>
        <div><label>هدية التسجيل على الموقع (نقطة)</label><input name="signup_bonus" inputmode="numeric" value="<?= (int)$cfg['signup_bonus'] ?>"></div>
        <div><label>هدية عيد الميلاد (نقطة)</label><input name="birthday_bonus" inputmode="numeric" value="<?= (int)$cfg['birthday_bonus'] ?>"></div>
        <div><label>هدية دعوة صديق (لكل طرف)</label><input name="referral_bonus" inputmode="numeric" value="<?= (int)$cfg['referral_bonus'] ?>"></div>
      </div>
      <h3 style="margin-top:22px">المستويات</h3>
      <p class="help">المستوى بيتحدد من إجمالي مشتريات الزبون، وكل مستوى بيضاعف النقاط اللي بيكسبها. أول مستوى بيبدأ من صفر دايمًا.</p>
      <table class="t"><tr><th>اسم المستوى</th><th>بالإنجليزي</th><th>من مشتريات (ج.م)</th><th>مضاعف النقاط</th></tr>
      <?php for ($i = 0; $i < max(5, count($tiers) + 1); $i++): $t = $tiers[$i] ?? []; ?><tr><td><input name="t_name[]" value="<?= e($t['name'] ?? '') ?>"></td><td><input name="t_en[]" dir="ltr" value="<?= e($t['name_en'] ?? '') ?>"></td><td><input name="t_min[]" inputmode="decimal" value="<?= e($t['min'] ?? '') ?>"></td><td><input name="t_mult[]" inputmode="decimal" value="<?= e($t['mult'] ?? '') ?>"></td></tr><?php endfor; ?>
      </table>
      <div class="bar-actions" style="margin-top:16px"><button class="btn primary">حفظ</button></div>
    </form>
    <?php
}
layout_foot();
