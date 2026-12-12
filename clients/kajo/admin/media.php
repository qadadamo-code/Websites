<?php
declare(strict_types=1);
require_once __DIR__ . '/_init.php';
require_perm('products.edit');

$places = ['hero' => 'الواجهة (أول الموقع)', 'reel' => 'شريط الفيديوهات القصيرة', 'product' => 'صفحة صنف'];

function media_upload(string $field, array $types, int $max): ?string
{
    if (empty($_FILES[$field]['tmp_name']) || $_FILES[$field]['error'] !== UPLOAD_ERR_OK) return null;
    if ($_FILES[$field]['size'] > $max) throw new RuntimeException('الملف أكبر من ' . round($max / 1048576) . ' ميجا');
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($_FILES[$field]['tmp_name']);
    if (!isset($types[$mime])) throw new RuntimeException('نوع الملف مش مدعوم');
    $dir = KJ_ROOT . '/uploads/media';
    if (!is_dir($dir)) mkdir($dir, 0775, true);
    $name = date('ymd') . '-' . bin2hex(random_bytes(5)) . '.' . $types[$mime];
    if (!move_uploaded_file($_FILES[$field]['tmp_name'], "$dir/$name")) throw new RuntimeException('مقدرناش نحفظ الملف');
    return 'uploads/media/' . $name;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $act = post('act');
    try {
        if ($act === 'save') {
            $id = (int)post('id');
            $src = media_upload('file', ['video/mp4' => 'mp4', 'video/webm' => 'webm', 'video/quicktime' => 'mov'], 60 * 1048576);
            $poster = media_upload('poster', ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'], 4 * 1048576);
            $url = trim((string)post('url'));
            if (!$src && $url !== '') {
                if (!preg_match('~^https://[^\s"<>]{6,400}$~', $url)) throw new RuntimeException('رابط الفيديو لازم يبدأ بـ https://');
                $src = $url;
            }
            $row = ['title_ar' => trim((string)post('title_ar')), 'title_en' => trim((string)post('title_en')), 'place' => array_key_exists(post('place'), $places) ? post('place') : 'reel',
                'product_id' => (int)post('product_id') ?: null, 'sort' => (int)post('sort'), 'active' => post('active') ? 1 : 0];
            if ($src) $row['src'] = $src;
            if ($poster) $row['poster'] = $poster;
            if ($id) update('videos', $id, $row);
            else {
                if (!$src) throw new RuntimeException('ارفع فيديو أو حط رابط');
                $id = insert('videos', $row + ['created_at' => now()]);
            }
            if ($row['product_id'] && post('to_product')) update('products', $row['product_id'], ['video' => q1('SELECT src FROM videos WHERE id=?', [$id])['src'], 'updated_at' => now()]);
            audit('video.save', 'video', $id, $row);
            flash('اتحفظ الفيديو');
            redirect('media.php');
        }
        if ($act === 'toggle') { $v = q1('SELECT * FROM videos WHERE id=?', [(int)post('id')]); if ($v) update('videos', (int)$v['id'], ['active' => (int)!$v['active']]); redirect('media.php'); }
        if ($act === 'delete') {
            $v = q1('SELECT * FROM videos WHERE id=?', [(int)post('id')]);
            if ($v) {
                q('DELETE FROM videos WHERE id=?', [$v['id']]);
                foreach (['src', 'poster'] as $k) if (str_starts_with((string)$v[$k], 'uploads/media/') && !qv('SELECT 1 FROM products WHERE video=?', [$v[$k]])) @unlink(KJ_ROOT . '/' . $v[$k]);
                audit('video.delete', 'video', (int)$v['id']);
                flash('اتمسح الفيديو');
            }
            redirect('media.php');
        }
        if ($act === 'cfg') {
            set_setting('site_video', ['hero' => (bool)post('hero'), 'reels' => (bool)post('reels'), 'autoplay' => (bool)post('autoplay')]);
            flash('اتحفظت الإعدادات');
            redirect('media.php');
        }
    } catch (Throwable $e) {
        flash($e->getMessage(), 'err');
        redirect('media.php' . (post('id') ? '?edit=' . (int)post('id') : ''));
    }
}

layout_head('فيديو الموقع', 'media.php');
$cfg = (array)setting('site_video', []) + ['hero' => true, 'reels' => true, 'autoplay' => true];
$list = qall('SELECT v.*, p.name_ar pname FROM videos v LEFT JOIN products p ON p.id=v.product_id ORDER BY v.place, v.sort, v.id');
$ed = isset($_GET['edit']) ? (q1('SELECT * FROM videos WHERE id=?', [(int)$_GET['edit']]) ?: []) : [];
$prods = ['' => '—'];
foreach (qall("SELECT id, name_ar FROM products WHERE active=1 AND kind<>'raw' ORDER BY sort, id") as $p) $prods[$p['id']] = $p['name_ar'];
$base = kj_base_path();
?>
<form method="post" class="card"><?= csrf_field() ?><input type="hidden" name="act" value="cfg">
  <div class="row"><label class="chk"><input type="checkbox" name="hero" value="1"<?= $cfg['hero'] ? ' checked' : '' ?>> فيديو في واجهة الموقع</label><label class="chk"><input type="checkbox" name="reels" value="1"<?= $cfg['reels'] ? ' checked' : '' ?>> شريط الفيديوهات القصيرة</label><label class="chk"><input type="checkbox" name="autoplay" value="1"<?= $cfg['autoplay'] ? ' checked' : '' ?>> تشغيل تلقائي بدون صوت</label><button class="btn sm">حفظ</button></div>
</form>
<div class="media-grid">
<?php foreach ($list as $v): $src = str_starts_with($v['src'], 'http') ? $v['src'] : $base . $v['src']; ?>
  <div class="card media-card<?= $v['active'] ? '' : ' off' ?>">
    <video src="<?= e($src) ?>"<?= $v['poster'] ? ' poster="' . e($base . $v['poster']) . '"' : '' ?> muted loop playsinline preload="metadata" onmouseenter="this.play()" onmouseleave="this.pause()"></video>
    <b><?= e($v['title_ar'] ?: 'بدون عنوان') ?></b>
    <div class="muted small"><?= e($places[$v['place']] ?? $v['place']) ?><?= $v['pname'] ? ' · ' . e($v['pname']) : '' ?> · <?= (int)$v['views'] ?> مشاهدة</div>
    <div class="actions" style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap"><a class="btn sm" href="?edit=<?= $v['id'] ?>#f">تعديل</a>
      <form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="toggle"><input type="hidden" name="id" value="<?= $v['id'] ?>"><button class="btn sm"><?= $v['active'] ? 'إخفاء' : 'إظهار' ?></button></form>
      <form method="post" data-confirm="مسح الفيديو؟"><?= csrf_field() ?><input type="hidden" name="act" value="delete"><input type="hidden" name="id" value="<?= $v['id'] ?>"><button class="btn sm danger">مسح</button></form></div>
  </div>
<?php endforeach; if (!$list): ?><div class="card empty"><b>لسه مفيش فيديوهات</b><p class="muted">ارفع فيديو قصير (تحميص، طحن، تعبئة) يظهر في أول الموقع أو في الشريط.</p></div><?php endif; ?>
</div>
<form method="post" enctype="multipart/form-data" class="card" id="f"><?= csrf_field() ?><input type="hidden" name="act" value="save"><input type="hidden" name="id" value="<?= (int)($ed['id'] ?? 0) ?>">
  <h3><?= $ed ? 'تعديل الفيديو' : 'فيديو جديد' ?></h3>
  <div class="grid2">
    <div><label>ملف الفيديو (MP4 أو WebM، لحد 60 ميجا)</label><input type="file" name="file" accept="video/mp4,video/webm,video/quicktime"></div>
    <div><label>أو رابط مباشر لملف الفيديو (https)</label><input name="url" dir="ltr" value="<?= e(str_starts_with($ed['src'] ?? '', 'http') ? $ed['src'] : '') ?>"></div>
    <div><label>صورة الغلاف (اختياري)</label><input type="file" name="poster" accept="image/jpeg,image/png,image/webp"></div>
    <div><label>المكان</label><select name="place"><?= sel($places, $ed['place'] ?? 'reel') ?></select></div>
    <div><label>العنوان</label><input name="title_ar" value="<?= e($ed['title_ar'] ?? '') ?>" placeholder="تحميص النهارده"></div>
    <div><label>العنوان بالإنجليزي</label><input name="title_en" dir="ltr" value="<?= e($ed['title_en'] ?? '') ?>"></div>
    <div><label>مربوط بصنف (الزبون يضيفه للسلة من الفيديو)</label><select name="product_id"><?= sel($prods, (string)($ed['product_id'] ?? '')) ?></select></div>
    <div><label>الترتيب</label><input name="sort" inputmode="numeric" value="<?= (int)($ed['sort'] ?? 0) ?>"></div>
  </div>
  <div class="row" style="margin-top:10px"><label class="chk"><input type="checkbox" name="active" value="1"<?= ($ed['active'] ?? 1) ? ' checked' : '' ?>> ظاهر</label><label class="chk"><input type="checkbox" name="to_product" value="1"> يظهر كمان في صفحة الصنف</label></div>
  <p class="help">نصيحة: فيديو رأسي 9:16 من 6 لـ 15 ثانية، بحجم أقل من 8 ميجا، عشان يفتح بسرعة على الموبايل.</p>
  <div class="bar-actions" style="margin-top:14px"><button class="btn primary">حفظ</button><?php if ($ed): ?><a class="btn" href="media.php">فيديو جديد</a><?php endif; ?></div>
</form>
<?php layout_foot();
