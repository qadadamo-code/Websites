<?php
// Design the sticker the Rongta scale prints: background (logo, Arabic text, lines, boxes) + where and how big the scale's own fields print.
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_once __DIR__ . '/../inc/scalelabel.php';
require_perm('settings.manage');

$d = (array)setting('scale_label', []);

if ($_SERVER['REQUEST_METHOD'] === 'POST' && post('act') === 'save') {
    $in = json_decode((string)post('design'), true);
    $bmp = base64_decode((string)post('bmp'), true);
    if (!is_array($in) || $bmp === false) { flash('في مشكلة بالحفظ، حدّث الصفحة وجرب تاني', 'err'); redirect('labeldesign.php'); }
    $kinds = kj_label_kinds();
    $hmm = isset($kinds[(int)($in['h_mm'] ?? 40)]) ? (int)$in['h_mm'] : 40;
    $fields = [];
    foreach (kj_label_fields() as $i => $_) {
        $f = (array)($in['fields'][$i] ?? []);
        $fields[$i] = ['on' => !empty($f['on']) ? 1 : 0, 'x' => (int)($f['x'] ?? 0), 'y' => (int)($f['y'] ?? 0), 'size' => (int)($f['size'] ?? 8)];
    }
    $items = array_slice(array_values(array_filter((array)($in['items'] ?? []), 'is_array')), 0, 60);
    $logo = (string)($in['logo'] ?? '');
    if ($logo !== '' && (strlen($logo) > 400000 || !preg_match('#^data:image/(png|jpeg|svg\+xml);base64,#', $logo))) $logo = '';
    $d = ['on' => !empty($in['on']) ? 1 : 0, 'h_mm' => $hmm, 'kind' => max(0, min(9, (int)($in['kind'] ?? $kinds[$hmm]))), 'paper' => max(0, min(9, (int)($in['paper'] ?? 0))),
        'ink' => max(40, min(240, (int)($in['ink'] ?? 150))), 'items' => $items, 'fields' => $fields, 'logo' => $logo, 'v' => date('YmdHis')];
    $scr = kj_label_build($hmm, $fields, $bmp);
    if (!is_dir(KJ_STORAGE)) @mkdir(KJ_STORAGE, 0775, true);
    file_put_contents(kj_label_file(), $scr);
    $d['hash'] = md5($scr . $d['kind'] . '|' . $d['paper'] . '|' . $d['on']);
    set_setting('scale_label', $d);
    audit('scale_label.save', 'settings', null, ['h_mm' => $hmm, 'on' => $d['on']]);
    flash($d['on'] ? 'اتحفظ التصميم. البرنامج على جهاز الكاشير بينزله على الميزان لحاله خلال ثواني.' : 'اتحفظ التصميم بدون ما ينزل على الميزان (التنزيل مطفي).');
    redirect('labeldesign.php');
}
if (($_GET['dl'] ?? '') === 'scr' && is_file(kj_label_file())) {
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="kajo-label.scr"');
    readfile(kj_label_file()); exit;
}

