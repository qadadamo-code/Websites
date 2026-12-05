<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('audit.view');
[$from, $to, $f, $t] = date_range();
$labels = ['login' => 'دخول', 'login.fail' => 'محاولة دخول فاشلة', 'logout' => 'خروج', 'password.change' => 'تغيير كلمة السر', 'order.void' => 'إلغاء طلب', 'order.refund' => 'مرتجع', 'discount.approve' => 'موافقة خصم',
    'shift.open' => 'فتح وردية', 'shift.close' => 'تقفيل وردية', 'cash.in' => 'إيداع نقدية', 'cash.out' => 'سحب نقدية', 'product.create' => 'صنف جديد', 'product.update' => 'تعديل صنف', 'category.save' => 'حفظ فئة',
    'stock.receive' => 'استلام بضاعة', 'stock.count' => 'جرد', 'stock.waste' => 'هالك', 'roast' => 'تحميص', 'pack' => 'تعبئة', 'online.accept' => 'قبول طلب موقع', 'online.ready' => 'طلب جاهز', 'online.out' => 'خرج للتوصيل',
    'online.complete' => 'تسليم طلب موقع', 'online.cancel' => 'إلغاء طلب موقع', 'online.new' => 'طلب جديد من الموقع', 'user.save' => 'حفظ مستخدم', 'settings.save' => 'تعديل الإعدادات', 'customer.update' => 'تعديل عميل'];
$who = (int)($_GET['u'] ?? 0);
$rows = qall('SELECT a.*, u.name FROM audit a LEFT JOIN users u ON u.id=a.user_id WHERE a.at BETWEEN ? AND ?' . ($who ? ' AND a.user_id=' . $who : '') . ' ORDER BY a.id DESC LIMIT 1000', [$f, $t]);
layout_head('سجل الحركات', 'audit.php');
echo range_form($from, $to, '<label>المستخدم<select name="u">' . sel([0 => 'الكل'] + array_column(qall('SELECT id, name FROM users'), 'name', 'id'), $who) . '</select></label>');
echo '<div class="card tbl-wrap"><table class="t"><tr><th>الوقت</th><th>المستخدم</th><th>الحركة</th><th>التفاصيل</th><th>IP</th></tr>';
foreach ($rows as $r) {
    $d = $r['data'] ? json_decode($r['data'], true) : null;
    $txt = '';
    if (is_array($d)) foreach ($d as $k => $v) $txt .= e($k) . ': ' . e(is_scalar($v) ? (in_array($k, ['amount', 'total', 'cost', 'price_from', 'price_to', 'expected', 'counted', 'opening'], true) ? money((int)$v) : (string)$v) : json_encode($v, JSON_UNESCAPED_UNICODE)) . ' · ';
    $link = $r['entity'] === 'order' && $r['entity_id'] ? ' <a href="orders.php?id=' . (int)$r['entity_id'] . '">فتح</a>' : '';
    echo '<tr><td class="small muted">' . e($r['at']) . '</td><td>' . e($r['name'] ?: '—') . '</td><td>' . e($labels[$r['action']] ?? $r['action']) . $link . '</td><td class="small">' . rtrim($txt, ' · ') . '</td><td class="small muted">' . e($r['ip']) . '</td></tr>';
}
echo '</table></div>';
layout_foot();
