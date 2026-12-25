<?php
/* عائلة قدادة — family tree API (JSON storage, no database).
   Roles: admin (whole tree) and branch editors (one member and all their descendants). */
declare(strict_types=1);

const STORE_DIR   = __DIR__ . '/storage';
const TREE_FILE   = STORE_DIR . '/tree.json';
const AUTH_FILE   = STORE_DIR . '/auth.json';
const USERS_FILE  = STORE_DIR . '/users.json';
const PEND_FILE   = STORE_DIR . '/pending.json';
const RATE_FILE   = STORE_DIR . '/rate.json';
const SEED_FILE   = __DIR__ . '/data/seed.json';
const UPLOAD_DIR  = __DIR__ . '/uploads/members';
const DATA_VERSION = 120;

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

session_name('qadada_sid');
session_set_cookie_params([
    'lifetime' => 60 * 60 * 24 * 30,
    'path'     => '/',
    'secure'   => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
    'httponly' => true,
    'samesite' => 'Lax',
]);
ini_set('session.gc_maxlifetime', (string)(60 * 60 * 24 * 30));
session_start();
if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16));

function out(array $data, int $code = 200): void {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function fail(string $msg, int $code = 400): void { out(['ok' => false, 'error' => $msg], $code); }

function read_json(string $file, array $default): array {
    if (!file_exists($file)) return $default;
    $fh = fopen($file, 'r');
    if (!$fh) return $default;
    flock($fh, LOCK_SH);
    $raw = stream_get_contents($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
    $d = json_decode((string)$raw, true);
    return is_array($d) ? $d : $default;
}
function write_json(string $file, array $data): void {
    $tmp = $file . '.tmp' . bin2hex(random_bytes(3));
    file_put_contents($tmp, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
    rename($tmp, $file);
}
/** Read-modify-write a JSON file under an exclusive lock. */
function mutate(string $file, array $default, callable $fn) {
    $lock = fopen($file . '.lock', 'c');
    flock($lock, LOCK_EX);
    $data = read_json($file, $default);
    $result = $fn($data);
    write_json($file, $data);
    flock($lock, LOCK_UN);
    fclose($lock);
    return $result;
}
function find_index(array $members, string $id): int {
    foreach ($members as $i => $m) if (($m['id'] ?? '') === $id) return $i;
    return -1;
}

/* ---------- one-time data updates for the live tree (never removes family edits) ---------- */
function migrate(array &$t): void {
    $v = (int)($t['v'] ?? 1);
    if ($v >= DATA_VERSION) return;
    $M = $t['members'] ?? [];
    $patch = function (string $id, array $fields, array $unset = []) use (&$M) {
        $i = find_index($M, $id);
        if ($i < 0) return;
        foreach ($fields as $k => $val) $M[$i][$k] = $val;
        foreach ($unset as $k) unset($M[$i][$k]);
    };
    $add = function (array $m, ?string $after = null) use (&$M) {
        if (find_index($M, $m['id']) >= 0) return;
        if (find_index($M, $m['parent']) < 0) return;
        $m += ['gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة'];
        $pos = $after !== null ? find_index($M, $after) : -1;
        if ($pos >= 0) array_splice($M, $pos + 1, 0, [$m]); else $M[] = $m;
    };
    if ($v < 2) {
        // the keffiyeh portrait is the mukhtar Mohammed Mustafa, father of Ghattas
        $patch('m12', ['title' => 'مختار العائلة', 'status' => 'confirmed', 'deceased' => true, 'featured' => true,
            'photo' => 'assets/img/mohammed-mustafa.webp',
            'note' => 'المختار الحاج محمد مصطفى محمد قدادة، رحمه الله. أبناؤه: غطاس وسعيد وعبد.']);
        $i = find_index($M, 'm14');
        if ($i >= 0 && (($M[$i]['photo'] ?? '') === 'assets/img/ghattas.webp')) unset($M[$i]['photo']);
        $patch('m14', ['title' => 'مختار العائلة', 'status' => 'confirmed', 'deceased' => true, 'featured' => true,
            'note' => 'المختار غطاس محمد قدادة، رحمه الله، خلف والده في المخترة، ووالد المختار الكبير مصطفى. ويرد اسمه «غطاس محمد قدادة» في وثيقة مؤرخة عام 1953.']);
        $patch('m30', ['status' => 'confirmed', 'featured' => true,
            'note' => 'المختار الكبير مصطفى غطاس قدادة، رحمه الله، خلف والده غطاس وجده محمد في المخترة.']);
        $patch('m13', ['status' => 'confirmed', 'deceased' => true, 'photo' => 'assets/img/abd.webp', 'title' => 'أبو عدنان',
            'note' => 'عبد محمد مصطفى قدادة (أبو عدنان)، رحمه الله.']);
        $patch('m15', ['status' => 'confirmed']);
        $patch('m10', ['status' => 'confirmed']);
        $patch('m18', ['status' => 'confirmed']);
        $patch('m22', ['status' => 'confirmed']);
        // order of Mohammed Mustafa's sons: Ghattas, Saeed, Abd
        $i = find_index($M, 'm13');
        if ($i >= 0) { $abd = $M[$i]; array_splice($M, $i, 1); $j = find_index($M, 'm15'); array_splice($M, $j + 1, 0, [$abd]); }
        // Ghattas' sons after Mustafa
        foreach ([['g1', 'أحمد'], ['g2', 'محمود'], ['g3', 'سليم'], ['g4', 'حسن'], ['g5', 'خليل']] as [$id, $n])
            $add(['id' => $id, 'parent' => 'm14', 'name' => $n]);
        // Mukhtar Mustafa's sons: Samir goes after Nabil
        $add(['id' => 'm37', 'parent' => 'm30', 'name' => 'سمير', 'title' => 'المرحوم', 'deceased' => true], 'm32');
        // Abd's sons
        foreach ([['a1', 'عدنان'], ['a2', 'عادل'], ['a3', 'زياد'], ['a4', 'عماد'], ['a5', 'أسامة']] as [$id, $n])
            $add(['id' => $id, 'parent' => 'm13', 'name' => $n]);
        // Helmi Hussein's sons and grandsons
        $add(['id' => 'h1', 'parent' => 'm22', 'name' => 'محمد', 'photo' => 'assets/img/m-helmi.webp', 'note' => 'محمد حلمي حسين مصطفى قدادة.']);
        $add(['id' => 'h2', 'parent' => 'm22', 'name' => 'إبراهيم', 'photo' => 'assets/img/ibrahim-helmi.webp', 'note' => 'إبراهيم حلمي حسين مصطفى قدادة.']);
        $add(['id' => 'h3', 'parent' => 'm22', 'name' => 'حسين', 'note' => 'حسين حلمي حسين مصطفى قدادة، ولا أولاد له.']);
        foreach ([['h11', 'أحمد'], ['h12', 'سامي'], ['h13', 'سميح'], ['h14', 'عماد'], ['h15', 'سامر']] as [$id, $n])
            $add(['id' => $id, 'parent' => 'h1', 'name' => $n]);
        foreach ([['h21', 'محمد'], ['h22', 'سعيد']] as [$id, $n])
            $add(['id' => $id, 'parent' => 'h2', 'name' => $n]);
        // Mustafa Mahmoud Ahmad Ali — placed under Ahmad bin Ali (position to be confirmed by the family)
        $add(['id' => 'mm1', 'parent' => 'm3', 'name' => 'محمود', 'status' => 'proposed',
            'note' => 'محمود بن أحمد بن علي، والد مصطفى محمود. موضعه في الشجرة مقترح بحسب تسلسل الاسم، وينتظر تأكيد العائلة.']);
        $add(['id' => 'mm2', 'parent' => 'mm1', 'name' => 'مصطفى', 'photo' => 'assets/img/mustafa-mahmoud.webp', 'deceased' => true,
            'note' => 'مصطفى محمود أحمد علي قدادة، رحمه الله. أبناؤه: أحمد ومحمد ومصطفى وفوزي وفؤاد.']);
        foreach ([['mm21', 'أحمد'], ['mm22', 'محمد'], ['mm23', 'مصطفى'], ['mm24', 'فوزي'], ['mm25', 'فؤاد']] as [$id, $n])
            $add(['id' => $id, 'parent' => 'mm2', 'name' => $n]);
    }
    if ($v < 3) {
        // 2026-11-18: real photos of Ghattas and Mustafa Ghattas; the family uses «الحاج» instead of «المختار» in names
        $patch('m14', ['photo' => 'assets/img/ghattas-photo.webp']);
        $i = find_index($M, 'm30');
        if ($i >= 0 && in_array($M[$i]['photo'] ?? '', ['', 'assets/img/mustafa.webp'], true)) $M[$i]['photo'] = 'assets/img/mustafa-ghattas.webp';
        foreach (['m12', 'm14', 'm30', 'm15'] as $id) $patch($id, ['title' => 'الحاج']);
        foreach ($M as &$mm) {
            foreach (['title', 'note', 'name'] as $k)
                if (isset($mm[$k]) && is_string($mm[$k])) $mm[$k] = str_replace(['المختار الكبير', 'المختار'], ['الحاج', 'الحاج'], $mm[$k]);
        }
        unset($mm);
        $patch('m12', ['note' => 'الحاج محمد مصطفى محمد قدادة، رحمه الله، مختار العائلة. أبناؤه: غطاس وسعيد وعبد.']);
        $patch('m14', ['note' => 'الحاج غطاس محمد قدادة، رحمه الله، خلف والده في المخترة، ووالد الحاج مصطفى. ويرد اسمه «غطاس محمد قدادة» في وثيقة مؤرخة عام 1953. أبناؤه: مصطفى وأحمد ومحمود وسليم وحسن وخليل.']);
        $patch('m30', ['note' => 'الحاج مصطفى غطاس قدادة، رحمه الله، مختار العائلة الكبير، خلف والده غطاس وجده محمد في المخترة.']);
    }
    if ($v < 4) {
        // 2026-11-20: full sons and grandsons of Mohammed Mustafa's three branches (family tree images sent by the family)
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $kids = function (string $parent, array $names, string $prefix) use (&$M, $add, $norm) {
            if (find_index($M, $parent) < 0) return;
            foreach ($names as $k => $n) {
                $dup = false;
                foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($n)) { $dup = true; break; }
                if (!$dup) $add(['id' => $prefix . ($k + 1), 'parent' => $parent, 'name' => $n]);
            }
        };
        $childId = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        // Saeed's sons (Mohammed and Ghaleb already exist), then grandsons
        $kids('m15', ['محمد', 'غالب', 'زهير', 'سهيل', 'سعد', 'سعدو', 'نافذ', 'ناصر', 'زكي', 'فرج'], 's');
        $g = [
            'غالب' => ['محمد', 'محمود', 'أحمد', 'فايز', 'كريم', 'سميح'],
            'سهيل' => ['سامح', 'توفيق', 'منذر', 'سامي', 'بشار'],
            'سعد'  => ['فاروق', 'سعيد'],
            'سعدو' => ['سعيد'],
            'نافذ' => ['أحمد', 'هشام'],
            'ناصر' => ['نائل', 'وائل'],
            'زكي'  => ['محمد'],
            'فرج'  => ['محمد', 'سعيد'],
        ];
        $i = 0;
        foreach ($g as $son => $names) { $i++; if ($sid = $childId('m15', $son)) $kids($sid, $names, "s{$i}x"); }
        // Abd's grandsons
        $g = ['عدنان' => ['عبد'], 'عادل' => ['رائد', 'محمد', 'رأفت'], 'زياد' => ['إيهاب', 'محمد'], 'عماد' => ['محمود'], 'أسامة' => ['رامي']];
        $i = 0;
        foreach ($g as $son => $names) { $i++; if ($sid = $childId('m13', $son)) $kids($sid, $names, "a{$i}x"); }
        // Ghattas' grandsons
        $g = ['أحمد' => ['جمال', 'مصطفى', 'طلال', 'حكيم', 'حسام'], 'محمود' => ['خالد', 'طارق', 'هشام'], 'سليم' => ['إبراهيم'],
              'حسن' => ['شادي', 'محمد', 'أحمد'], 'خليل' => ['إبراهيم', 'طلعت', 'بهجت', 'بهاء', 'محمد']];
        $i = 0;
        foreach ($g as $son => $names) { $i++; if ($sid = $childId('m14', $son)) $kids($sid, $names, "g{$i}x"); }
        // Mustafa Ghattas' grandsons
        $kids('m32', ['مصطفى'], 'n32x');   // Nabil
        $kids('m37', ['محمد'], 'n37x');    // Samir
        $kids('m33', ['جلال', 'نضال', 'محمد', 'أحمد'], 'n33x'); // Tayseer
        if ($tm = $childId('m33', 'محمد')) $kids($tm, ['آدم'], 'n33m');
        $kids('m36', ['سامر', 'تامر', 'نادر', 'مصطفى'], 'n36x'); // Mohammed
        // Helmi: Hussein has daughters only, so drop the old "no children" wording; محمد's son is سميح
        $patch('h3', ['note' => 'حسين حلمي حسين مصطفى قدادة.']);
    }
    if ($v < 5) {
        // 2026-11-20 corrections to Saeed's branch from the family
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $kidsOf = function (string $parent) use (&$M) { $o = []; foreach ($M as $x) if (($x['parent'] ?? '') === $parent) $o[] = $x['id']; return $o; };
        $delLeaf = function (?string $id) use (&$M, $kidsOf) {
            if (!$id || $kidsOf($id)) return;
            $i = find_index($M, $id); if ($i >= 0) array_splice($M, $i, 1);
        };
        $reparent = function (string $id, string $to) use (&$M) {   // moves to the end so order follows the call order
            $i = find_index($M, $id); if ($i < 0) return;
            $m = $M[$i]; array_splice($M, $i, 1); $m['parent'] = $to; $M[] = $m;
        };
        $ghaleb = $cid('m15', 'غالب'); $zuhair = $cid('m15', 'زهير'); $suhail = $cid('m15', 'سهيل');
        $saad = $cid('m15', 'سعد'); $saado = $cid('m15', 'سعدو'); $nafez = $cid('m15', 'نافذ') ?? $cid('m15', 'نافز');
        if ($nafez) $patch($nafez, ['name' => 'نافذ']);
        // Ghaleb's listed sons belong to Zuhair; Ghaleb's sons are Saeed, Mahmoud, Yasser
        if ($ghaleb && $zuhair) {
            foreach ($kidsOf($ghaleb) as $k) $reparent($k, $zuhair);
            foreach ([['s1y1', 'سعيد'], ['s1y2', 'محمود'], ['s1y3', 'ياسر']] as [$id, $n]) $add(['id' => $id, 'parent' => $ghaleb, 'name' => $n]);
        }
        // Nafez's sons: Ahmad, Sami, Tawfiq, Munther, Bashar (the list shown under Suhail); Hisham removed, duplicate Sami removed
        if ($nafez && $suhail) {
            $delLeaf($cid($nafez, 'هشام'));
            $delLeaf($cid($suhail, 'سامح'));
            if ($ah = $cid($nafez, 'أحمد')) $reparent($ah, $nafez);
            foreach (['سامي', 'توفيق', 'منذر', 'بشار'] as $n) if ($k = $cid($suhail, $n)) $reparent($k, $nafez);
        }
        if ($saado) $delLeaf($cid($saado, 'سعيد'));
        if ($saad) $delLeaf($cid($saad, 'سعيد'));
    }
    if ($v < 6) {
        // photo of Hajj Saeed Mohammed Mustafa
        $i = find_index($M, 'm15');
        if ($i >= 0 && empty($M[$i]['photo'])) $M[$i]['photo'] = 'assets/img/saeed.webp';
        $patch('m15', ['note' => 'الحاج سعيد محمد مصطفى قدادة، ابن الحاج محمد مصطفى وأخو الحاج غطاس وعبد.']);
    }
    if ($v < 7) {
        // Hussein bin Mustafa has one son, Helmi; Helmi's sons are Hussein, Mohammed, Ibrahim (in that order)
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $kidsOf = function (string $parent) use (&$M) { $o = []; foreach ($M as $x) if (($x['parent'] ?? '') === $parent) $o[] = $x['id']; return $o; };
        $toEnd = function (string $id, string $parent) use (&$M) {
            $i = find_index($M, $id); if ($i < 0) return;
            $m = $M[$i]; array_splice($M, $i, 1); $m['parent'] = $parent; $M[] = $m;
        };
        $map = ['m19' => 'h3', 'm20' => 'h1', 'm21' => 'h2'];  // old wrong entries under Hussein -> Helmi's real sons
        foreach ($map as $old => $new) {
            if (find_index($M, $old) < 0) continue;
            if (find_index($M, $new) >= 0) foreach ($kidsOf($old) as $k) $toEnd($k, $new);
            if (!$kidsOf($old)) { $i = find_index($M, $old); array_splice($M, $i, 1); }
        }
        foreach (['h3', 'h1', 'h2'] as $id) $toEnd($id, 'm22');
        foreach (['h11', 'h12', 'h13', 'h15', 'h21', 'h22'] as $id) { $i = find_index($M, $id); if ($i >= 0) { $p = $M[$i]['parent']; $toEnd($id, $p); } }
        // Mohammed Helmi's sons per the family's tree image: Ahmad, Sami, Sameeh, Samer
        $i = find_index($M, 'h14');
        if ($i >= 0 && !$kidsOf('h14') && $norm($M[$i]['name']) === 'عماد') array_splice($M, $i, 1);
    }
    if ($v < 8) {
        // Hussein is Mustafa's brother (both sons of the common grandfather), not his son
        $i = find_index($M, 'm18'); $j = find_index($M, 'm10');
        if ($i >= 0 && $j >= 0 && ($M[$i]['parent'] ?? '') === 'm10') {
            $M[$i]['parent'] = $M[$j]['parent'];
            $h = $M[$i]; array_splice($M, $i, 1);
            $j = find_index($M, 'm10'); array_splice($M, $j + 1, 0, [$h]);
        }
    }
    if ($v < 9) {
        // confirmed by the family: «محمد حلمي حسين مصطفى», so Hussein is Mustafa's son (brother of Hajj Mohammed)
        $i = find_index($M, 'm18');
        if ($i >= 0 && find_index($M, 'm10') >= 0 && ($M[$i]['parent'] ?? '') !== 'm10') {
            $h = $M[$i]; $h['parent'] = 'm10'; array_splice($M, $i, 1);
            $j = find_index($M, 'm12'); array_splice($M, $j >= 0 ? $j + 1 : count($M), 0, [$h]);
        }
    }
    if ($v < 10) {
        // Zuhair's sons: كريم is أكرم, سميح comes before him, and a brother فضل
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $toEnd = function (?string $id) use (&$M) { if (!$id) return; $i = find_index($M, $id); if ($i < 0) return; $m = $M[$i]; array_splice($M, $i, 1); $M[] = $m; };
        if ($z = $cid('m15', 'زهير')) {
            if ($k = $cid($z, 'كريم')) $patch($k, ['name' => 'أكرم']);
            foreach (['محمد', 'محمود', 'أحمد', 'فايز', 'سميح', 'أكرم'] as $n) $toEnd($cid($z, $n));
            if (!$cid($z, 'فضل')) $add(['id' => 'z1f', 'parent' => $z, 'name' => 'فضل']);
        }
    }
    if ($v < 11) {
        // 2026-11-20: Ahmad bin Ghattas has a son سمير after حسام; Salim's and Mahmoud's sons were swapped
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $kidsOf = function (string $parent) use (&$M) { $o = []; foreach ($M as $x) if (($x['parent'] ?? '') === $parent) $o[] = $x['id']; return $o; };
        $reparent = function (string $id, string $to) use (&$M) {
            $i = find_index($M, $id); if ($i < 0) return;
            $m = $M[$i]; array_splice($M, $i, 1); $m['parent'] = $to; $M[] = $m;
        };
        if (($ahmad = $cid('m14', 'أحمد')) && !$cid($ahmad, 'سمير')) {
            $add(['id' => 'g1s', 'parent' => $ahmad, 'name' => 'سمير'], $cid($ahmad, 'حسام'));
        }
        // Hasan's sons: شادي، فادي، محمد، أحمد، محمود
        if ($has = $cid('m14', 'حسن')) {
            if (!$cid($has, 'فادي')) $add(['id' => 'g4f', 'parent' => $has, 'name' => 'فادي'], $cid($has, 'شادي'));
            if (!$cid($has, 'محمود')) $add(['id' => 'g4m', 'parent' => $has, 'name' => 'محمود'], $cid($has, 'أحمد'));
        }
        $mah = $cid('m14', 'محمود'); $sal = $cid('m14', 'سليم');
        if ($mah && $sal) {
            $a = $kidsOf($mah); $b = $kidsOf($sal);
            foreach ($a as $id) $reparent($id, $sal);
            foreach ($b as $id) $reparent($id, $mah);
        }
    }
    if ($v < 12) {
        // 2026-11-20: Khalil bin Ghattas' grandsons
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if ($kh = $cid('m14', 'خليل')) {
            $g = ['إبراهيم' => ['محمد', 'أحمد', 'عمر'], 'طلعت' => ['خميس'], 'بهجت' => ['خليل', 'يزن', 'كنان'], 'بهاء' => ['شيراز', 'تيم']];
            $i = 0;
            foreach ($g as $son => $names) {
                $i++;
                if (!($sid = $cid($kh, $son))) continue;
                foreach ($names as $k => $n) if (!$cid($sid, $n)) $add(['id' => "k{$i}x" . ($k + 1), 'parent' => $sid, 'name' => $n]);
            }
        }
    }
    if ($v < 13) {
        // 2026-11-20: Jalal bin Tayseer's sons
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if ($j = $cid('m33', 'جلال'))
            foreach (['تيسير', 'ياسين'] as $k => $n) if (!$cid($j, $n)) $add(['id' => 'n33j' . ($k + 1), 'parent' => $j, 'name' => $n]);
    }
    if ($v < 14) {
        // 2026-11-20: Amin bin Mustafa Ghattas' son
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if (($a = $cid('m30', 'أمين')) && !$cid($a, 'تامر')) $add(['id' => 'n30a1', 'parent' => $a, 'name' => 'تامر']);
    }
    if ($v < 15) {
        // 2026-11-20: Hussein Helmi's photo; the elders shown with photos carry «الحاج»
        $patch('h3', ['photo' => 'assets/img/hussein-helmi.webp']);
        foreach (['h1', 'h2', 'h3'] as $id) { $i = find_index($M, $id); if ($i >= 0 && empty($M[$i]['title'])) $M[$i]['title'] = 'الحاج'; }
    }
    if ($v < 16) {
        // 2026-11-20: Ahmad bin Mohammed Helmi's sons and grandsons
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $kids = function (?string $parent, array $names, string $prefix) use (&$M, $add, $cid) {
            if (!$parent) return;
            foreach ($names as $k => $n) if (!$cid($parent, $n)) $add(['id' => $prefix . ($k + 1), 'parent' => $parent, 'name' => $n]);
        };
        if ($ah = $cid('h1', 'أحمد')) {
            $kids($ah, ['محمد', 'محمود', 'مهند', 'مؤيد', 'أنس'], 'h11x');
            $kids($cid($ah, 'محمد'), ['أحمد', 'حمزة'], 'h11m');
            $kids($cid($ah, 'محمود'), ['مهند', 'هاشم'], 'h11d');
        }
    }
    if ($v < 17) {
        // 2026-11-20: the family says these three were not mukhtars; no «مختار/المخترة» anywhere in the data
        $patch('m12', ['title' => 'الحاج', 'note' => 'الحاج محمد مصطفى محمد قدادة، رحمه الله. أبناؤه: غطاس وسعيد وعبد.']);
        $patch('m14', ['title' => 'الحاج', 'note' => 'الحاج غطاس محمد قدادة، رحمه الله، ووالد الحاج مصطفى. ويرد اسمه «غطاس محمد قدادة» في وثيقة مؤرخة عام 1953. أبناؤه: مصطفى وأحمد ومحمود وسليم وحسن وخليل.']);
        $patch('m30', ['title' => 'الحاج', 'note' => 'الحاج مصطفى غطاس قدادة، رحمه الله، كبير العائلة.']);
        foreach ($M as &$mm) {
            foreach (['title', 'note'] as $k) if (isset($mm[$k]) && is_string($mm[$k]) && preg_match('/مخت/u', $mm[$k]))
                $mm[$k] = $k === 'title' ? 'الحاج' : trim(preg_replace('/،?\s*[^،.]*مخت[^،.]*/u', '', $mm[$k]));
        }
        unset($mm);
    }
    if ($v < 18) {
        // 2026-11-20: Hasan bin Ghattas' grandsons
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if ($has = $cid('m14', 'حسن')) {
            if (($s = $cid($has, 'شادي')) && !$cid($s, 'حسن')) $add(['id' => 'g4s1', 'parent' => $s, 'name' => 'حسن']);
            if (($m = $cid($has, 'محمد')) && !$cid($m, 'كريم')) $add(['id' => 'g4d1', 'parent' => $m, 'name' => 'كريم']);
        }
    }
    if ($v < 19) {
        // 2026-11-20: Mohammed Helmi's sons' children; عماد is back between سميح and سامر
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $kids = function (?string $parent, array $names, string $prefix) use (&$M, $add, $cid) {
            if (!$parent) return;
            foreach ($names as $k => $n) if (!$cid($parent, $n)) $add(['id' => $prefix . ($k + 1), 'parent' => $parent, 'name' => $n]);
        };
        if (find_index($M, 'h1') >= 0) {
            if (!$cid('h1', 'عماد')) $add(['id' => 'h14', 'parent' => 'h1', 'name' => 'عماد'], $cid('h1', 'سميح'));
            $sami = $cid('h1', 'سامي');
            $kids($sami, ['خالد', 'محمد', 'صبحي'], 'h12x');
            if ($sami) $kids($cid($sami, 'خالد'), ['سامي', 'زين', 'عزمي'], 'h12k');
            $sameeh = $cid('h1', 'سميح');
            $kids($sameeh, ['محمد', 'مصطفى', 'معتصم'], 'h13x');
            if ($sameeh) $kids($cid($sameeh, 'مصطفى'), ['سميح'], 'h13m');
            $kids($cid('h1', 'عماد'), ['إياد', 'محمد', 'حاتم'], 'h14x');
            $samer = $cid('h1', 'سامر');
            $kids($samer, ['عبدالله', 'حلمي', 'محمد'], 'h15x');
            if ($samer) $kids($cid($samer, 'عبدالله'), ['سامر'], 'h15a');
        }
    }
    if ($v < 20) {
        // 2026-11-20: Ibrahim Helmi's grandsons
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $kids = function (?string $parent, array $names, string $prefix) use (&$M, $add, $cid) {
            if (!$parent) return;
            foreach ($names as $k => $n) if (!$cid($parent, $n)) $add(['id' => $prefix . ($k + 1), 'parent' => $parent, 'name' => $n]);
        };
        if (find_index($M, 'h2') >= 0) {
            $kids($cid('h2', 'محمد'), ['إبراهيم', 'عبد الرحمن', 'خالد'], 'h21x');
            $kids($cid('h2', 'سعيد'), ['إبراهيم', 'أحمد', 'يوسف'], 'h22x');
        }
    }
    if ($v < 21) {
        // 2026-11-20: no professional titles for anyone; only تيسير بن مصطفى غطاس keeps الأستاذ
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        foreach ($M as &$mm) {
            $tt = (string)($mm['title'] ?? '');
            if ($tt === '') continue;
            $isTayseer = ($mm['parent'] ?? '') === 'm30' && $norm($mm['name']) === 'تيسير';
            if ($isTayseer) { $mm['title'] = 'الأستاذ'; continue; }
            if (preg_match('/لواء|مهندس|م\.|دكتور|د\.|عميد|عقيد|عسكري|ضابط|السيد|الأستاذ|الاستاذ|المحامي|الشيخ/u', $tt)) $mm['title'] = '';
        }
        unset($mm);
    }
    if ($v < 22) {
        // 2026-11-20: the user wants facts only, no doubt wording anywhere
        foreach ($M as &$mm) {
            $mm['status'] = 'confirmed';
            if (($mm['title'] ?? '') === 'الجد المشترك بحسب الرواية العائلية') $mm['title'] = 'الجد الجامع';
            $n = (string)($mm['note'] ?? '');
            if ($n === '') continue;
            $n = str_replace(
                ['تتفرع منه ذرية العائلة في غزة ويافا. اسم والده غير معروف حتى الآن.', 'بحسب الشهادة العائلية المنشورة في 5 ديسمبر 2025.', 'الجد المذكور في الرواية العائلية لفرع غزة.', 'لم تُستكمل ذريته بعد.', 'بحسب المعلومات العائلية، أنجب محمدًا وغالبًا.', ' موضعه في الشجرة مقترح بحسب تسلسل الاسم، وينتظر تأكيد العائلة.'],
                ['تتفرع منه ذرية العائلة في غزة ويافا.', 'جدّ فرع يافا.', 'جدّ فرع غزة.', '', 'أنجب محمدًا وغالبًا.', ''],
                $n);
            $mm['note'] = trim($n);
        }
        unset($mm);
    }
    if ($v < 23) {
        // 2026-11-23: هاني بن سعيد after سعدو, with his sons
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if (find_index($M, 'm15') >= 0) {
            if (!$cid('m15', 'هاني')) $add(['id' => 's15h', 'parent' => 'm15', 'name' => 'هاني'], $cid('m15', 'سعدو'));
            if ($hani = $cid('m15', 'هاني'))
                foreach (['سعيد', 'محمد', 'كريم'] as $k => $n) if (!$cid($hani, $n)) $add(['id' => 's15h' . ($k + 1), 'parent' => $hani, 'name' => $n]);
        }
    }
    if ($v < 24) {
        // 2026-11-23: Hasan bin Ghattas' grandsons; مصطفى بن مصطفى محمود's sons
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $kids = function (?string $parent, array $names, string $prefix) use (&$M, $add, $cid) {
            if (!$parent) return;
            foreach ($names as $k => $n) if (!$cid($parent, $n)) $add(['id' => $prefix . ($k + 1), 'parent' => $parent, 'name' => $n]);
        };
        if ($has = $cid('m14', 'حسن')) {
            $kids($cid($has, 'شادي'), ['حسن'], 'g4sh');
            $kids($cid($has, 'فادي'), ['حسن'], 'g4fa');
            $kids($cid($has, 'محمد'), ['كريم', 'أحمد'], 'g4mo');
            $kids($cid($has, 'محمود'), ['أمير'], 'g4md');
        }
        if (find_index($M, 'mm2') >= 0) $kids($cid('mm2', 'مصطفى'), ['محمود', 'أحمد'], 'mm23x');
    }
    if ($v < 25) {
        // 2026-11-23: the fez photo is محمود أحمد علي قدادة himself (not his son مصطفى); his sons are أحمد، محمد، مصطفى، فوزي، فؤاد
        $i1 = find_index($M, 'mm1'); $i2 = find_index($M, 'mm2');
        if ($i1 >= 0 && $i2 >= 0 && ($M[$i2]['parent'] ?? '') === 'mm1') {
            $M[$i1]['photo'] = $M[$i2]['photo'] ?? 'assets/img/mustafa-mahmoud.webp';
            $M[$i1]['deceased'] = true;
            $M[$i1]['title'] = 'الحاج';
            $M[$i1]['note'] = 'الحاج محمود أحمد علي قدادة، رحمه الله. أبناؤه: أحمد ومحمد ومصطفى وفوزي وفؤاد.';
            foreach ($M as &$mm) if (($mm['parent'] ?? '') === 'mm2') $mm['parent'] = 'mm1';
            unset($mm);
            array_splice($M, find_index($M, 'mm2'), 1);
        }
    }
    if ($v < 26) {
        // 2026-11-27: sons and grandsons of الحاج عبد (أبو عدنان) from the family's list; his son is جهاد (not عماد)
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $order = function (?string $parent, array $names) use (&$M, $norm) {
            if (!$parent) return;
            $slots = []; $byName = [];
            foreach ($M as $i => $x) if (($x['parent'] ?? '') === $parent) { $slots[] = $i; $byName[$norm($x['name'])] = $x; }
            $seq = [];
            foreach ($names as $n) if (isset($byName[$norm($n)])) { $seq[] = $byName[$norm($n)]; unset($byName[$norm($n)]); }
            foreach ($byName as $x) $seq[] = $x;
            foreach ($slots as $k => $i) $M[$i] = $seq[$k];
        };
        $kids = function (?string $parent, array $names, string $prefix) use (&$M, $add, $cid, $order) {
            if (!$parent) return;
            foreach ($names as $k => $n) if (!$cid($parent, $n)) $add(['id' => $prefix . ($k + 1), 'parent' => $parent, 'name' => $n]);
            $order($parent, $names);
        };
        if (find_index($M, 'm13') >= 0) {
            if (!$cid('m13', 'جهاد') && ($e = $cid('m13', 'عماد'))) { $i = find_index($M, $e); $M[$i]['name'] = 'جهاد'; }
            $kids('m13', ['عدنان', 'عادل', 'زياد', 'جهاد', 'أسامة'], 'a26s');
            $adn = $cid('m13', 'عدنان');
            $kids($adn, ['عبد'], 'a26a');
            if ($adn) $kids($cid($adn, 'عبد'), ['عدنان', 'محمود'], 'a26aa');
            $adl = $cid('m13', 'عادل');
            $kids($adl, ['رائد', 'رأفت', 'محمد'], 'a26b');
            if ($adl) {
                $kids($cid($adl, 'رائد'), ['عادل', 'عبدالله'], 'a26br');
                $kids($cid($adl, 'رأفت'), ['محمد'], 'a26bf');
                $mo = $cid($adl, 'محمد');
                $kids($mo, ['كرم', 'عادل'], 'a26bm');
                if ($mo && ($k = $cid($mo, 'كرم'))) { $i = find_index($M, $k); $M[$i]['title'] = 'الشهيد'; $M[$i]['deceased'] = true; }
            }
            $kids($cid('m13', 'زياد'), ['إيهاب', 'محمد'], 'a26c');
            $jh = $cid('m13', 'جهاد');
            $kids($jh, ['محمود', 'أحمد', 'محمد'], 'a26d');
            if ($jh) {
                $kids($cid($jh, 'محمود'), ['جهاد'], 'a26dm');
                $kids($cid($jh, 'محمد'), ['عماد'], 'a26dd');
            }
            $os = $cid('m13', 'أسامة');
            $kids($os, ['رامي', 'محمد'], 'a26e');
            if ($os) $kids($cid($os, 'رامي'), ['أسامة'], 'a26er');
        }
    }
    if ($v < 27) {
        // 2026-11-27: إبراهيم بن خليل بن غطاس's son is أمير, not عمر
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if (($kh = $cid('m14', 'خليل')) && ($ib = $cid($kh, 'إبراهيم')) && !$cid($ib, 'أمير') && ($o = $cid($ib, 'عمر'))) {
            $i = find_index($M, $o); $M[$i]['name'] = 'أمير';
        }
    }
    if ($v < 28) {
        // 2026-11-27: Jaffa branch expansion (أحمد بن علي → حسن و علي) from the family chart and Walid Sobhi's messages
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $seq = 0;
        $order = function (string $parent, array $names) use (&$M, $norm) {
            $slots = []; $byName = [];
            foreach ($M as $i => $x) if (($x['parent'] ?? '') === $parent) { $slots[] = $i; $byName[$norm($x['name'])][] = $x; }
            $out = [];
            foreach ($names as $n) if (!empty($byName[$norm($n)])) $out[] = array_shift($byName[$norm($n)]);
            foreach ($byName as $rows) foreach ($rows as $x) $out[] = $x;
            foreach ($slots as $k => $i) $M[$i] = $out[$k];
        };
        $build = function (string $parent, array $spec) use (&$build, &$M, &$seq, $add, $cid, $order) {
            $names = [];
            foreach ($spec as $k => $v) {
                $name = is_int($k) ? $v : $k;
                $names[] = $name;
                $id = $cid($parent, $name);
                if (!$id) { $id = 'y28_' . (++$seq); $add(['id' => $id, 'parent' => $parent, 'name' => $name, 'branch' => 'يافا']); }
                if (!is_int($k) && is_array($v)) $build($id, $v);
            }
            $order($parent, $names);
        };
        if (find_index($M, 'm3') >= 0) {
            $build('m3', [
                'حسن' => [
                    'صبحي' => [
                        'وليد' => ['صبحي', 'وسيم', 'باسل', 'أمجد', 'أحمد', 'محمد'],
                        'محمد' => ['عبدالله', 'مهند'],
                        'نبيل' => ['محمد'],
                        'سامر' => ['هاني', 'عمر'],
                    ],
                    'أحمد' => [
                        'حسن',
                        'محمد' => ['عبد الكريم', 'محمود', 'مصطفى', 'أحمد'],
                        'خليل' => ['أحمد'],
                        'حمزة', 'أنس', 'عمر',
                    ],
                ],
                'علي' => [
                    'رجب',
                    'موسى' => ['طارق' => ['معاذ'], 'معاذ' => ['موسى', 'عمران']],
                    'حسين',
                    'نايف' => [
                        'رجب' => ['عمرو', 'محمد', 'رضوان', 'نايف', 'آدم', 'رجب'],
                        'رضوان' => ['إبراهيم'],
                        'مجدي' => ['سيف الدين'],
                        'ضياء' => ['أمير', 'فارس'],
                        'محمد' => ['كريم'],
                        'أحمد',
                        'فادي' => ['عبدالله'],
                    ],
                    'جبريل' => [
                        'خالد' => ['جبريل', 'محمود'],
                        'عامر' => ['أحمد', 'محمد', 'زيد'],
                        'محمد',
                        'صلاح' => ['آدم'],
                        'علي', 'بشار',
                    ],
                ],
            ]);
            // حسن first under أحمد بن علي
            $h = $cid('m3', 'حسن');
            if ($h) { $i = find_index($M, $h); $row = $M[$i]; array_splice($M, $i, 1); $j = find_index($M, $cid('m3', 'علي')); if ($j >= 0) array_splice($M, $j, 0, [$row]); else $M[] = $row; }
            // نبيل بن صبحي is deceased
            if (($s = $cid($h ?? '', 'صبحي')) && ($n = $cid($s, 'نبيل'))) { $i = find_index($M, $n); $M[$i]['deceased'] = true; $M[$i]['title'] = 'المرحوم'; }
        }
    }
    if ($v < 29) {
        // 2026-11-27: photo of الحاج علي بن أحمد بن علي (Jaffa)
        $i = find_index($M, 'm4');
        if ($i >= 0) { $M[$i]['photo'] = 'assets/img/ali-ahmad.webp'; $M[$i]['title'] = 'الحاج'; $M[$i]['deceased'] = true; $M[$i]['featured'] = true;
            if (empty($M[$i]['note'])) $M[$i]['note'] = 'الحاج علي أحمد علي قدادة، رحمه الله، من يافا.'; }
    }
    if ($v < 30) {
        // 2026-11-27: handwritten Jaffa sketch: سعيد بن أحمد بن علي; آدم و رجب are sons of نايف بن رجب بن نايف; محمد بن خالد بن جبريل
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if (find_index($M, 'm3') >= 0) {
            if (!$cid('m3', 'سعيد')) $add(['id' => 'y30s', 'parent' => 'm3', 'name' => 'سعيد', 'branch' => 'يافا'], $cid('m3', 'حسن'));
            if (($ali = $cid('m3', 'علي')) && ($nay = $cid($ali, 'نايف')) && ($rj = $cid($nay, 'رجب')) && ($n2 = $cid($rj, 'نايف'))) {
                foreach (['آدم', 'رجب'] as $nm) {
                    if ($cid($n2, $nm)) continue;
                    if ($x = $cid($rj, $nm)) { $i = find_index($M, $x); $M[$i]['parent'] = $n2; $row = $M[$i]; array_splice($M, $i, 1); $M[] = $row; }
                }
            }
            if ($ali && ($jb = $cid($ali, 'جبريل')) && ($kh = $cid($jb, 'خالد')) && !$cid($kh, 'محمد')) {
                $add(['id' => 'y30k', 'parent' => $kh, 'name' => 'محمد', 'branch' => 'يافا'], $cid($kh, 'جبريل'));
            }
        }
    }
    if ($v < 31) {
        // 2026-11-27: follow the handwritten sheet: no حسين under علي بن أحمد; خالد بن جبريل's sons are جبريل، محمود، حمزة
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $hasKids = function (string $id) use (&$M) { foreach ($M as $x) if (($x['parent'] ?? '') === $id) return true; return false; };
        if ($ali = $cid('m3', 'علي')) {
            if (($h = $cid($ali, 'حسين')) && !$hasKids($h)) array_splice($M, find_index($M, $h), 1);
            if (($jb = $cid($ali, 'جبريل')) && ($kh = $cid($jb, 'خالد'))) {
                if (($m = $cid($kh, 'محمد')) && !$hasKids($m) && !$cid($kh, 'حمزة')) { $i = find_index($M, $m); $M[$i]['name'] = 'حمزة'; $row = $M[$i]; array_splice($M, $i, 1);
                    $j = find_index($M, $cid($kh, 'محمود')); array_splice($M, $j + 1, 0, [$row]); }
                elseif (!$cid($kh, 'حمزة')) $add(['id' => 'y31h', 'parent' => $kh, 'name' => 'حمزة', 'branch' => 'يافا'], $cid($kh, 'محمود'));
            }
            if (($jb = $cid($ali, 'جبريل')) && ($ny = $cid($ali, 'نايف'))) { $i = find_index($M, $jb); $row = $M[$i]; array_splice($M, $i, 1); array_splice($M, find_index($M, $ny), 0, [$row]); }
        }
    }
    if ($v < 32) {
        // 2026-11-27: مصطفى بن نبيل بن مصطفى غطاس: عمر، آدم
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if (($nb = $cid('m30', 'نبيل')) && ($mu = $cid($nb, 'مصطفى')))
            foreach (['عمر', 'آدم'] as $k => $n) if (!$cid($mu, $n)) $add(['id' => 'n32m' . ($k + 1), 'parent' => $mu, 'name' => $n]);
    }
    if ($v < 33) {
        // 2026-11-27: سعد بن سعيد: فاروق، جهاد، سعيد
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if ($sd = $cid('m15', 'سعد'))
            foreach (['فاروق', 'جهاد', 'سعيد'] as $k => $n) if (!$cid($sd, $n)) $add(['id' => 's5x' . ($k + 1), 'parent' => $sd, 'name' => $n]);
    }
    if ($v < 34) {
        // 2026-11-28: handwritten sheet 2: سعيد بن أحمد بن علي (Jaffa). Clear names only; unclear ones wait for confirmation.
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $seq = 0;
        $order = function (string $parent, array $names) use (&$M, $norm) {
            $slots = []; $byName = [];
            foreach ($M as $i => $x) if (($x['parent'] ?? '') === $parent) { $slots[] = $i; $byName[$norm($x['name'])][] = $x; }
            $out = [];
            foreach ($names as $n) if (!empty($byName[$norm($n)])) $out[] = array_shift($byName[$norm($n)]);
            foreach ($byName as $rows) foreach ($rows as $x) $out[] = $x;
            foreach ($slots as $k => $i) $M[$i] = $out[$k];
        };
        $build = function (string $parent, array $spec) use (&$build, &$M, &$seq, $add, $cid, $order) {
            $names = [];
            foreach ($spec as $k => $v) {
                $name = is_int($k) ? $v : $k;
                $names[] = $name;
                $id = $cid($parent, $name);
                if (!$id) { $id = 'y34_' . (++$seq); $add(['id' => $id, 'parent' => $parent, 'name' => $name, 'branch' => 'يافا']); }
                if (!is_int($k) && is_array($v)) $build($id, $v);
            }
            $order($parent, $names);
        };
        if ($sa = $cid('m3', 'سعيد')) {
            $build($sa, [
                'إسماعيل' => [
                    'إبراهيم',
                    'جمال' => ['جلال' => ['جمال', 'محمد'], 'موسى' => ['يوسف', 'يحيى'], 'محمد'],
                    'كمال' => ['بكر'],
                ],
                'يوسف' => [
                    'عيسى' => ['خالد'],
                    'حازم' => ['يوسف', 'أحمد'],
                    'عباس',
                ],
                'رمضان' => [
                    'حسن' => ['مجد', 'رمضان', 'يوسف'],
                    'عبد الرحمن' => ['زيد', 'رمضان', 'محمد', 'حسن', 'نور'],
                    'عبد الجبار' => ['يزيد', 'محمد', 'حسام', 'وسام'],
                    'عبد الهادي',
                ],
            ]);
        }
    }
    if ($v < 35) {
        // 2026-11-28: Mohammed's corrections to sheet 2: جوهر first son; يوسف's sons عيسى، حمزة، عباس، محمد
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $seq = 0;
        $order = function (string $parent, array $names) use (&$M, $norm) {
            $slots = []; $byName = [];
            foreach ($M as $i => $x) if (($x['parent'] ?? '') === $parent) { $slots[] = $i; $byName[$norm($x['name'])][] = $x; }
            $out = [];
            foreach ($names as $n) if (!empty($byName[$norm($n)])) $out[] = array_shift($byName[$norm($n)]);
            foreach ($byName as $rows) foreach ($rows as $x) $out[] = $x;
            foreach ($slots as $k => $i) $M[$i] = $out[$k];
        };
        $build = function (string $parent, array $spec) use (&$build, &$M, &$seq, $add, $cid, $order) {
            $names = [];
            foreach ($spec as $k => $v) {
                $name = is_int($k) ? $v : $k;
                $names[] = $name;
                $id = $cid($parent, $name);
                if (!$id) { $id = 'y35_' . (++$seq); $add(['id' => $id, 'parent' => $parent, 'name' => $name, 'branch' => 'يافا']); }
                if (!is_int($k) && is_array($v)) $build($id, $v);
            }
            $order($parent, $names);
        };
        if ($sa = $cid('m3', 'سعيد')) {
            if (($yu = $cid($sa, 'يوسف')) && ($hz = $cid($yu, 'حازم')) && !$cid($yu, 'حمزة')) { $k = find_index($M, $hz); $M[$k]['name'] = 'حمزة'; }
            $build($sa, [
                'جوهر',
                'إسماعيل' => ['إبراهيم' => ['محمد', 'إسماعيل', 'أحمد', 'فراس'], 'جمال', 'كمال'],
                'يوسف' => [
                    'عيسى' => ['خالد'],
                    'حمزة' => ['يوسف' => ['حمزة'], 'أحمد'],
                    'عباس' => ['محمود', 'عيسى'],
                    'محمد',
                ],
                'رمضان',
            ]);
        }
    }
    if ($v < 36) {
        // 2026-11-28: سعيد branch: محمد بن يوسف ← سعيد; grandsons of إبراهيم بن إسماعيل
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $seq = 0;
        $order = function (string $parent, array $names) use (&$M, $norm) {
            $slots = []; $byName = [];
            foreach ($M as $i => $x) if (($x['parent'] ?? '') === $parent) { $slots[] = $i; $byName[$norm($x['name'])][] = $x; }
            $out = [];
            foreach ($names as $n) if (!empty($byName[$norm($n)])) $out[] = array_shift($byName[$norm($n)]);
            foreach ($byName as $rows) foreach ($rows as $x) $out[] = $x;
            foreach ($slots as $k => $i) $M[$i] = $out[$k];
        };
        $build = function (string $parent, array $spec) use (&$build, &$M, &$seq, $add, $cid, $order) {
            $names = [];
            foreach ($spec as $k => $v) {
                $name = is_int($k) ? $v : $k;
                $names[] = $name;
                $id = $cid($parent, $name);
                if (!$id) { $id = 'y36_' . (++$seq); $add(['id' => $id, 'parent' => $parent, 'name' => $name, 'branch' => 'يافا']); }
                if (!is_int($k) && is_array($v)) $build($id, $v);
            }
            $order($parent, $names);
        };
        if ($sa = $cid('m3', 'سعيد')) {
            $build($sa, [
                'جوهر',
                'إسماعيل' => ['إبراهيم' => ['محمد' => ['إبراهيم', 'عبد الرحمن'], 'إسماعيل' => ['عمر'], 'أحمد' => ['عمر', 'هاشم'], 'فراس' => ['يوسف', 'زيد']]],
                'يوسف' => ['عيسى', 'حمزة', 'عباس', 'محمد' => ['سعيد']],
                'رمضان',
            ]);
        }
    }
    if ($v < 37) {
        // 2026-11-28: photo of الحاج سعيد بن أحمد بن علي (Jaffa); يامن بن مهند بن محمد بن صبحي بن حسن
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if ($sa = $cid('m3', 'سعيد')) { $i = find_index($M, $sa); $M[$i]['photo'] = 'assets/img/saeed-ahmad.webp'; $M[$i]['title'] = 'الحاج'; $M[$i]['deceased'] = true; $M[$i]['featured'] = true;
            if (empty($M[$i]['note'])) $M[$i]['note'] = 'الحاج سعيد أحمد علي قدادة، رحمه الله، من يافا.'; }
        if (($h = $cid('m3', 'حسن')) && ($sb = $cid($h, 'صبحي')) && ($mh = $cid($sb, 'محمد')) && ($mu = $cid($mh, 'مهند')) && !$cid($mu, 'يامن'))
            $add(['id' => 'y37y', 'parent' => $mu, 'name' => 'يامن', 'branch' => 'يافا']);
    }
    if ($v < 38) {
        // 2026-11-28: two handwritten sheets: محمود بن أحمد بن علي's grandsons; محمد و حسن بن علي (Jaffa root)
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $seq = 0;
        $order = function (string $parent, array $names) use (&$M, $norm) {
            $slots = []; $byName = [];
            foreach ($M as $i => $x) if (($x['parent'] ?? '') === $parent) { $slots[] = $i; $byName[$norm($x['name'])][] = $x; }
            $out = [];
            foreach ($names as $n) if (!empty($byName[$norm($n)])) $out[] = array_shift($byName[$norm($n)]);
            foreach ($byName as $rows) foreach ($rows as $x) $out[] = $x;
            foreach ($slots as $k => $i) $M[$i] = $out[$k];
        };
        $build = function (string $parent, array $spec) use (&$build, &$M, &$seq, $add, $cid, $order) {
            $names = [];
            foreach ($spec as $k => $v) {
                $name = is_int($k) ? $v : $k;
                $names[] = $name;
                $id = $cid($parent, $name);
                if (!$id) { $id = 'y38_' . (++$seq); $add(['id' => $id, 'parent' => $parent, 'name' => $name, 'branch' => 'يافا']); }
                if (!is_int($k) && is_array($v)) $build($id, $v);
            }
            $order($parent, $names);
        };
        if (find_index($M, 'mm1') >= 0) {
            $build('mm1', [
                'أحمد', 'محمد',
                'مصطفى' => ['محمود' => ['مصطفى', 'معين', 'معتصم', 'معتز'], 'أحمد' => ['إلياس']],
                'فوزي',
                'فؤاد' => ['محمد' => ['فؤاد', 'فارس'], 'فوزي' => ['وسيم'], 'أحمد', 'عباس'],
            ]);
        }
        if (find_index($M, 'm2') >= 0 && find_index($M, 'm3') >= 0) {
            $build('m2', [
                'محمد' => [
                    'حسين',
                    'علي' => ['داوود', 'مصطفى' => ['سليم', 'عماد' => ['مصطفى'], 'حسام' => ['سليم', 'محمد']], 'إبراهيم'],
                    'صالح',
                ],
                'أحمد',
                'حسن',
            ]);
        }
    }
    if ($v < 39) {
        // 2026-11-28: حمزة بن أحمد بن إبراهيم بن إسماعيل بن سعيد (Jaffa)
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if (($sa = $cid('m3', 'سعيد')) && ($is = $cid($sa, 'إسماعيل')) && ($ib = $cid($is, 'إبراهيم')) && ($ah = $cid($ib, 'أحمد'))) {
            if (!$cid($ah, 'هاشم')) $add(['id' => 'y39h', 'parent' => $ah, 'name' => 'هاشم', 'branch' => 'يافا']);
            if (!$cid($ah, 'حمزة')) $add(['id' => 'y39z', 'parent' => $ah, 'name' => 'حمزة', 'branch' => 'يافا']);
        }
    }
    if ($v < 40) {
        // 2026-11-29: remove عمر بن أحمد بن إبراهيم بن إسماعيل بن سعيد (Jaffa)
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $hasKids = function (string $id) use (&$M) { foreach ($M as $x) if (($x['parent'] ?? '') === $id) return true; return false; };
        if (($sa = $cid('m3', 'سعيد')) && ($is = $cid($sa, 'إسماعيل')) && ($ib = $cid($is, 'إبراهيم')) && ($ah = $cid($ib, 'أحمد')) && ($o = $cid($ah, 'عمر')) && !$hasKids($o))
            array_splice($M, find_index($M, $o), 1);
    }
    if ($v < 41) {
        // 2026-11-29: photo of المرحوم نايف بن علي بن أحمد بن علي (Jaffa)
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if ($ny = $cid('m4', 'نايف')) { $i = find_index($M, $ny); $M[$i]['photo'] = 'assets/img/nayef-ali.webp'; $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true; $M[$i]['featured'] = true;
            if (empty($M[$i]['note'])) $M[$i]['note'] = 'المرحوم نايف علي أحمد قدادة، رحمه الله، من فرع يافا.'; }
        if ($jb = $cid('m4', 'جبريل')) { $i = find_index($M, $jb); $M[$i]['photo'] = 'assets/img/jibril-ali.webp'; $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true; $M[$i]['featured'] = true;
            if (empty($M[$i]['note'])) $M[$i]['note'] = 'المرحوم جبريل علي أحمد قدادة، رحمه الله، من فرع يافا.'; }
        $ph = function ($id, $img, $note) use (&$M) { if (!$id) return; $i = find_index($M, $id); $M[$i]['photo'] = $img; $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true; $M[$i]['featured'] = true; if (empty($M[$i]['note'])) $M[$i]['note'] = $note; };
        $ph($cid('m4', 'موسى'), 'assets/img/musa-ali.webp', 'المرحوم موسى علي أحمد قدادة، رحمه الله، من فرع يافا.');
        if ($sa = $cid('m3', 'سعيد')) $ph($cid($sa, 'رمضان'), 'assets/img/ramadan-saeed.webp', 'المرحوم رمضان سعيد أحمد قدادة، رحمه الله، من فرع يافا.');
    }
    if ($v < 42) {
        // 2026-11-29: photo of الحاج حسن بن غطاس (g4)
        $i = find_index($M, 'g4');
        if ($i >= 0) { $M[$i]['photo'] = 'assets/img/hassan-ghattas.webp'; $M[$i]['title'] = 'الحاج'; $M[$i]['featured'] = true;
            if (empty($M[$i]['note'])) $M[$i]['note'] = 'الحاج حسن غطاس محمد قدادة، من فرع مصطفى في غزة.'; }
    }
    if ($v < 43) {
        // 2026-11-29: ابن فؤاد بن محمود اسمه عباس وليس إلياس
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if (($fu = $cid('mm1', 'فؤاد')) && ($il = $cid($fu, 'إلياس')) && !$cid($fu, 'عباس')) $M[find_index($M, $il)]['name'] = 'عباس';
    }
    if ($v < 44) {
        // 2026-11-29: أبناء وأحفاد عمر بن أحمد بن حسن (Jaffa), sent by the user's father
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        if (find_index($M, 'y28_29') >= 0) {
            $seq = 0;
            foreach (['نهاد' => ['عمر', 'معتصم'], 'نائل' => ['وسام', 'وسيم'], 'إيهاب' => ['فارس']] as $son => $kids) {
                $sid = $cid('y28_29', $son);
                if (!$sid) { $sid = 'y44_' . (++$seq); $add(['id' => $sid, 'parent' => 'y28_29', 'name' => $son, 'branch' => 'يافا']); } else $seq++;
                foreach ($kids as $k) if (!$cid($sid, $k)) $add(['id' => 'y44_' . $seq . '_' . ($norm($k) === 'عمر' ? 'o' : count($M)), 'parent' => $sid, 'name' => $k, 'branch' => 'يافا']);
            }
        }
    }
    if ($v < 45) {
        // 2026-11-29: يوسف، الابن الثاني لإيهاب بن عمر بن أحمد بن حسن
        $i = find_index($M, 'y44_3');
        if ($i >= 0) { $has = false; foreach ($M as $x) if (($x['parent'] ?? '') === 'y44_3' && trim($x['name']) === 'يوسف') $has = true;
            if (!$has) $add(['id' => 'y45_1', 'parent' => 'y44_3', 'name' => 'يوسف', 'branch' => 'يافا']); }
    }
    if ($v < 46) {
        // 2026-11-29: فرع سالم بن محمد قدادة (أخو علي ومصطفى)، من صور الشجرة اللي بعتها الوالد
        $norm = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $cid = function (string $parent, string $name) use (&$M, $norm) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $norm($x['name']) === $norm($name)) return $x['id'];
            return null;
        };
        $seq = 0;
        $build = function (string $parent, array $spec) use (&$build, &$seq, $cid, $add) {
            foreach ($spec as $k => $v) {
                $name = is_int($k) ? $v : $k;
                $id = $cid($parent, $name);
                if (!$id) { $id = 'y46_' . (++$seq); $add(['id' => $id, 'parent' => $parent, 'name' => $name, 'branch' => 'يافا']); }
                if (!is_int($k) && is_array($v)) $build($id, $v);
            }
        };
        if (find_index($M, 'm1') >= 0) {
            $build('m1', ['سالم' => ['عبدالله' => [
                'عبدالقادر' => ['هشام' => ['يزن'], 'بسام' => ['أحمد', 'ريان', 'كرم'], 'حسن' => ['حمزة', 'أسامة'], 'محمد' => ['زيد', 'هيثم']],
                'محمد' => [
                    'عبدالله' => ['محمد', 'فهد' => ['عبدالله'], 'مازن' => ['محمد'], 'محمد مصطفى'],
                    'محمود' => ['محمد' => ['محمود', 'يوسف'], 'فارس' => ['كريم'], 'ماجد' => ['علي'], 'هاشم'],
                    'أحمد' => ['زيد', 'محمد'],
                    'معين' => ['نزار' => ['معين'], 'زياد', 'محمد'],
                ],
                'فراج',
                'ياسين' => ['فيصل' => ['ياسين', 'محمد', 'آدم'], 'أمين' => ['إياد', 'محمد', 'ريان', 'ليو', 'ليام'], 'رائد' => ['جاد'], 'رامي'],
            ]]]);
        }
    }
    if ($v < 47) {
        // 2026-11-29: ابن عبدالله بن سالم اسمه فراج وليس فرج
        foreach ($M as $i => $x) if (($x['parent'] ?? '') !== '' && trim($x['name']) === 'فرج') {
            $p = find_index($M, $x['parent']);
            if ($p >= 0 && trim($M[$p]['name']) === 'عبدالله' && ($g = find_index($M, $M[$p]['parent'] ?? '')) >= 0 && trim($M[$g]['name']) === 'سالم') $M[$i]['name'] = 'فراج';
        }
    }
    if ($v < 48) {
        // 2026-11-29: photo of سليم بن غطاس (g3), sent by the family
        $i = find_index($M, 'g3');
        if ($i >= 0) { $M[$i]['photo'] = 'assets/img/salim-ghattas.webp'; $M[$i]['featured'] = true;
            if (empty($M[$i]['note'])) $M[$i]['note'] = 'سليم غطاس محمد قدادة، من فرع مصطفى في غزة.'; }
    }
    if ($v < 50) {
        // 2026-11-29: suit portrait = الحاج مصطفى غطاس (m30); elderly photo = سليم غطاس (g3)
        $i = find_index($M, 'm30');
        if ($i >= 0) $M[$i]['photo'] = 'assets/img/mustafa-ghattas-hd.webp';
        $i = find_index($M, 'g3');
        if ($i >= 0) { $M[$i]['photo'] = 'assets/img/salim-ghattas-2.webp'; $M[$i]['featured'] = true; }
    }
    if ($v < 51) {
        // 2026-11-29: تصحيحات الوالد لفرع سالم + صورة المرحوم محمد بن عبدالله بن سالم
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى'], ['ا', 'ا', 'ا', 'ه', 'ي'], trim((string)$x));
        $path = function (array $names) use (&$M, $nz) {
            $p = 'm1';
            foreach ($names as $n) { $f = null;
                foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) { $f = $x['id']; break; }
                if (!$f) return -1; $p = $f; }
            return find_index($M, $p);
        };
        $base = ['سالم', 'عبدالله'];
        if (($i = $path(array_merge($base, ['محمد']))) >= 0) {
            $M[$i]['photo'] = 'assets/img/mohammed-abdallah-salem.webp'; $M[$i]['featured'] = true;
            $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true;
        }
        foreach ([
            [['ياسين', 'فيصل'], 'نضال'],
            [['محمد', 'محمود', 'ماجد'], 'ماهر'],
            [['محمد', 'عبدالله', 'فهد'], 'منذر'],
            [['محمد', 'عبدالله', 'محمد مصطفى'], 'مصطفى'],
        ] as [$p, $new]) if (($i = $path(array_merge($base, $p))) >= 0) $M[$i]['name'] = $new;
    }
    if ($v < 52) {
        // 2026-11-29: فرع عبد السلام بن محمد قدادة (الابن الرابع)، من رسائل الوالد: خليل بن محمود بن عبدالسلام وأولاده
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $kid = function (string $parent, string $name) use (&$M, $nz) {
            foreach ($M as $x) if (($x['parent'] ?? '') === $parent && $nz($x['name']) === $nz($name)) return $x['id'];
            return null;
        };
        $seq = 0;
        $grow = function (string $parent, array $spec) use (&$grow, &$seq, $kid, $add) {
            foreach ($spec as $k => $v) {
                $name = is_int($k) ? $v : $k;
                $id = $kid($parent, $name);
                if (!$id) { $id = 'y52_' . (++$seq); $add(['id' => $id, 'parent' => $parent, 'name' => $name]); }
                if (!is_int($k) && is_array($v)) $grow($id, $v);
            }
        };
        if (find_index($M, 'm1') >= 0) $grow('m1', ['عبدالسلام' => ['محمود' => ['خليل' => [
            'إبراهيم' => ['خليل', 'سعد'],
            'محمد' => ['أحمد', 'رأفت', 'علاء', 'خليل', 'محمود'],
            'خضر' => ['محمد'],
        ]]]]);
    }
    if ($v < 53) {
        // 2026-11-29: شهم وليس هيثم، ابن محمد بن عبدالقادر بن عبدالله بن سالم
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $p = 'm1'; $ok = true;
        foreach (['سالم', 'عبدالله', 'عبدالقادر', 'محمد', 'هيثم'] as $n) { $f = null;
            foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) { $f = $x['id']; break; }
            if (!$f) { $ok = false; break; } $p = $f; }
        if ($ok && ($i = find_index($M, $p)) >= 0) $M[$i]['name'] = 'شهم';
    }
    if ($v < 54) {
        // 2026-11-29: صورة المرحوم عبدالله بن محمد بن عبدالله بن سالم
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $p = 'm1'; $ok = true;
        foreach (['سالم', 'عبدالله', 'محمد', 'عبدالله'] as $n) { $f = null;
            foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) { $f = $x['id']; break; }
            if (!$f) { $ok = false; break; } $p = $f; }
        if ($ok && ($i = find_index($M, $p)) >= 0) {
            $M[$i]['photo'] = 'assets/img/abdallah-mohammed-salem.webp'; $M[$i]['featured'] = true;
            $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true;
        }
    }
    if ($v < 55) {
        // 2026-11-30: بنات نضال بن تيسير بن مصطفى غطاس: تالا، تاليا، تيا
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $nd = null;
        foreach ($M as $x) if (($x['parent'] ?? '') === 'm33' && $nz($x['name']) === $nz('نضال')) { $nd = $x['id']; break; }
        if ($nd) foreach (['تالا', 'تاليا', 'تيا'] as $k => $n) {
            $has = false;
            foreach ($M as $x) if (($x['parent'] ?? '') === $nd && $nz($x['name']) === $nz($n)) { $has = true; break; }
            if (!$has) $add(['id' => 'y55_' . ($k + 1), 'parent' => $nd, 'name' => $n, 'gender' => 'f']);
        }
    }
    if ($v < 56) {
        // 2026-11-30: بنات تحسين بن مصطفى غطاس: صابرين، مريم، ياسمين
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        foreach (['صابرين', 'مريم', 'ياسمين'] as $k => $n) {
            $has = false;
            foreach ($M as $x) if (($x['parent'] ?? '') === 'm35' && $nz($x['name']) === $nz($n)) { $has = true; break; }
            if (!$has) $add(['id' => 'y56_' . ($k + 1), 'parent' => 'm35', 'name' => $n, 'gender' => 'f']);
        }
    }
    if ($v < 57) {
        // 2026-11-30: بنات أمين بن مصطفى غطاس: يارا، أميرة، دانا، سجى
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        foreach (['يارا', 'أميرة', 'دانا', 'سجى'] as $k => $n) {
            $has = false;
            foreach ($M as $x) if (($x['parent'] ?? '') === 'm34' && $nz($x['name']) === $nz($n)) { $has = true; break; }
            if (!$has) $add(['id' => 'y57_' . ($k + 1), 'parent' => 'm34', 'name' => $n, 'gender' => 'f']);
        }
    }
    if ($v < 58) {
        // 2026-11-30: أحمد بن جمال، محمد بن مصطفى، محمد بن حكيم (أبناء أحمد بن غطاس)
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        if ($ga = $find('m14', 'أحمد')) {
            $k = 0;
            foreach ([['جمال', 'أحمد'], ['مصطفى', 'محمد'], ['حكيم', 'محمد']] as [$f, $n]) {
                $k++;
                if (($fid = $find($ga, $f)) && !$find($fid, $n)) $add(['id' => 'y58_' . $k, 'parent' => $fid, 'name' => $n]);
            }
        }
    }
    if ($v < 59) {
        // 2026-11-30: صورة المرحوم ياسين بن عبدالله بن سالم
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $p = 'm1'; $ok = true;
        foreach (['سالم', 'عبدالله', 'ياسين'] as $n) { $f = null;
            foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) { $f = $x['id']; break; }
            if (!$f) { $ok = false; break; } $p = $f; }
        if ($ok && ($i = find_index($M, $p)) >= 0) {
            $M[$i]['photo'] = 'assets/img/yassin-abdallah-salem.webp'; $M[$i]['featured'] = true;
            $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true;
        }
    }
    if ($v < 60) {
        // 2026-11-30: ابن حكيم بن أحمد بن غطاس اسمه مصطفى (مش محمد)، وأخوه أحمد
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        if (($ga = $find('m14', 'أحمد')) && ($hk = $find($ga, 'حكيم'))) {
            if (!$find($hk, 'مصطفى') && ($mid = $find($hk, 'محمد')) && ($i = find_index($M, $mid)) >= 0) $M[$i]['name'] = 'مصطفى';
            if (!$find($hk, 'أحمد')) $add(['id' => 'y60_1', 'parent' => $hk, 'name' => 'أحمد']);
        }
    }
    if ($v < 61) {
        // 2026-11-30: جمال بن أحمد بن جمال، وأحمد وعمرو أبناء سمير (أبناء أحمد بن غطاس)
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        if ($ga = $find('m14', 'أحمد')) {
            if (($jm = $find($ga, 'جمال')) && ($ah = $find($jm, 'أحمد')) && !$find($ah, 'جمال')) $add(['id' => 'y61_1', 'parent' => $ah, 'name' => 'جمال']);
            if ($sm = $find($ga, 'سمير')) {
                if (!$find($sm, 'أحمد')) $add(['id' => 'y61_2', 'parent' => $sm, 'name' => 'أحمد']);
                if (!$find($sm, 'عمرو')) $add(['id' => 'y61_3', 'parent' => $sm, 'name' => 'عمرو']);
            }
        }
    }
    if ($v < 62) {
        // 2026-11-30: محمد بن حسام بن أحمد بن غطاس
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        if (($ga = $find('m14', 'أحمد')) && ($hs = $find($ga, 'حسام')) && !$find($hs, 'محمد')) $add(['id' => 'y62_1', 'parent' => $hs, 'name' => 'محمد']);
    }
    if ($v < 63) {
        // 2026-11-30: يمنى بنت جلال بن تيسير؛ هبة بنت سمير بن مصطفى؛ سالي وسارة بنات محمد بن مصطفى (مصطفى بن غطاس)
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        if ($ms = $find('m14', 'مصطفى')) {
            $k = 0;
            foreach ([[['تيسير', 'جلال'], ['يمنى']], [['سمير'], ['هبة']], [['محمد'], ['سالي', 'سارة']]] as [$path, $girls]) {
                $p = $ms; foreach ($path as $n) { $p = $p ? $find($p, $n) : null; }
                foreach ($girls as $g) { $k++; if ($p && !$find($p, $g)) $add(['id' => 'y63_' . $k, 'parent' => $p, 'name' => $g, 'gender' => 'f']); }
            }
        }
    }
    if ($v < 64) {
        // 2026-12-01: أسماء ونور وفرح بنات نبيل بن مصطفى بن غطاس
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        if (($ms = $find('m14', 'مصطفى')) && ($nb = $find($ms, 'نبيل'))) {
            foreach (['أسماء', 'نور', 'فرح'] as $k => $g) if (!$find($nb, $g)) $add(['id' => 'y64_' . ($k + 1), 'parent' => $nb, 'name' => $g, 'gender' => 'f']);
        }
    }
    if ($v < 65) {
        // 2026-12-01: صورة المرحوم مصطفى بن علي بن محمد بن علي
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        $i = find_index($M, 'y38_17');
        if ($i < 0) { $p = 'm1'; foreach (['علي', 'محمد', 'علي', 'مصطفى'] as $n) { $p = $p ? $find($p, $n) : null; } if ($p) $i = find_index($M, $p); }
        if ($i >= 0 && $nz($M[$i]['name']) === $nz('مصطفى')) {
            $M[$i]['photo'] = 'assets/img/mustafa-ali-mohammed.webp'; $M[$i]['featured'] = true;
            $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true;
        }
    }
    if ($v < 66) {
        // 2026-12-01: نسل حسين بن محمد بن علي (فرع يافا) من ورقة الحاج تيسير
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        $hs = find_index($M, 'y38_14') >= 0 ? 'y38_14' : null;
        if (!$hs && ($a = $find('m1', 'علي')) && ($b = $find($a, 'محمد'))) $hs = $find($b, 'حسين');
        $tree = ['عيد' => [], 'محمود' => [], 'محمد قاسم' => [
            'إبراهيم' => ['محمد' => ['إبراهيم' => [], 'يوسف' => [], 'جواد' => []], 'خالد' => []],
            'إسماعيل' => ['أحمد' => ['إسماعيل' => [], 'محمد' => []], 'محمود' => [], 'نبيل' => []],
            'أسعد' => ['بهاء' => ['أسعد' => [], 'ياسين' => []], 'علاء الدين' => [], 'عبد الرحمن' => [], 'باسل' => []],
            'يعقوب' => ['يوسف' => [], 'عبد ربه' => []],
            'زياد' => ['محمد' => [], 'قيس' => [], 'أمين' => [], 'سيف' => []],
            'زكريا' => ['يحيى' => []],
        ]];
        $k = 0;
        $walk = function ($p, $kids) use (&$walk, &$k, $find, $add) {
            foreach ($kids as $n => $sub) {
                $k++;
                $id = $find($p, $n);
                if (!$id) { $id = 'y66_' . $k; $add(['id' => $id, 'parent' => $p, 'name' => $n, 'branch' => 'يافا']); }
                $walk($id, $sub);
            }
        };
        if ($hs) $walk($hs, $tree);
    }
    if ($v < 67) {
        // 2026-12-01: تصحيح: إسحق بن محمد قاسم (مش أسعد)، وابن بهاء إسحق (مش أسعد)
        foreach (['y66_16', 'y66_18'] as $id) if (($i = find_index($M, $id)) >= 0 && $M[$i]['name'] === 'أسعد') $M[$i]['name'] = 'إسحق';
    }
    if ($v < 68) {
        // 2026-12-01: تصحيح: عبدالله بن يعقوب (مش عبد ربه)
        if (($i = find_index($M, 'y66_25')) >= 0 && $M[$i]['name'] === 'عبد ربه') $M[$i]['name'] = 'عبدالله';
    }
    if ($v < 69) {
        // 2026-12-02: نسل عبد الرحمن بن حسين (فرع يافا) من ورقة الحاج تيسير + صورتا المرحومين محمود وعبد الرحمن ابني حسين
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        $hs = find_index($M, 'y38_14') >= 0 ? 'y38_14' : null;
        if ($hs) {
            if (($i = find_index($M, 'y66_2')) >= 0) { $M[$i]['photo'] = 'assets/img/mahmoud-hussein.webp'; $M[$i]['featured'] = true; $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true; }
            $tree = ['عبد الرحمن' => [
                'حسين' => [],
                'حسين ' => ['عبد الكريم' => ['أنريكي' => []], 'نادر' => []],
                'محمد' => ['علي' => ['محمد' => []], 'عثمان' => ['يحيى' => [], 'محمود' => [], 'يوسف' => []], 'مروان' => ['إدريس' => []], 'جعفر' => ['عبد المجيد' => []], 'قيس' => []],
                'عثمان' => [],
                'يحيى' => ['وائل' => ['أوس' => [], 'آدم' => [], 'عمر' => [], 'ورد' => []], 'لؤي' => ['بلال' => [], 'سعد' => [], 'حسين' => []], 'أحمد' => [], 'مؤيد' => ['يحيى' => [], 'تيسير' => []], 'صخر' => [], 'عبد الرحمن' => []],
                'مروان' => [],
                'أنور' => ['فؤاد' => ['جواد' => [], 'محمد' => []], 'محمد' => [], 'عبد الرحمن' => []],
                'عزان' => ['حمزة' => [], 'يوسف' => [], 'زيد' => []],
            ]];
            $k = 0;
            $walk = function ($p, $kids) use (&$walk, &$k, $find, $add) {
                foreach ($kids as $n => $sub) {
                    $k++; $n = trim($n);
                    $id = 'y69_' . $k;
                    $ex = ($n === 'حسين' && $k === 3) ? null : $find($p, $n);
                    if (!$ex) { $ex = $id; $add(['id' => $id, 'parent' => $p, 'name' => $n, 'branch' => 'يافا']); }
                    $walk($ex, $sub);
                }
            };
            $walk($hs, $tree);
            if (($i = find_index($M, 'y69_1')) >= 0) { $M[$i]['photo'] = 'assets/img/abdelrahman-hussein.webp'; $M[$i]['featured'] = true; $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true; }
        }
    }
    if ($v < 70) {
        // 2026-12-02: عيد بن حسين هو نفسه عبد الرحمن بن حسين: حذف عيد، ونقل عبد الرحمن مكانه (الابن الأول)
        $hasKids = false; foreach ($M as $x) if (($x['parent'] ?? '') === 'y66_1') $hasKids = true;
        if (!$hasKids && ($i = find_index($M, 'y66_1')) >= 0) array_splice($M, $i, 1);
        if (($i = find_index($M, 'y69_1')) >= 0 && ($j = find_index($M, 'y66_2')) >= 0 && $i > $j) { $ar = $M[$i]; array_splice($M, $i, 1); array_splice($M, find_index($M, 'y66_2'), 0, [$ar]); }
    }
    if ($v < 71) {
        // 2026-12-02: نسل محمود بن حسين (فرع يافا) من ورقة الحاج تيسير
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $find = function ($p, $n) use (&$M, $nz) { foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) return $x['id']; return null; };
        if (find_index($M, 'y66_2') >= 0) {
            $tree = [
                'أحمد' => ['محمد' => ['هاشم' => [], 'يوسف' => []], 'عبد ربه' => [], 'زيد' => ['إبراهيم' => []]],
                'عبد اللطيف' => ['سلطان' => [], 'غسان' => ['محمد' => []], 'حسان' => []],
                'محمد' => ['حسن' => ['محمد' => [], 'أحمد' => []], 'محمود' => ['كريم' => [], 'هاشم' => []], 'طارق' => ['تميم' => []], 'حمزة' => ['محمد' => []]],
                'صالح' => ['فراس' => ['صالح' => [], 'فارس' => []], 'محمد' => ['فهد' => [], 'عمار' => [], 'شهم' => []], 'أحمد' => ['سند' => [], 'هاشم' => [], 'راشد' => []]],
                'وليد' => ['بشار' => [], 'أحمد' => [], 'محمد' => []],
                'توفيق' => ['محمد' => [], 'معاوية' => [], 'عبد العزيز' => [], 'بلال' => []],
                'عمر' => ['أوس' => [], 'مصعب' => ['ماجد' => [], 'آدم' => []], 'عبد الرحمن' => ['أحمد' => [], 'عمر' => []], 'عبادة' => ['كريم' => [], 'كنان' => []]],
                'فضل' => ['أسامة' => []],
            ];
            $k = 0;
            $walk = function ($p, $kids) use (&$walk, &$k, $find, $add) {
                foreach ($kids as $n => $sub) {
                    $k++;
                    $id = $find($p, $n);
                    if (!$id) { $id = 'y71_' . $k; $add(['id' => $id, 'parent' => $p, 'name' => $n, 'branch' => 'يافا']); }
                    $walk($id, $sub);
                }
            };
            $walk('y66_2', $tree);
        }
    }
    if ($v < 72) {
        // 2026-12-02: تصحيحات أولاد عبد الرحمن (أبو حسين): صبحي بن عثمان (مش يحيى)، أيسر بن مؤيد (مش تيسير)، عزات (مش عزان) وابنه عبد الرحمن (مش حمزة)
        foreach (['y69_11' => ['يحيى', 'صبحي'], 'y69_33' => ['تيسير', 'أيسر'], 'y69_43' => ['عزان', 'عزات'], 'y69_44' => ['حمزة', 'عبد الرحمن']] as $id => [$old, $new])
            if (($i = find_index($M, $id)) >= 0 && $M[$i]['name'] === $old) $M[$i]['name'] = $new;
    }
    if ($v < 73) {
        // 2026-12-02: تصحيحات نسل محمود (أبو أحمد): عبدالله بن أحمد (مش عبد ربه)، إبراهيم الأب وزيد ابنه، تيم بن طارق (مش تميم)، غمار بن محمد بن صالح (مش عمار)، أمير بن عبد الرحمن بن عمر (مش أحمد)
        foreach (['y71_5' => ['عبد ربه', 'عبدالله'], 'y71_6' => ['زيد', 'إبراهيم'], 'y71_7' => ['إبراهيم', 'زيد'], 'y71_21' => ['تميم', 'تيم'], 'y71_30' => ['عمار', 'غمار'], 'y71_51' => ['أحمد', 'أمير']] as $id => [$old, $new])
            if (($i = find_index($M, $id)) >= 0 && $M[$i]['name'] === $old) $M[$i]['name'] = $new;
    }
    if ($v < 74) {
        // 2026-12-03: صورة المرحوم يوسف سعيد أحمد قدادة (أرسلها الوالد)
        if (($i = find_index($M, 'y34_13')) >= 0) { $M[$i]['photo'] = 'assets/img/yousef-saeed.webp'; $M[$i]['featured'] = true; $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true; }
    }
    if ($v < 75) {
        // 2026-12-03: ماجدة بنت الحاج مصطفى غطاس، بعد محمد (طلب الوالد)
        if (($i = find_index($M, 'm36')) >= 0) $add(['id' => 'y75_1', 'parent' => 'm30', 'name' => 'ماجدة', 'gender' => 'f', 'branch' => $M[$i]['branch'] ?? 'غزة'], 'm36');
    }
    if ($v < 76) {
        // 2026-12-03 (طلب الوالد): المرحوم حسين بن محمد بن علي له ولدان توفاهما الله صغارًا: عوض وطه؛ وحمزة بن لؤي بن يحيى بن عبد الرحمن
        if (($i = find_index($M, 'y38_14')) >= 0) {
            $br = $M[$i]['branch'] ?? 'يافا';
            $M[$i]['deceased'] = true; if (empty($M[$i]['title'])) $M[$i]['title'] = 'المرحوم';
            $add(['id' => 'y76_1', 'parent' => 'y38_14', 'name' => 'عوض', 'branch' => $br, 'deceased' => true, 'title' => 'المرحوم'], 'y71_57');
            $add(['id' => 'y76_2', 'parent' => 'y38_14', 'name' => 'طه', 'branch' => $br, 'deceased' => true, 'title' => 'المرحوم'], 'y76_1');
        }
        if (($i = find_index($M, 'y69_26')) >= 0) $add(['id' => 'y76_3', 'parent' => 'y69_26', 'name' => 'حمزة', 'branch' => $M[$i]['branch'] ?? 'يافا'], 'y69_29');
    }
    if ($v < 77) {
        // 2026-12-04 (طلب الوالد): ترتيب الأبناء كان معكوسًا. أبناء رجب بن نايف: نايف، رضوان، محمد، عمرو؛ وأبناء نايف بن رجب: رجب ثم آدم
        $reorder = function (array $ids) use (&$M) {
            $pos = [];
            foreach ($ids as $id) { $i = find_index($M, $id); if ($i < 0) return; $pos[] = $i; }
            $rows = array_map(fn($i) => $M[$i], array_map(fn($id) => find_index($M, $id), $ids));
            sort($pos);
            foreach ($pos as $k => $p) $M[$p] = $rows[$k];
        };
        $reorder(['y28_40', 'y28_39', 'y28_38', 'y28_37']);
        $reorder(['y28_42', 'y28_41']);
    }
    if ($v < 78) {
        // 2026-12-04: صورة المرحوم محمد قاسم حسين قدادة (أرسلها الوالد)
        if (($i = find_index($M, 'y66_3')) >= 0) { $M[$i]['photo'] = 'assets/img/mohammed-qasem-hussein.webp'; $M[$i]['featured'] = true; $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true; }
    }
    if ($v < 79) {
        // 2026-12-04 (طلب الوالد): حذف ملاحظة عمران (الشهادة وحي العجمي) كلها
        if (($i = find_index($M, 'm7')) >= 0) unset($M[$i]['note']);
    }
    if ($v < 80) {
        // 2026-12-04 (طلب الوالد): أبناء موسى بن علي: معاذ الأخ الأكبر ثم طارق
        $a = find_index($M, 'm6'); $b = find_index($M, 'y28_31');
        if ($a >= 0 && $b >= 0 && $a > $b) { $tmp = $M[$a]; $M[$a] = $M[$b]; $M[$b] = $tmp; }
    }
    if ($v < 81) {
        // 2026-12-04 (طلب الوالد): سراج بن محمد بن إبراهيم بن محمد قاسم بن حسين، بعد إخوته
        if (($i = find_index($M, 'y66_5')) >= 0) $add(['id' => 'y81_1', 'parent' => 'y66_5', 'name' => 'سراج', 'branch' => $M[$i]['branch'] ?? 'يافا'], 'y66_8');
    }
    if ($v < 82) {
        // 2026-12-04 (طلب الوالد): حذف أسماء البنات من الموقع (الشجرة للذكور فقط)
        $hasKid = []; foreach ($M as $x) if (!empty($x['parent'])) $hasKid[$x['parent']] = true;
        $M = array_values(array_filter($M, fn($x) => !((($x['gender'] ?? 'm') === 'f') && empty($hasKid[$x['id']]))));
    }
    if ($v < 83) {
        // 2026-12-04 (طلب الوالد): كل صاحب صورة ما فيه كلمة المرحوم يصير «الحاج المرحوم»
        foreach ($M as &$x) {
            if (!empty($x['photo']) && strpos((string)($x['title'] ?? ''), 'المرحوم') === false) { $x['title'] = 'الحاج المرحوم'; $x['deceased'] = true; }
        }
        unset($x);
    }
    if ($v < 84) {
        // 2026-12-05 (طلب الوالد): رجوع أسماء البنات في فرع الحاج مصطفى غطاس فقط (ماجدة + بنات نبيل، سمير، أمين، تحسين، محمد، نضال، جلال)
        $add(array (
  'id' => 'y75_1',
  'parent' => 'm30',
  'name' => 'ماجدة',
  'gender' => 'f',
  'branch' => 'غزة',
  'status' => 'confirmed',
), 'm36');
        $add(array (
  'id' => 'y55_1',
  'parent' => 'n33x2',
  'name' => 'تالا',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y52_14');
        $add(array (
  'id' => 'y55_2',
  'parent' => 'n33x2',
  'name' => 'تاليا',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y55_1');
        $add(array (
  'id' => 'y55_3',
  'parent' => 'n33x2',
  'name' => 'تيا',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y55_2');
        $add(array (
  'id' => 'y56_1',
  'parent' => 'm35',
  'name' => 'صابرين',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y55_3');
        $add(array (
  'id' => 'y56_2',
  'parent' => 'm35',
  'name' => 'مريم',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y56_1');
        $add(array (
  'id' => 'y56_3',
  'parent' => 'm35',
  'name' => 'ياسمين',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y56_2');
        $add(array (
  'id' => 'y57_1',
  'parent' => 'm34',
  'name' => 'يارا',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y56_3');
        $add(array (
  'id' => 'y57_2',
  'parent' => 'm34',
  'name' => 'أميرة',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y57_1');
        $add(array (
  'id' => 'y57_3',
  'parent' => 'm34',
  'name' => 'دانا',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y57_2');
        $add(array (
  'id' => 'y57_4',
  'parent' => 'm34',
  'name' => 'سجى',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y57_3');
        $add(array (
  'id' => 'y63_1',
  'parent' => 'n33x1',
  'name' => 'يمنى',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y62_1');
        $add(array (
  'id' => 'y63_2',
  'parent' => 'm37',
  'name' => 'هبة',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y63_1');
        $add(array (
  'id' => 'y63_3',
  'parent' => 'm36',
  'name' => 'سالي',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y63_2');
        $add(array (
  'id' => 'y63_4',
  'parent' => 'm36',
  'name' => 'سارة',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y63_3');
        $add(array (
  'id' => 'y64_1',
  'parent' => 'm32',
  'name' => 'أسماء',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y63_4');
        $add(array (
  'id' => 'y64_2',
  'parent' => 'm32',
  'name' => 'نور',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y64_1');
        $add(array (
  'id' => 'y64_3',
  'parent' => 'm32',
  'name' => 'فرح',
  'gender' => 'f',
  'status' => 'confirmed',
  'branch' => 'غزة',
), 'y64_2');
    }
    if ($v < 85) {
        // 2026-12-05 (طلب الوالد): حذف أسماء البنات من الموقع مرة ثانية (بتضل بالرسمة فقط)
        $hasKid = []; foreach ($M as $x) if (!empty($x['parent'])) $hasKid[$x['parent']] = true;
        $M = array_values(array_filter($M, fn($x) => !((($x['gender'] ?? 'm') === 'f') && empty($hasKid[$x['id']]))));
    }
    if ($v < 86) {
        // 2026-12-06 (طلب الوالد): صورة الحاج المرحوم إسماعيل سعيد أحمد وابنه المرحوم جمال
        if (($i = find_index($M, 'y34_1')) >= 0) { $M[$i]['photo'] = 'assets/img/ismail-saeed.webp'; $M[$i]['featured'] = true; $M[$i]['title'] = 'الحاج المرحوم'; $M[$i]['deceased'] = true; }
        if (($i = find_index($M, 'y34_3')) >= 0) { $M[$i]['photo'] = 'assets/img/jamal-ismail.webp'; $M[$i]['featured'] = true; $M[$i]['title'] = 'المرحوم'; $M[$i]['deceased'] = true; }
    }
    if ($v < 87) {
        // 2026-12-07 (طلب الوالد): صورة المرحوم الحاج جوهر سعيد أحمد
        if (($i = find_index($M, 'y35_1')) >= 0) { $M[$i]['photo'] = 'assets/img/jawhar-saeed.webp'; $M[$i]['featured'] = true; $M[$i]['title'] = 'الحاج المرحوم'; $M[$i]['deceased'] = true; }
    }
    if ($v < 88) {
        // 2026-12-07 (تصحيح الوالد): صورة الكنزة الزرقا هي للحاج إسماعيل؛ صورة جوهر الصحيحة = الصورة القديمة بالبدلة (ملف جديد عشان الكاش)
        if (($i = find_index($M, 'y35_1')) >= 0) { $M[$i]['photo'] = 'assets/img/jawhar-saeed-2.webp'; $M[$i]['featured'] = true; $M[$i]['title'] = 'الحاج المرحوم'; $M[$i]['deceased'] = true; }
    }
    if ($v < 89) {
        // 2026-12-07 (طلب الوالد): ترتيب أبناء سعيد بن أحمد: جوهر، يوسف، إسماعيل، رمضان
        $want = ['y35_1' => 0]; $nm = ['يوسف' => 1, 'إسماعيل' => 2, 'رمضان' => 3];
        $slots = []; $rows = [];
        foreach ($M as $i => $x) if (($x['parent'] ?? '') === 'y30s') { $slots[] = $i; $rows[] = $x; }
        $rank = function ($x) use ($want, $nm) { return $want[$x['id']] ?? ($nm[str_replace(['أ','إ'], ['ا','ا'], $x['name'])] ?? $nm[$x['name']] ?? 9); };
        usort($rows, fn($a, $b) => $rank($a) <=> $rank($b));
        foreach ($slots as $k => $i) $M[$i] = $rows[$k];
    }
    if ($v < 90) {
        // 2026-12-07 (طلب الوالد): الابن الرابع لمصطفى بن محمد (غزة): حسن الجخيم وأبناؤه وأحفاده
        $seq = 0;
        $grow = function (string $parent, array $spec) use (&$grow, &$seq, $add) {
            foreach ($spec as $k => $v) {
                $name = is_int($k) ? $v : $k;
                $id = 'j90_' . (++$seq);
                $add(['id' => $id, 'parent' => $parent, 'name' => $name, 'branch' => 'غزة', 'place' => 'غزة']);
                if (!is_int($k) && is_array($v)) $grow($id, $v);
            }
        };
        if (find_index($M, 'm10') >= 0) $grow('m10', [
            'حسن الجخيم' => [
                'أحمد',
                'مصطفى' => [
                    'أحمد' => [
                        'خالد' => [
                            'أحمد' => ['خالد', 'يوسف', 'عيسى'],
                            'وليد',
                            'محمود' => ['أحمد', 'محمد', 'زيد'],
                            'سعد' => ['وليد'],
                        ],
                        'إبراهيم' => [
                            'خليل' => ['إبراهيم', 'محمد'],
                            'زياد' => ['طارق', 'أحمد', 'زيد'],
                            'عماد' => ['عماد', 'علاء', 'أيمن'],
                            'فؤاد' => ['شادي', 'رامي', 'عمر'],
                        ],
                    ],
                    'حسن' => [
                        'مصطفى',
                        'خميس' => [
                            'حسن' => ['خميس', 'علي', 'بكر'],
                            'مصطفى' => ['ليث', 'عبد الرحمن'],
                            'محمد' => ['عزيز', 'وسيم', 'وسام'],
                            'خلدون' => ['خلدون', 'زيد'],
                        ],
                    ],
                ],
            ],
        ]);
    }
    if ($v < 91) {
        // 2026-12-07 (تصحيح الوالد): عماد إبراهيم أبناؤه علاء وأيمن فقط؛ خلدون خميس ابنه زيد فقط
        $M = array_values(array_filter($M, fn($x) => !in_array($x['id'] ?? '', ['j90_26', 'j90_48'], true)));
    }
    if ($v < 92) {
        // 2026-12-07 (طلب الوالد): صور فرع حسن الجخيم + فادي بدل شادي
        $ph = ['j90_5' => 'khalid-ahmad-jakhim', 'j90_17' => 'ibrahim-ahmad-jakhim', 'j90_35' => 'khamis-hassan-jakhim'];
        foreach ($ph as $id => $f) if (($i = find_index($M, $id)) >= 0) { $M[$i]['photo'] = "assets/img/$f.webp"; $M[$i]['featured'] = true; $M[$i]['title'] = 'الحاج المرحوم'; $M[$i]['deceased'] = true; }
        if (($i = find_index($M, 'j90_30')) >= 0 && $M[$i]['name'] === 'شادي') $M[$i]['name'] = 'فادي';
    }
    if ($v < 93) {
        // 2026-12-09 (طلب الوالد): أحفاد أبناء الحج سعيد بن محمد مصطفى (m15)
        $norm = fn(string $x) => str_replace(['أ', 'إ', 'آ', ' '], ['ا', 'ا', 'ا', ''], trim($x));
        $seq = 0;
        $child = function (string $parent, string $name) use (&$M, &$seq, $add, $norm): string {
            foreach ($M as $m) if (($m['parent'] ?? '') === $parent && $norm($m['name'] ?? '') === $norm($name)) return $m['id'];
            $id = 's93_' . (++$seq);
            $add(['id' => $id, 'parent' => $parent, 'name' => $name, 'branch' => 'غزة', 'place' => 'غزة']);
            return $id;
        };
        $spec = [
            'm17' => ['سعيد' => ['غالب', 'محمد', 'عبد الحي'], 'محمود' => ['نور', 'أحمد']],
            's3' => ['محمد' => ['زهير', 'عبد الرحمن', 'زكي'], 'أحمد' => ['زهير', 'محمود'], 'سميح' => ['عمر'], 'أكرم' => ['محمود']],
            's15h' => ['سعيد' => ['هاني']],
            's5' => ['فاروق' => ['سعد', 'محمد'], 'محمد' => ['سعد', 'علي'], 'جهاد' => ['ورد'], 'سعيد' => ['سعد', 'محمد', 'فاروق'], 'مهند' => ['سند', 'سعد'], 'أنس' => []],
            's7' => ['أحمد' => ['نافذ', 'سعد الدين', 'محمد'], 'منذر' => ['نافذ'], 'سامي' => ['سعد الدين']],
            's8' => ['نائل' => ['ناصر'], 'سعيد' => [], 'سهيل' => []],
            's9' => ['مؤمن' => [], 'يوسف' => []],
        ];
        foreach ($spec as $son => $grand) {
            if (find_index($M, $son) < 0) continue;
            foreach ($grand as $g => $kids) {
                $gid = $child($son, $g);
                if (find_index($M, $gid) < 0) continue;
                foreach ($kids as $k) $child($gid, $k);
            }
        }
    }
    if ($v < 94) {
        // 2026-12-09 (طلب الوالد): حذف البنات نور بنت محمود، ورد بنت جهاد، سند بنت مهند
        $M = array_values(array_filter($M, fn($x) => !in_array($x['id'] ?? '', ['s93_4', 's93_19', 's93_24'], true)));
    }
    if ($v < 95) {
        // 2026-12-09 (تصحيح الوالد): مصطفى الأول ابن الجد محمد قدادة، أبناؤه أحمد ومحمد ومحمود وحسن الجخيم؛
        // ومصطفى الثاني (m10) ابن محمد بن مصطفى الأول، أبناؤه موسى ومحمد وحسين
        if (find_index($M, 'm10') >= 0 && find_index($M, 'k95_m') < 0) {
            $j = find_index($M, 'm10');
            $title = $M[$j]['title'] ?? '';
            array_splice($M, $j, 0, [
                ['id' => 'k95_m', 'parent' => 'm1', 'name' => 'مصطفى', 'title' => $title, 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة', 'place' => 'غزة'],
                ['id' => 'k95_a', 'parent' => 'k95_m', 'name' => 'أحمد', 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة', 'place' => 'غزة'],
                ['id' => 'k95_h', 'parent' => 'k95_m', 'name' => 'محمد', 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة', 'place' => 'غزة'],
                ['id' => 'k95_d', 'parent' => 'k95_m', 'name' => 'محمود', 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة', 'place' => 'غزة'],
            ]);
            $j = find_index($M, 'm10');
            $M[$j]['parent'] = 'k95_h';
            unset($M[$j]['title']);
            if (($i = find_index($M, 'j90_1')) >= 0) $M[$i]['parent'] = 'k95_m';
        }
    }
    if ($v < 96) {
        // 2026-12-10: أبناء خضر بن خليل بن محمود بن عبدالسلام: محمد، زكي، إبراهيم (من رسالة الوالد)
        $nz = fn($x) => str_replace(['أ', 'إ', 'آ', 'ة', 'ى', ' '], ['ا', 'ا', 'ا', 'ه', 'ي', ''], trim((string)$x));
        $p = 'm1'; $ok = true;
        foreach (['عبدالسلام', 'محمود', 'خليل', 'خضر'] as $n) { $f = null;
            foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) { $f = $x['id']; break; }
            if (!$f) { $ok = false; break; } $p = $f; }
        if ($ok) { $q = 0;
            foreach (['محمد', 'زكي', 'إبراهيم'] as $n) { $has = false;
                foreach ($M as $x) if (($x['parent'] ?? '') === $p && $nz($x['name']) === $nz($n)) { $has = true; break; }
                if (!$has) $add(['id' => 'z96_' . (++$q), 'parent' => $p, 'name' => $n]); }
        }
    }
    if ($v < 97) {
        // 2026-12-10: بهاء بن خليل بن غطاس → بهاء الدين (طلب محمد)
        foreach ($M as $i => $x) if (($x['parent'] ?? '') === 'g5' && trim((string)$x['name']) === 'بهاء') { $M[$i]['name'] = 'بهاء الدين'; break; }
    }
    if ($v < 98) {
        // 2026-12-11 (طلب الوالد): أبناء وأحفاد «عبدالسلام» (y52_1 → محمود y52_2) ينقلون تحت محمود بن مصطفى فرع غزة (k95_d)،
        // وتحذف عقدتا عبدالسلام ومحمود المكرّرتان. وكلمة «المرحوم» لأحمد ومحمود ابنَي غطاس.
        foreach ($M as $i => $x) {
            if (($x['parent'] ?? '') === 'y52_2') $M[$i]['parent'] = 'k95_d';
            if (in_array($x['id'] ?? '', ['g1', 'g2'], true) && empty($x['title'])) $M[$i]['title'] = 'المرحوم';
        }
        $M = array_values(array_filter($M, fn($x) => !in_array($x['id'] ?? '', ['y52_1', 'y52_2'], true)));
    }
    if ($v < 99) {
        // 2026-12-11 (تصحيح الوالد): محمود بن مصطفى (k95_d) → عبدالسلام → محمود → سعد الدين وخليل (y52_3) وأولاد خليل وأحفاده
        $has = fn($id) => (bool)array_filter($M, fn($x) => ($x['id'] ?? '') === $id);
        if (!$has('y99_1')) $M[] = ['id' => 'y99_1', 'parent' => 'k95_d', 'name' => 'عبدالسلام', 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة'];
        if (!$has('y99_2')) $M[] = ['id' => 'y99_2', 'parent' => 'y99_1', 'name' => 'محمود', 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة'];
        if (!$has('y99_3')) $M[] = ['id' => 'y99_3', 'parent' => 'y99_2', 'name' => 'سعد الدين', 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة'];
        foreach ($M as $i => $x) if (($x['id'] ?? '') === 'y52_3') $M[$i]['parent'] = 'y99_2';
    }
    if ($v < 100) {
        // 2026-12-12 (طلب الوالد): أبناء أحفاد محمد بن خليل بن محمود بن عبدالسلام
        $add = ['y52_8' => ['محمد', 'عبدالسلام'], 'y52_9' => ['يوسف', 'ريان', 'أحمد'], 'y52_10' => ['محمد', 'عمر', 'خالد', 'إبراهيم'], 'y52_11' => ['إبراهيم'], 'y52_12' => ['يزن']];
        foreach ($add as $par => $names) foreach ($names as $k => $nm) {
            $exists = false; foreach ($M as $x) if (($x['parent'] ?? '') === $par && trim((string)$x['name']) === $nm) { $exists = true; break; }
            if (!$exists) $M[] = ['id' => 'z100_' . $par . '_' . ($k + 1), 'parent' => $par, 'name' => $nm, 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة'];
        }
    }
    if ($v < 101) {
        // 2026-12-12 (طلب الوالد): يوسف بن أمجد بن وليد بن صبحي
        $exists = false; foreach ($M as $x) if (($x['parent'] ?? '') === 'y28_7' && trim((string)$x['name']) === 'يوسف') { $exists = true; break; }
        if (!$exists) { $br = ''; foreach ($M as $x) if (($x['id'] ?? '') === 'y28_7') { $br = $x['branch'] ?? ''; break; }
            $M[] = ['id' => 'z101_1', 'parent' => 'y28_7', 'name' => 'يوسف', 'gender' => 'm', 'status' => 'confirmed', 'branch' => $br]; }
    }
    if ($v < 102) {
        // 2026-12-12 (طلب الوالد): أبناء إبراهيم بن محمود بن غطاس (g3x1): أنس، محمد، سعيد.
        // أحفاده (أبناء محمد: إبراهيم، عبد الرحمن، خالد / أبناء سعيد: إبراهيم، أحمد، يوسف) كانوا تحت أبناء إبراهيم حلمي، فنُقلوا هنا.
        $has = function ($id) use (&$M) { foreach ($M as $x) if (($x['id'] ?? '') === $id) return true; return false; };
        if ($has('g3x1')) {
            foreach ([['z102_1', 'أنس'], ['z102_2', 'محمد'], ['z102_3', 'سعيد']] as [$id, $n])
                if (!$has($id)) $M[] = ['id' => $id, 'parent' => 'g3x1', 'name' => $n, 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة'];
            $kids = ['z102_2' => [['h21x1', 'إبراهيم'], ['h21x2', 'عبد الرحمن'], ['h21x3', 'خالد']],
                     'z102_3' => [['h22x1', 'إبراهيم'], ['h22x2', 'أحمد'], ['h22x3', 'يوسف']]];
            foreach ($kids as $par => $list) foreach ($list as $k => [$oid, $n]) {
                $moved = false;
                foreach ($M as &$x) if (($x['id'] ?? '') === $oid) { $x['parent'] = $par; $moved = true; } unset($x);
                if (!$moved) { $nid = $par . '_' . ($k + 1); if (!$has($nid)) $M[] = ['id' => $nid, 'parent' => $par, 'name' => $n, 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة']; }
            }
        }
    }
    if ($v < 103) {
        // 2026-12-12 (طلب الوالد): لقب «الحاج» لخليل بن غطاس (g5)
        foreach ($M as &$x) if (($x['id'] ?? '') === 'g5') {
            $tt = trim((string)($x['title'] ?? ''));
            if (strpos($tt, 'الحاج') === false) $x['title'] = trim('الحاج ' . $tt);
        } unset($x);
    }
    if ($v < 104) {
        // 2026-12-13 (طلب الوالد): فرع جديد «عبد»، الابن الرابع لمحمد الجد الجامع (بعد مصطفى وعلي وسالم)
        $has = function ($id) use (&$M) { foreach ($M as $x) if (($x['id'] ?? '') === $id) return true; return false; };
        if ($has('m1')) {
            foreach ([['z104_a', 'm1', 'عبد', 'فرع عبد'], ['z104_1', 'z104_a', 'محمد', ''], ['z104_2', 'z104_a', 'حسن', ''],
                      ['z104_3', 'z104_1', 'علي', ''], ['z104_4', 'z104_2', 'خلف', ''], ['z104_5', 'z104_4', 'رضوان', '']] as [$id, $par, $n, $tt]) {
                if ($has($id)) continue;
                $row = ['id' => $id, 'parent' => $par, 'name' => $n, 'gender' => 'm', 'status' => 'confirmed'];
                if ($tt !== '') $row['title'] = $tt;
                $M[] = $row;
            }
        }
    }
    if ($v < 105) {
        // 2026-12-14 (طلب الوالد): سند بن مهند بن سعد بن سعيد (s93_23)، ورد بن جهاد بن سعد بن سعيد (s5x2)
        $has = function ($id) use (&$M) { foreach ($M as $x) if (($x['id'] ?? '') === $id) return true; return false; };
        foreach ([['z105_1', 's93_23', 'سند'], ['z105_2', 's5x2', 'ورد']] as [$id, $par, $n])
            if ($has($par) && !$has($id)) $M[] = ['id' => $id, 'parent' => $par, 'name' => $n, 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'غزة'];
    }
    if ($v < 106) {
        // 2026-12-18 (طلب الوالد): محمد بن عبد الكريم (y28_21)، مالك بن محمود (y28_22)، حاتم ومحمد بن محمد بن أحمد (y28_20)، فرع يافا
        $has = function ($id) use (&$M) { foreach ($M as $x) if (($x['id'] ?? '') === $id) return true; return false; };
        $kid = function ($par, $n) use (&$M) { foreach ($M as $x) if (($x['parent'] ?? '') === $par && trim($x['name'] ?? '') === $n) return true; return false; };
        foreach ([['z106_1', 'y28_21', 'محمد'], ['z106_2', 'y28_22', 'مالك'], ['z106_3', 'y28_20', 'حاتم'], ['z106_4', 'y28_20', 'محمد']] as [$id, $par, $n])
            if ($has($par) && !$has($id) && !$kid($par, $n)) $M[] = ['id' => $id, 'parent' => $par, 'name' => $n, 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'يافا'];
    }
    if ($v < 107) {
        // 2026-12-18 (طلب الوالد): حسن بن علي (y38_26) → صالح → حسين → صلاح (وأبناؤه وأحفاده) + صالح (وأبناؤه)، فرع يافا
        $has = function ($id) use (&$M) { foreach ($M as $x) if (($x['id'] ?? '') === $id) return true; return false; };
        foreach ([['z107_a', 'y38_26', 'صالح'], ['z107_b', 'z107_a', 'حسين'], ['z107_c', 'z107_b', 'صلاح'], ['z107_d', 'z107_b', 'صالح'], ['z107_c1', 'z107_c', 'حسين'], ['z107_c2', 'z107_c', 'محمد'], ['z107_c3', 'z107_c', 'أحمد'], ['z107_c4', 'z107_c', 'محمود'], ['z107_c5', 'z107_c', 'عمرو'], ['z107_c6', 'z107_c', 'مجد'], ['z107_c1a', 'z107_c1', 'صلاح'], ['z107_c1b', 'z107_c1', 'أمير'], ['z107_c1c', 'z107_c1', 'حمزة'], ['z107_c3a', 'z107_c3', 'ريان'], ['z107_d1', 'z107_d', 'محمد'], ['z107_d2', 'z107_d', 'عبيدة'], ['z107_d1a', 'z107_d1', 'صالح']] as [$id, $par, $n])
            if ($has($par) && !$has($id)) $M[] = ['id' => $id, 'parent' => $par, 'name' => $n, 'gender' => 'm', 'status' => 'confirmed', 'branch' => 'يافا'];
    }
    if ($v < 108) {
        // 2026-12-18 (طلب الوالد): صورة الحاج المرحوم حسين صالح حسن قدادة (z107_b)، فرع يافا
        foreach ($M as &$x) if (($x['id'] ?? '') === 'z107_b') {
            $x['photo'] = 'assets/img/hussein-saleh.webp'; $x['title'] = 'الحاج المرحوم'; $x['deceased'] = true; $x['featured'] = true;
            if (empty($x['note'])) $x['note'] = 'الحاج المرحوم حسين صالح حسن قدادة، رحمه الله، من فرع يافا.';
        } unset($x);
    }
    if ($v < 109) {
        // 2026-12-18 (طلب الوالد): عائلة صالح بن حسن تنتقل من فرع علي (يافا) إلى فرع عبد: صالح (z107_a) ابن حسن بن عبد (z104_2)
        foreach ($M as &$x) {
            $id = $x['id'] ?? '';
            if ($id === 'z107_a') $x['parent'] = 'z104_2';
            if (strpos($id, 'z107_') === 0) unset($x['branch']);
            if ($id === 'z107_b') $x['note'] = 'الحاج المرحوم حسين صالح حسن عبد قدادة، رحمه الله، من فرع عبد.';
        } unset($x);
    }
    if ($v < 110) {
        // 2026-12-19 (طلب الوالد): صورتا الحاج المرحوم حسن أحمد علي (y28_1) وابنه المرحوم صبحي حسن أحمد علي (y28_2)، فرع يافا
        foreach ($M as &$x) {
            $id = $x['id'] ?? '';
            if ($id === 'y28_1') { $x['photo'] = 'assets/img/hassan-ahmad-ali.webp'; $x['title'] = 'الحاج المرحوم'; $x['deceased'] = true; $x['featured'] = true;
                if (empty($x['note'])) $x['note'] = 'الحاج المرحوم حسن أحمد علي قدادة، رحمه الله، من فرع علي (يافا).'; }
            if ($id === 'y28_2') { $x['photo'] = 'assets/img/sobhi-hassan.webp'; $x['title'] = 'المرحوم'; $x['deceased'] = true; $x['featured'] = true;
                if (empty($x['note'])) $x['note'] = 'المرحوم صبحي حسن أحمد علي قدادة، رحمه الله، من فرع علي (يافا).'; }
        } unset($x);
    }
    if ($v < 111) {
        // 2026-12-20 (طلب الوالد): أحفاد المرحوم إبراهيم حلمي حسين: أبناء محمد (h21): إبراهيم، عبد الرحمن، خالد / أبناء سعيد (h22): إبراهيم، أحمد، يوسف
        // (يُرجعون من z102_2/z102_3 إلى h21/h22، وتصحيح لنقل v102)
        $map = ['h21x1' => 'h21', 'h21x2' => 'h21', 'h21x3' => 'h21', 'h22x1' => 'h22', 'h22x2' => 'h22', 'h22x3' => 'h22'];
        $names = ['h21x1' => 'إبراهيم', 'h21x2' => 'عبد الرحمن', 'h21x3' => 'خالد', 'h22x1' => 'إبراهيم', 'h22x2' => 'أحمد', 'h22x3' => 'يوسف'];
        $has = function ($id) use (&$M) { foreach ($M as $x) if (($x['id'] ?? '') === $id) return true; return false; };
        foreach ($map as $id => $par) {
            if (!$has($par)) continue;
            if ($has($id)) { foreach ($M as &$x) if (($x['id'] ?? '') === $id) $x['parent'] = $par; unset($x); }
            else $M[] = ['id' => $id, 'parent' => $par, 'name' => $names[$id], 'gender' => 'm', 'status' => 'confirmed'];
        }
    }
    if ($v < 112) {
        // 2026-12-20 (طلب الوالد): «سعدو» بن المرحوم سعيد محمد مصطفى (s6) اسمه «سعد الدين»
        foreach ($M as &$x) if (($x['id'] ?? '') === 's6' && trim($x['name'] ?? '') === 'سعدو') $x['name'] = 'سعد الدين'; unset($x);
    }
    if ($v < 113) {
        // 2026-12-20 (طلب الوالد): مؤمن بن جهاد بن عبد (a4)، وآدم ومجد بن محمد بن جهاد (a26d3) (عماد موجود)
        $add = [['z113_1', 'a4', 'مؤمن'], ['z113_2', 'a26d3', 'آدم'], ['z113_3', 'a26d3', 'مجد']];
        foreach ($add as [$id, $par, $nm]) {
            $ok = false; $dup = false;
            foreach ($M as $x) { if (($x['id'] ?? '') === $par) $ok = true; if (($x['id'] ?? '') === $id || (($x['parent'] ?? '') === $par && trim($x['name'] ?? '') === $nm)) $dup = true; }
            if ($ok && !$dup) $M[] = ['id' => $id, 'parent' => $par, 'name' => $nm, 'gender' => 'm', 'status' => 'confirmed'];
        }
    }
    if ($v < 114) {
        // 2026-12-20 (طلب الوالد): صورة المرحوم نبيل صبحي حسن (y28_13)، فرع يافا
        foreach ($M as &$x) if (($x['id'] ?? '') === 'y28_13') { $x['photo'] = 'assets/img/nabil-sobhi.webp'; $x['title'] = 'المرحوم'; $x['deceased'] = true; $x['featured'] = true;
            if (empty($x['note'])) $x['note'] = 'المرحوم نبيل صبحي حسن قدادة، رحمه الله، من فرع علي (يافا).'; } unset($x);
    }
    if ($v < 115) {
        // 2026-12-20/21 (طلب الوالد): عبدالعزيز بن محمد بن خليل (y52_7)؛ جود بن فؤاد بن أنور (y69_38) وهو الأكبر قبل جواد ومحمد
        $has = function ($par, $nm) use (&$M) { foreach ($M as $x) if (($x['parent'] ?? '') === $par && trim($x['name'] ?? '') === $nm) return true; return false; };
        $ids = array_column($M, 'id');
        if (in_array('y52_7', $ids, true) && !$has('y52_7', 'عبدالعزيز') && !$has('y52_7', 'عبد العزيز'))
            $M[] = ['id' => 'z115_1', 'parent' => 'y52_7', 'name' => 'عبد العزيز', 'gender' => 'm', 'status' => 'confirmed'];
        if (in_array('y69_38', $ids, true) && !$has('y69_38', 'جود')) {
            $new = ['id' => 'z115_2', 'parent' => 'y69_38', 'name' => 'جود', 'gender' => 'm', 'status' => 'confirmed'];
            $pos = array_search('y69_39', array_column($M, 'id'), true);
            if ($pos === false) $M[] = $new; else array_splice($M, $pos, 0, [$new]);
        }
    }
    if ($v < 116) {
        // 2026-12-21 (تصحيح الوالد): ابن محمد بن خليل اسمه «عبدالله» مش «عبد العزيز»
        foreach ($M as &$x) if (($x['id'] ?? '') === 'z115_1' && trim($x['name'] ?? '') === 'عبد العزيز') $x['name'] = 'عبدالله'; unset($x);
    }
    if ($v < 117) {
        // 2026-12-21 (الوالد): عبدالله (z115_1) ابن محمود بن محمد بن خليل (y52_12) مش ابن محمد؛ والمرحوم بدوي بن معاذ بن موسى بن علي (m6)
        foreach ($M as &$x) if (($x['id'] ?? '') === 'z115_1') $x['parent'] = 'y52_12'; unset($x);
        $ok = false; $dup = false;
        foreach ($M as $x) { if (($x['id'] ?? '') === 'm6') $ok = true; if (($x['id'] ?? '') === 'z117_1' || (($x['parent'] ?? '') === 'm6' && in_array(trim($x['name'] ?? ''), ['بدوي', 'بدوى'], true))) $dup = true; }
        if ($ok && !$dup) $M[] = ['id' => 'z117_1', 'parent' => 'm6', 'name' => 'بدوي', 'title' => 'المرحوم', 'deceased' => true, 'gender' => 'm', 'status' => 'confirmed'];
    }
    if ($v < 118) {
        // 2026-12-22 (تصحيح الوالد): المرحوم بدوي (z117_1) أخو معاذ الأكبر، ابن موسى (m5)، مش ابن معاذ؛ ييجي قبل معاذ
        $i = array_search('z117_1', array_column($M, 'id'), true);
        if ($i !== false) {
            $b = $M[$i]; $b['parent'] = 'm5'; array_splice($M, $i, 1);
            $pos = array_search('m6', array_column($M, 'id'), true);
            if ($pos === false) $M[] = $b; else array_splice($M, $pos, 0, [$b]);
        }
    }
    if ($v < 119) {
        // 2026-12-25 (طلب الوالد): صهيب وكرم بن أنس (y28_28) بن أحمد بن حسن بن أحمد بن علي، فرع يافا
        $add = [['z119_1', 'y28_28', 'صهيب'], ['z119_2', 'y28_28', 'كرم']];
        foreach ($add as [$id, $par, $nm]) {
            $ok = false; $dup = false;
            foreach ($M as $x) { if (($x['id'] ?? '') === $par) $ok = true; if (($x['id'] ?? '') === $id || (($x['parent'] ?? '') === $par && trim($x['name'] ?? '') === $nm)) $dup = true; }
            if ($ok && !$dup) $M[] = ['id' => $id, 'parent' => $par, 'name' => $nm, 'gender' => 'm', 'status' => 'confirmed'];
        }
    }
    if ($v < 120) {
        // 2026-12-25 (تصحيح الوالد): صهيب وكرم أبناء حمزة (y28_27) بن أحمد بن حسن، مش أنس
        foreach ($M as &$x) if (in_array($x['id'] ?? '', ['z119_1', 'z119_2'], true)) $x['parent'] = 'y28_27'; unset($x);
    }
    $t['members'] = $M;
    $t['v'] = DATA_VERSION;
}

function ensure_store(): void {
    if (!is_dir(STORE_DIR)) @mkdir(STORE_DIR, 0755, true);
    if (!file_exists(STORE_DIR . '/.htaccess')) {
        @file_put_contents(STORE_DIR . '/.htaccess', "Require all denied\n<IfModule !mod_authz_core.c>\nDeny from all\n</IfModule>\n");
    }
    if (!file_exists(TREE_FILE)) {
        $seed = json_decode((string)@file_get_contents(SEED_FILE), true) ?: ['members' => []];
        write_json(TREE_FILE, $seed);
    }
    $t = read_json(TREE_FILE, ['members' => []]);
    if ((int)($t['v'] ?? 1) < DATA_VERSION) mutate(TREE_FILE, ['members' => []], function (array &$t) { migrate($t); });
}

/* ---------- auth & permissions ---------- */
function is_admin(): bool { return !empty($_SESSION['qadada_admin']); }
function branch_root(): ?string { return $_SESSION['qadada_root'] ?? null; }
function logged_in(): bool { return is_admin() || branch_root() !== null; }
function need_login(): void { if (!logged_in()) fail('يلزم تسجيل الدخول', 403); }
function need_admin(): void { if (!is_admin()) fail('هذه العملية للمدير فقط', 403); }
function need_csrf(): void {
    $t = $_SERVER['HTTP_X_CSRF'] ?? '';
    if (!is_string($t) || !hash_equals($_SESSION['csrf'], $t)) fail('انتهت الجلسة، حدّث الصفحة وحاول مجددًا', 419);
}
/** Can the current session edit this member? Admin: everything. Branch editor: their root and its descendants. */
function can_edit(array $members, string $id): bool {
    if (is_admin()) return true;
    $root = branch_root();
    if ($root === null) return false;
    $byId = [];
    foreach ($members as $m) $byId[$m['id']] = $m;
    $seen = 0;
    while ($id !== '' && isset($byId[$id]) && $seen++ < 200) {
        if ($id === $root) return true;
        $id = (string)($byId[$id]['parent'] ?? '');
    }
    return false;
}
function clean(?string $s, int $max): string {
    $s = trim((string)$s);
    $s = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $s) ?? '';
    return mb_substr($s, 0, $max);
}
function clean_year($v): string {
    $v = trim((string)$v);
    return preg_match('/^[0-9]{1,4}$/', $v) ? $v : '';
}
const STATUSES = ['confirmed', 'documented', 'narrative', 'proposed'];

function member_from_input(array $in, array $base = []): array {
    $m = $base;
    $m['name']     = clean($in['name'] ?? ($base['name'] ?? ''), 60);
    $m['title']    = clean($in['title'] ?? '', 60);
    $m['gender']   = (($in['gender'] ?? 'm') === 'f') ? 'f' : 'm';
    $m['born']     = clean_year($in['born'] ?? '');
    $m['died']     = clean_year($in['died'] ?? '');
    $m['deceased'] = !empty($in['deceased']) || $m['died'] !== '';
    $m['place']    = clean($in['place'] ?? '', 40);
    $m['branch']   = clean($in['branch'] ?? ($base['branch'] ?? ''), 30);
    $m['note']     = clean($in['note'] ?? '', 1200);
    $st = $in['status'] ?? ($base['status'] ?? 'confirmed');
    $m['status']   = in_array($st, STATUSES, true) ? $st : 'confirmed';
    if (!is_admin() && isset($base['featured'])) $m['featured'] = $base['featured'];
    if ($m['name'] === '') fail('الاسم مطلوب');
    return $m;
}
function new_id(): string { return 'm' . base_convert((string)(int)(microtime(true) * 1000), 10, 36) . bin2hex(random_bytes(2)); }
function rate_ok(string $key, int $limit): bool {
    $ip = $_SERVER['REMOTE_ADDR'] ?? 'x';
    $day = date('Y-m-d');
    return mutate(RATE_FILE, [], function (array &$r) use ($ip, $day, $key, $limit) {
        foreach ($r as $k => $_) if (strpos($k, $day) === false) unset($r[$k]);
        $k = "$day|$key|" . hash('sha256', $ip);
        $r[$k] = ($r[$k] ?? 0) + 1;
        return $r[$k] <= $limit;
    });
}
function public_users(): array {
    $list = [];
    foreach (read_json(USERS_FILE, ['users' => []])['users'] ?? [] as $u)
        $list[] = ['u' => $u['u'], 'root' => $u['root'], 'label' => $u['label'] ?? '', 'created' => $u['created'] ?? ''];
    return $list;
}

ensure_store();
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];
$in = [];
if ($method === 'POST') {
    $ct = $_SERVER['CONTENT_TYPE'] ?? '';
    $in = stripos($ct, 'application/json') !== false ? (json_decode((string)file_get_contents('php://input'), true) ?: []) : $_POST;
    need_csrf();
}

switch ($action) {

case 'tree': {
    $tree = read_json(TREE_FILE, ['members' => []]);
    $auth = read_json(AUTH_FILE, []);
    $res = [
        'ok'      => true,
        'members' => $tree['members'] ?? [],
        'admin'   => is_admin(),
        'user'    => branch_root() !== null ? ['u' => $_SESSION['qadada_user'] ?? '', 'root' => branch_root()] : null,
        'setup'   => empty($auth['hash']),
        'csrf'    => $_SESSION['csrf'],
    ];
    if (is_admin()) $res['pending'] = count(read_json(PEND_FILE, ['items' => []])['items'] ?? []);
    out($res);
}

case 'setup': {
    if ($method !== 'POST') fail('bad method', 405);
    $pw = (string)($in['password'] ?? '');
    if (mb_strlen($pw) < 8) fail('كلمة المرور يجب أن تكون 8 أحرف على الأقل');
    $done = mutate(AUTH_FILE, [], function (array &$a) use ($pw) {
        if (!empty($a['hash'])) return false;
        $a['hash'] = password_hash($pw, PASSWORD_DEFAULT);
        $a['created'] = date('c');
        return true;
    });
    if (!$done) fail('تم إعداد كلمة المرور مسبقًا', 409);
    session_regenerate_id(true);
    $_SESSION['qadada_admin'] = true;
    unset($_SESSION['qadada_root'], $_SESSION['qadada_user']);
    out(['ok' => true, 'csrf' => $_SESSION['csrf']]);
}

case 'login': {
    if ($method !== 'POST') fail('bad method', 405);
    if (!rate_ok('login', 40)) fail('محاولات كثيرة، حاول لاحقًا', 429);
    $user = mb_strtolower(clean($in['username'] ?? '', 40));
    $pw = (string)($in['password'] ?? '');
    $okAdmin = false; $branch = null;
    if ($user === '' || $user === 'admin') {
        $auth = read_json(AUTH_FILE, []);
        $okAdmin = !empty($auth['hash']) && password_verify($pw, $auth['hash']);
    } else {
        foreach (read_json(USERS_FILE, ['users' => []])['users'] ?? [] as $u) {
            if ($u['u'] === $user && password_verify($pw, $u['hash'])) { $branch = $u; break; }
        }
    }
    if (!$okAdmin && !$branch) { usleep(400000); fail('اسم المستخدم أو كلمة المرور غير صحيحة', 401); }
    session_regenerate_id(true);
    $_SESSION['qadada_admin'] = $okAdmin;
    if ($branch) { $_SESSION['qadada_root'] = $branch['root']; $_SESSION['qadada_user'] = $branch['u']; }
    else unset($_SESSION['qadada_root'], $_SESSION['qadada_user']);
    out(['ok' => true, 'csrf' => $_SESSION['csrf']]);
}

case 'logout': {
    if ($method !== 'POST') fail('bad method', 405);
    $_SESSION['qadada_admin'] = false;
    unset($_SESSION['qadada_root'], $_SESSION['qadada_user']);
    out(['ok' => true]);
}

case 'password': {
    if ($method !== 'POST') fail('bad method', 405);
    need_login();
    $pw = (string)($in['password'] ?? '');
    $min = is_admin() ? 8 : 6;
    if (mb_strlen($pw) < $min) fail("كلمة المرور يجب أن تكون $min أحرف على الأقل");
    if (is_admin()) {
        mutate(AUTH_FILE, [], function (array &$a) use ($pw) { $a['hash'] = password_hash($pw, PASSWORD_DEFAULT); });
    } else {
        $me = $_SESSION['qadada_user'] ?? '';
        mutate(USERS_FILE, ['users' => []], function (array &$d) use ($pw, $me) {
            foreach ($d['users'] as &$u) if ($u['u'] === $me) $u['hash'] = password_hash($pw, PASSWORD_DEFAULT);
        });
    }
    out(['ok' => true]);
}

case 'save': {
    if ($method !== 'POST') fail('bad method', 405);
    need_login();
    $id = clean($in['id'] ?? '', 20);
    $parent = clean($in['parent'] ?? '', 20);
    $saved = mutate(TREE_FILE, ['members' => []], function (array &$t) use ($in, $id, $parent) {
        $members = $t['members'] ?? [];
        if ($id !== '') {
            $i = find_index($members, $id);
            if ($i < 0) fail('الفرد غير موجود', 404);
            if (!can_edit($members, $id)) fail('ليست لديك صلاحية على هذا الفرع', 403);
            $members[$i] = member_from_input($in, $members[$i]);
            $res = $members[$i];
        } else {
            $pi = find_index($members, $parent);
            if ($pi < 0) fail('الأب أو الأم غير موجود في الشجرة', 404);
            if (!can_edit($members, $parent)) fail('ليست لديك صلاحية على هذا الفرع', 403);
            $m = member_from_input($in);
            $m['id'] = new_id();
            $m['parent'] = $parent;
            if ($m['branch'] === '') $m['branch'] = $members[$pi]['branch'] ?? '';
            $members[] = $m;
            $res = $m;
        }
        $t['members'] = $members;
        return $res;
    });
    out(['ok' => true, 'member' => $saved]);
}

case 'bulk': {
    if ($method !== 'POST') fail('bad method', 405);
    need_login();
    $parent = clean($in['parent'] ?? '', 20);
    $names = preg_split('/[\r\n،,]+/u', (string)($in['names'] ?? '')) ?: [];
    $names = array_values(array_filter(array_map(fn($n) => clean($n, 60), $names), fn($n) => $n !== ''));
    if (!$names) fail('اكتب اسمًا واحدًا على الأقل');
    if (count($names) > 40) fail('الحد الأقصى 40 اسمًا في المرة الواحدة');
    $gender = (($in['gender'] ?? 'm') === 'f') ? 'f' : 'm';
    $place = clean($in['place'] ?? '', 40);
    $added = mutate(TREE_FILE, ['members' => []], function (array &$t) use ($parent, $names, $gender, $place) {
        $pi = find_index($t['members'] ?? [], $parent);
        if ($pi < 0) fail('الأب أو الأم غير موجود في الشجرة', 404);
        if (!can_edit($t['members'], $parent)) fail('ليست لديك صلاحية على هذا الفرع', 403);
        $out = [];
        foreach ($names as $n) {
            $m = ['id' => new_id(), 'parent' => $parent, 'name' => $n, 'gender' => $gender, 'status' => 'confirmed',
                  'branch' => $t['members'][$pi]['branch'] ?? ''];
            if ($place !== '') $m['place'] = $place;
            usleep(1500);
            $t['members'][] = $m;
            $out[] = $m;
        }
        return $out;
    });
    out(['ok' => true, 'added' => $added]);
}

case 'delete': {
    if ($method !== 'POST') fail('bad method', 405);
    need_login();
    $id = clean($in['id'] ?? '', 20);
    if (!is_admin() && $id === branch_root()) fail('لا يمكنك حذف رأس الفرع الخاص بك');
    mutate(TREE_FILE, ['members' => []], function (array &$t) use ($id) {
        $members = $t['members'] ?? [];
        if (!can_edit($members, $id)) fail('ليست لديك صلاحية على هذا الفرع', 403);
        foreach ($members as $m) if (($m['parent'] ?? null) === $id) fail('لا يمكن حذف فرد له أبناء في الشجرة، احذف الأبناء أولًا');
        $i = find_index($members, $id);
        if ($i < 0) fail('الفرد غير موجود', 404);
        array_splice($members, $i, 1);
        $t['members'] = $members;
    });
    out(['ok' => true]);
}

case 'photo': {
    if ($method !== 'POST') fail('bad method', 405);
    need_login();
    $id = clean($_POST['id'] ?? '', 20);
    if (!can_edit(read_json(TREE_FILE, ['members' => []])['members'] ?? [], $id)) fail('ليست لديك صلاحية على هذا الفرع', 403);
    $f = $_FILES['photo'] ?? null;
    if (!$f || ($f['error'] ?? 1) !== UPLOAD_ERR_OK) fail('تعذّر رفع الصورة');
    if ($f['size'] > 12 * 1024 * 1024) fail('حجم الصورة أكبر من 12 ميجابايت');
    $info = @getimagesize($f['tmp_name']);
    $types = [IMAGETYPE_JPEG => 'jpg', IMAGETYPE_PNG => 'png', IMAGETYPE_WEBP => 'webp'];
    if (!$info || !isset($types[$info[2]])) fail('الصيغ المسموحة: JPG أو PNG أو WEBP');
    if (!is_dir(UPLOAD_DIR)) @mkdir(UPLOAD_DIR, 0755, true);
    $name = preg_replace('/[^a-z0-9]/', '', $id) . '-' . bin2hex(random_bytes(4));
    $saved = false; $ext = 'jpg';
    if (function_exists('imagecreatefromstring')) {
        $img = @imagecreatefromstring((string)file_get_contents($f['tmp_name']));
        if ($img) {
            // honour phone camera orientation
            if ($info[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {
                $o = (int)(@exif_read_data($f['tmp_name'])['Orientation'] ?? 1);
                if ($o === 3) $img = imagerotate($img, 180, 0);
                if ($o === 6) $img = imagerotate($img, -90, 0);
                if ($o === 8) $img = imagerotate($img, 90, 0);
            }
            $w = imagesx($img); $h = imagesy($img); $max = 1000;
            $s = min(1, $max / max($w, $h));
            $dst = imagecreatetruecolor((int)($w * $s), (int)($h * $s));
            imagecopyresampled($dst, $img, 0, 0, 0, 0, (int)($w * $s), (int)($h * $s), $w, $h);
            $saved = imagejpeg($dst, UPLOAD_DIR . "/$name.jpg", 86);
        }
    }
    if (!$saved) {
        $ext = $types[$info[2]];
        $saved = move_uploaded_file($f['tmp_name'], UPLOAD_DIR . "/$name.$ext");
    }
    if (!$saved) fail('تعذّر حفظ الصورة', 500);
    $path = "uploads/members/$name.$ext";
    mutate(TREE_FILE, ['members' => []], function (array &$t) use ($id, $path) {
        $i = find_index($t['members'] ?? [], $id);
        if ($i < 0) fail('الفرد غير موجود', 404);
        $t['members'][$i]['photo'] = $path;
    });
    out(['ok' => true, 'photo' => $path]);
}

case 'unphoto': {
    if ($method !== 'POST') fail('bad method', 405);
    need_login();
    $id = clean($in['id'] ?? '', 20);
    mutate(TREE_FILE, ['members' => []], function (array &$t) use ($id) {
        if (!can_edit($t['members'] ?? [], $id)) fail('ليست لديك صلاحية على هذا الفرع', 403);
        $i = find_index($t['members'], $id);
        if ($i >= 0) unset($t['members'][$i]['photo']);
    });
    out(['ok' => true]);
}

/* ----- branch accounts (admin) ----- */
case 'users': {
    need_admin();
    out(['ok' => true, 'users' => public_users()]);
}

case 'user_save': {
    if ($method !== 'POST') fail('bad method', 405);
    need_admin();
    $u = mb_strtolower(clean($in['u'] ?? '', 40));
    if (!preg_match('/^[a-z0-9._-]{3,40}$/', $u) || $u === 'admin') fail('اسم المستخدم بالإنجليزية فقط (حروف وأرقام، 3 أحرف على الأقل)');
    $root = clean($in['root'] ?? '', 20);
    $pw = (string)($in['password'] ?? '');
    $label = clean($in['label'] ?? '', 60);
    if (find_index(read_json(TREE_FILE, ['members' => []])['members'] ?? [], $root) < 0) fail('اختر رأس الفرع من الشجرة');
    mutate(USERS_FILE, ['users' => []], function (array &$d) use ($u, $root, $pw, $label) {
        foreach ($d['users'] as &$x) {
            if ($x['u'] === $u) {
                $x['root'] = $root; $x['label'] = $label;
                if ($pw !== '') { if (mb_strlen($pw) < 6) fail('كلمة المرور 6 أحرف على الأقل'); $x['hash'] = password_hash($pw, PASSWORD_DEFAULT); }
                return;
            }
        }
        if (mb_strlen($pw) < 6) fail('كلمة المرور 6 أحرف على الأقل');
        if (count($d['users']) >= 300) fail('وصلت للحد الأقصى من الحسابات');
        $d['users'][] = ['u' => $u, 'hash' => password_hash($pw, PASSWORD_DEFAULT), 'root' => $root, 'label' => $label, 'created' => date('c')];
    });
    out(['ok' => true, 'users' => public_users()]);
}

case 'user_delete': {
    if ($method !== 'POST') fail('bad method', 405);
    need_admin();
    $u = mb_strtolower(clean($in['u'] ?? '', 40));
    mutate(USERS_FILE, ['users' => []], function (array &$d) use ($u) {
        $d['users'] = array_values(array_filter($d['users'], fn($x) => $x['u'] !== $u));
    });
    out(['ok' => true, 'users' => public_users()]);
}

/* ----- public suggestions ----- */
case 'suggest': {
    if ($method !== 'POST') fail('bad method', 405);
    if (!empty($in['website'])) out(['ok' => true]); // honeypot
    if (!rate_ok('suggest', 15)) fail('وصلت للحد اليومي من الاقتراحات، شكرًا لك', 429);
    $tree = read_json(TREE_FILE, ['members' => []]);
    $parent = clean($in['parent'] ?? '', 20);
    if (find_index($tree['members'] ?? [], $parent) < 0) fail('اختر الأب أو الأم من الشجرة');
    $m = member_from_input($in);
    $m['status'] = 'narrative';
    $item = ['pid' => 'p' . bin2hex(random_bytes(5)), 'parent' => $parent, 'member' => $m,
             'by' => clean($in['by'] ?? '', 60), 'contact' => clean($in['contact'] ?? '', 60), 'at' => date('c')];
    mutate(PEND_FILE, ['items' => []], function (array &$p) use ($item) {
        if (count($p['items'] ?? []) > 500) fail('قائمة الاقتراحات ممتلئة حاليًا', 503);
        $p['items'][] = $item;
    });
    out(['ok' => true]);
}

case 'pending': {
    need_admin();
    out(['ok' => true, 'items' => read_json(PEND_FILE, ['items' => []])['items'] ?? []]);
}

case 'review': {
    if ($method !== 'POST') fail('bad method', 405);
    need_admin();
    $pid = clean($in['pid'] ?? '', 20);
    $approve = !empty($in['approve']);
    $item = mutate(PEND_FILE, ['items' => []], function (array &$p) use ($pid) {
        foreach ($p['items'] ?? [] as $i => $it) {
            if ($it['pid'] === $pid) { array_splice($p['items'], $i, 1); return $it; }
        }
        fail('الاقتراح غير موجود', 404);
    });
    if ($approve) {
        mutate(TREE_FILE, ['members' => []], function (array &$t) use ($item) {
            $pi = find_index($t['members'] ?? [], $item['parent']);
            if ($pi < 0) fail('الأب لم يعد موجودًا في الشجرة', 404);
            $m = $item['member'];
            $m['id'] = new_id();
            $m['parent'] = $item['parent'];
            if (($m['branch'] ?? '') === '') $m['branch'] = $t['members'][$pi]['branch'] ?? '';
            $t['members'][] = $m;
        });
    }
    out(['ok' => true]);
}

case 'export': {
    need_admin();
    header('Content-Disposition: attachment; filename="qadada-tree-' . date('Y-m-d') . '.json"');
    echo json_encode(read_json(TREE_FILE, ['members' => []]), JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    exit;
}

default:
    fail('unknown action', 404);
}