$tpl = kj_label_template_fields();
$boot = [
    'design' => $d ?: null,
    'tplFields' => $tpl,
    'fields' => array_map(fn($k, $v) => ['i' => $k, 'name' => $v[0], 'sample' => $v[1]], array_keys(kj_label_fields()), kj_label_fields()),
    'kinds' => kj_label_kinds(),
    'store' => ['name' => (string)setting('store_name_ar', 'كاچو و بن'), 'phone' => (string)setting('phone', ''), 'cur' => 'ج.م'],
    'logo' => kj_base_path() . 'assets/brand/logo.svg',
    'scale' => (array)setting('scale_link', []),
];
layout_head('تصميم ملصق الميزان', 'labeldesign.php');
?>
<style>
.ld{display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:18px;align-items:start}
@media(max-width:1100px){.ld{grid-template-columns:1fr}}
.ld-stage{background:repeating-conic-gradient(#0000000a 0 25%,#0000 0 50%) 0 0/16px 16px;border-radius:14px;padding:22px;overflow:auto;text-align:center}
.ld-stage canvas{background:#fff;box-shadow:0 10px 30px -12px #0006;border-radius:4px;cursor:default;touch-action:none;max-width:100%}
.ld-tools{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}
.ld-side .card{margin-bottom:14px}
.ld-fields{max-height:340px;overflow:auto;display:flex;flex-direction:column;gap:4px}
.ld-f{display:flex;align-items:center;gap:8px;padding:6px 8px;border-radius:9px;cursor:pointer}
.ld-f:hover,.ld-f.on{background:#c8892e22}
.ld-f input{width:18px;height:18px;flex:none}
.ld-f span{flex:1}
.ld-props label{display:block;font-size:12.5px;margin:8px 0 4px;color:var(--muted,#777)}
.ld-props input,.ld-props select,.ld-props textarea{width:100%}
.ld-props .r2{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ld-note{font-size:12.5px;line-height:1.7}
</style>
<div class="ld">
  <div>
    <div class="card">
      <div class="ld-tools">
        <button class="btn sm" data-add="text">+ نص</button>
        <button class="btn sm" data-add="logo">+ اللوجو</button>
        <button class="btn sm" data-add="line">+ خط</button>
        <button class="btn sm" data-add="box">+ مربع</button>
        <button class="btn sm" id="ldDup">نسخ العنصر</button>
        <button class="btn sm" id="ldDel">حذف العنصر</button>
        <button class="btn sm" id="ldReset">رجّع التصميم الأساسي</button>
      </div>
      <div class="ld-stage"><canvas id="ldc"></canvas></div>
      <p class="muted small">اسحب أي عنصر بالماوس، والأسهم بتحركه نقطة نقطة (مع Shift عشر نقاط). المستطيلات الملونة هي البيانات اللي الميزان بيطبعها بنفسه مع كل وزنة، والباقي (أسود) بينطبع ثابت على كل ملصق.</p>
    </div>
  </div>
  <div class="ld-side">
    <div class="card ld-props" id="ldProps"></div>
    <div class="card">
      <h2>بيانات الميزان</h2>
      <p class="muted small">علّم اللي بدك يظهر. اضغط على الاسم عشان تحدده وتغير حجمه.</p>
      <div class="ld-fields" id="ldFields"></div>
    </div>
    <form method="post" class="card ld-props" id="ldForm"><?= csrf_field() ?><input type="hidden" name="act" value="save"><input type="hidden" name="design"><input type="hidden" name="bmp">
      <h2>الملصق</h2>
      <div class="r2">
        <div><label>المقاس (عرض 56 مم)</label><select id="ldH"><option value="30">56 × 30 مم</option><option value="40">56 × 40 مم</option><option value="50">56 × 50 مم</option><option value="60">56 × 60 مم</option></select></div>
        <div><label>درجة الأسود</label><input type="range" id="ldInk" min="60" max="230"></div>
      </div>
      <label class="chk"><input type="checkbox" id="ldOn"> نزّل التصميم على الميزان لما أحفظ</label>
      <details><summary class="small muted">إعدادات متقدمة</summary>
        <div class="r2"><div><label>رقم نوع الملصق</label><input id="ldKind" inputmode="numeric" dir="ltr"></div><div><label>نوع الورق</label><input id="ldPaper" inputmode="numeric" dir="ltr"></div></div>
        <p class="muted small">نوع الملصق بيتحدد لحاله من المقاس (30=0، 50=1، 40=2، 60=3). غيّره بس لو الميزان طبع بتصميمه القديم.</p>
      </details>
      <div class="bar-actions" style="margin-top:12px"><button class="btn primary" type="submit">حفظ</button><?php if (is_file(kj_label_file())): ?><a class="btn" href="?dl=scr">تنزيل ملف الملصق</a><?php endif; ?></div>
      <p class="ld-note muted">مكان وحجم البيانات بالمعاينة تقريبي، لأن الميزان بيطبعها بخطوطه هو. أول مرة اطبع ملصق تجربة وعدّل لو لازم.</p>
    </form>
  </div>
</div>
<script>window.LD = <?= json_encode($boot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG) ?>;</script>
<script src="labeldesign.js?v=<?= KJ_VERSION ?>"></script>
<?php layout_foot();
