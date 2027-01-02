<?php
/**
 * HostUp auto-deploy (one script, many sites).
 * Pulls the deploy branch from GitHub and copies each site's dist/<folder>/ into that site's web root.
 * Run ONLY from cron, e.g. every 5 minutes:
 *   cron downloads this file from GitHub to ~/planet-deploy/ and runs it with php (self-updating)
 * It does nothing unless a new commit exists.
 *
 * To add a site: add one line to $SITES ('dist folder' => 'absolute web root on the server').
 */
if (PHP_SAPI !== 'cli' && isset($_SERVER['REQUEST_METHOD'])) { http_response_code(404); exit; }

$REPO   = 'qadadamo-code/Websites';
$BRANCH = 'claude/project-thread-plh9mw';
$HOME   = getenv('HOME') ?: dirname(__DIR__);
$SITES  = [
    // dist folder => web root
    // 'tablia' => tabliacatering.rest is switched off (see $DISABLED below).
    'alashi-se' => $HOME . '/alashi.se',
    'barcode' => $HOME . '/barcodecafe.rest',
    'kajo' => $HOME . '/kajoandbon.shop',
    'gmsakerhet-com' => $HOME . '/gmsakerhet.com',
    'norraid' => $HOME . '/norraid.com',
    'qadada' => $HOME . '/qadada.net',
    'retro' => $HOME . '/onair.theplanetco.com',
];
// Overrides from sites.php next to this file (so the server list can be changed without a code change).
if (is_file(__DIR__ . '/sites.php')) { $SITES = require __DIR__ . '/sites.php'; }

// Planet's main site theplanetco.com = v4 (the v2 site with 45 rotating themes) in dist/planet-main
// (switched 2026-12-26 at Mohammed's request; before that dist/planet-site = v3, still in the repo).
// Added after the sites.php override on purpose, so a server-side list can't drop it.
$MAIN_ROOT = $HOME . '/theplanetco.com';
$MAIN_BK   = $HOME . '/planet-main-backup-20261226';
$SITES['planet-main'] = $MAIN_ROOT;

// Domains switched off: the site files are moved out of the web root (kept, not deleted) and the
// domain serves an empty page. tabliacatering.rest off since 2026-12-26 at Mohammed's request.
// To bring one back: delete its line here, move the files back from the backup folder, re-add it to $SITES.
$DISABLED = [
    $HOME . '/tabliacatering.rest' => $HOME . '/disabled-sites/tabliacatering.rest-20261226',
];
foreach ($DISABLED as $off => $bk) { foreach ($SITES as $f => $r) { if (rtrim($r, '/') === rtrim($off, '/')) unset($SITES[$f]); } }

$STATE_DIR = __DIR__ . '/state';
@mkdir($STATE_DIR, 0700, true);
$LOG = $STATE_DIR . '/deploy.log';
function logline($msg) { global $LOG; @file_put_contents($LOG, date('c') . "  $msg\n", FILE_APPEND); }

function fetch($url) {
    if (function_exists('curl_init')) {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 180,
            CURLOPT_HTTPHEADER => ['User-Agent: planet-deploy', 'Accept: application/vnd.github+json'],
        ]);
        $body = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);
        return $code === 200 ? $body : false;
    }
    $ctx = stream_context_create(['http' => ['header' => "User-Agent: planet-deploy\r\n", 'timeout' => 180]]);
    return @file_get_contents($url, false, $ctx);
}

// Live data the sites write themselves: create it on first deploy, never overwrite it afterwards.
function is_live_data($rel) {
    return (bool) preg_match('#(^|/)(storage|uploads)/#', $rel);
}

// Stream the repo zip straight to disk: it is over 1.5 GB now, too big to hold in PHP memory.
function download_to($url, $dest) {
    if (function_exists('curl_init')) {
        $fh = fopen($dest, 'wb');
        if (!$fh) return false;
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_FILE => $fh, CURLOPT_FOLLOWLOCATION => true, CURLOPT_TIMEOUT => 1200, CURLOPT_CONNECTTIMEOUT => 30,
            CURLOPT_HTTPHEADER => ['User-Agent: planet-deploy'],
        ]);
        $ok = curl_exec($ch);
        $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        fclose($fh);
        if (!$ok || $code !== 200) { logline("download error: http $code $err"); return false; }
        return true;
    }
    $ctx = stream_context_create(['http' => ['header' => "User-Agent: planet-deploy\r\n", 'timeout' => 1200]]);
    $in = @fopen($url, 'rb', false, $ctx);
    $out = @fopen($dest, 'wb');
    if (!$in || !$out) return false;
    $n = stream_copy_to_stream($in, $out);
    fclose($in); fclose($out);
    return $n > 0;
}

$lock = fopen($STATE_DIR . '/.lock', 'c');
if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) exit;

// Enforce switched-off domains on every run (cheap, and before the "nothing new" exit).
foreach ($DISABLED as $off => $bk) {
    if (!is_dir($off)) continue;
    $marker = "$off/.planet-disabled";
    if (!is_file($marker)) {
        if (!is_dir($bk) && !@mkdir($bk, 0700, true)) { logline("disable $off: cannot create $bk"); continue; }
        $moved = true;
        foreach (scandir($off) as $e) {
            if ($e === '.' || $e === '..' || $e === '.well-known') continue;
            if (!@rename("$off/$e", "$bk/$e")) { $moved = false; logline("disable $off: could not move $e"); }
        }
        if (!$moved) continue;
        logline("disabled $off (files moved to $bk)");
    }
    $ht = "RewriteEngine On\nRewriteCond %{REQUEST_URI} !^/\\.well-known/\nRewriteCond %{REQUEST_URI} !^/index\\.html$\nRewriteRule ^ /index.html [L]\n"
        . "DirectoryIndex index.html\nOptions -Indexes\n<IfModule mod_headers.c>\nHeader set X-Robots-Tag \"noindex, nofollow\"\nHeader set Cache-Control \"no-store\"\n</IfModule>\n";
    $page = "<!doctype html><html><head><meta charset=\"utf-8\"><meta name=\"robots\" content=\"noindex,nofollow\"><title></title></head><body></body></html>\n";
    if (@file_get_contents("$off/.htaccess") !== $ht) @file_put_contents("$off/.htaccess", $ht);
    if (@file_get_contents("$off/index.html") !== $page) @file_put_contents("$off/index.html", $page);
    if (!is_file($marker)) @file_put_contents($marker, date('c'));
}

$meta = fetch("https://api.github.com/repos/$REPO/commits/" . rawurlencode($BRANCH));
$sha = $meta ? (json_decode($meta, true)['sha'] ?? '') : '';
if (!preg_match('/^[0-9a-f]{40}$/', $sha)) { logline('could not read latest commit'); exit(1); }

$stateFile = $STATE_DIR . '/deployed_sha';
$sitesKey  = md5(json_encode($SITES));
$current   = @trim(@file_get_contents($stateFile));
if ($current === "$sha $sitesKey" && !in_array('--force', $argv ?? [], true)) exit;

$tmp = tempnam(sys_get_temp_dir(), 'pd');
if (!download_to("https://codeload.github.com/$REPO/zip/$sha", $tmp)) { logline("download failed for $sha"); @unlink($tmp); exit(1); }
$zip = new ZipArchive();
if ($zip->open($tmp) !== true) { logline('bad zip'); @unlink($tmp); exit(1); }

$root = $zip->getNameIndex(0);
$root = substr($root, 0, strpos($root, '/') + 1);

// One-off backup of the old Next.js site before the first switch. If it fails, the switch is skipped.
if (!is_file("$MAIN_BK/done")) {
    $bkOk = is_dir($MAIN_ROOT) && (is_dir($MAIN_BK) || @mkdir($MAIN_BK, 0700, true));
    if ($bkOk && is_file("$MAIN_ROOT/.htaccess")) $bkOk = @copy("$MAIN_ROOT/.htaccess", "$MAIN_BK/htaccess.orig");
    $prefix = $root . 'dist/planet-site/';
    $added = [];
    for ($i = 0; $bkOk && $i < $zip->numFiles; $i++) {
        $name = $zip->getNameIndex($i);
        if (strpos($name, $prefix) !== 0 || substr($name, -1) === '/') continue;
        $rel = substr($name, strlen($prefix));
        if ($rel === '' || strpos($rel, '..') !== false) continue;
        $dest = "$MAIN_ROOT/$rel";
        if (file_exists($dest)) {
            @mkdir(dirname("$MAIN_BK/overwritten/$rel"), 0700, true);
            $bkOk = @copy($dest, "$MAIN_BK/overwritten/$rel");
        } else {
            $added[] = $rel;
        }
    }
    if ($bkOk) {
        file_put_contents("$MAIN_BK/added-files.txt", implode("\n", $added) . "\n");
        if (function_exists('exec')) {
            @exec('tar czf ' . escapeshellarg("$MAIN_BK/docroot.tgz") . ' -C ' . escapeshellarg($HOME)
                . ' --exclude=node_modules --exclude=.next/cache --exclude=.next-old theplanetco.com 2>&1', $out, $rc);
            logline("planet-main: docroot tar rc=$rc");
        }
        file_put_contents("$MAIN_BK/done", date('c'));
        logline("planet-main: backup ready in $MAIN_BK");
    } else {
        logline('planet-main: backup FAILED, switch skipped');
        unset($SITES['planet-site']);
    }
}
// web.theplanetco.com runs its own copy of dist/api/deploy.php, which can only update itself after a
// successful download. Keep that file current from here so a broken copy can't block it for good.
$webDeployer = $HOME . '/web.theplanetco.com/api/deploy.php';
$idx = $zip->locateName($root . 'dist/api/deploy.php');
if ($idx !== false && is_file($webDeployer)) {
    $new = $zip->getFromIndex($idx);
    if ($new && $new !== @file_get_contents($webDeployer)) {
        file_put_contents($webDeployer . '.tmp', $new);
        rename($webDeployer . '.tmp', $webDeployer);
        logline('web deployer updated');
    }
}
// One-off backup of the v3 static site before v4 is copied over it. If it fails, the main domain is left alone.
$V3_BK = $HOME . '/planet-main-backup-v3';
if (!is_file("$V3_BK/done")) {
    $v3ok = function_exists('exec') && (is_dir($V3_BK) || @mkdir($V3_BK, 0700, true));
    if ($v3ok) {
        @exec('tar czf ' . escapeshellarg("$V3_BK/docroot-v3.tgz") . ' -C ' . escapeshellarg($HOME)
            . ' --exclude=web-nextjs --exclude=_next --exclude=node_modules theplanetco.com 2>&1', $out, $rc);
        $v3ok = $rc === 0;
        if (is_file("$MAIN_ROOT/.htaccess")) @copy("$MAIN_ROOT/.htaccess", "$V3_BK/htaccess.v3");
    }
    if ($v3ok) { file_put_contents("$V3_BK/done", date('c')); logline("planet-main: v3 backup ready in $V3_BK"); }
    else { logline('planet-main: v3 backup FAILED, v4 switch skipped'); unset($SITES['planet-main']); }
}
// One-off backup of the v4 site (45 themes, no start page) before the start page + game version is copied over it.
$V4_BK = $HOME . '/planet-main-backup-v4';
if (isset($SITES['planet-main']) && !is_file("$V4_BK/done")) {
    $v4ok = function_exists('exec') && (is_dir($V4_BK) || @mkdir($V4_BK, 0700, true));
    if ($v4ok) {
        @exec('tar czf ' . escapeshellarg("$V4_BK/docroot-v4.tgz") . ' -C ' . escapeshellarg($HOME)
            . ' --exclude=web-nextjs --exclude=node_modules theplanetco.com 2>&1', $out, $rc);
        $v4ok = $rc === 0;
        if (is_file("$MAIN_ROOT/.htaccess")) @copy("$MAIN_ROOT/.htaccess", "$V4_BK/htaccess.v4");
    }
    if ($v4ok) { file_put_contents("$V4_BK/done", date('c')); logline("planet-main: v4 backup ready in $V4_BK"); }
    else { logline('planet-main: v4 backup FAILED, update skipped'); unset($SITES['planet-main']); }
}
$ok = true;
foreach ($SITES as $folder => $webroot) {
    $prefix = $root . 'dist/' . trim($folder, '/') . '/';
    if (!is_dir($webroot)) @mkdir($webroot, 0755, true);
    $written = 0;
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $name = $zip->getNameIndex($i);
        if (strpos($name, $prefix) !== 0) continue;
        $rel = substr($name, strlen($prefix));
        if ($rel === '' || strpos($rel, '..') !== false) continue;
        $dest = rtrim($webroot, '/') . '/' . $rel;
        if (substr($name, -1) === '/') { if (!is_dir($dest)) @mkdir($dest, 0755, true); continue; }
        if (is_live_data($rel) && file_exists($dest)) continue;
        if (!is_dir(dirname($dest))) @mkdir(dirname($dest), 0755, true);
        file_put_contents($dest . '.tmp', $zip->getFromIndex($i));
        rename($dest . '.tmp', $dest);
        $written++;
    }
    if ($written < 3) { logline("$folder: only $written files, check dist/$folder"); $ok = false; }
    else logline("$folder: deployed $sha ($written files) -> $webroot");
}
$zip->close();
@unlink($tmp);

// Static site on the main domain: Passenger (Next.js) off, code folder and dotfiles closed, old paths sent home.
if (isset($SITES['planet-main']) && is_file("$MAIN_ROOT/index.html")) {
    $ht = <<<'HT'
# theplanetco.com: static v4 themed site (v3 saved in ~/planet-main-backup-v3; old Next.js .htaccess saved in ~/planet-main-backup-20261226/htaccess.orig)
Options -Indexes
DirectoryIndex index.html
RewriteEngine On
RewriteCond %{HTTPS} off
RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]
RewriteRule ^web-nextjs(/|$) - [F,L]
RewriteRule (^|/)\.(?!well-known/) - [F,L]
RewriteRule \.(tgz|gz|zip|sql|env|log|sh|bak)$ - [F,L,NC]
RewriteCond %{REQUEST_FILENAME} !-f
RewriteCond %{REQUEST_FILENAME} !-d
RewriteRule ^ / [R=302,L]
<IfModule mod_headers.c>
  <FilesMatch "\.html$">
    Header set Cache-Control "no-cache"
  </FilesMatch>
</IfModule>
HT;
    if (@file_get_contents("$MAIN_ROOT/.htaccess") !== $ht) {
        file_put_contents("$MAIN_ROOT/.htaccess.tmp", $ht);
        rename("$MAIN_ROOT/.htaccess.tmp", "$MAIN_ROOT/.htaccess");
        logline('planet-main: .htaccess switched to the static site');
    }
}
if ($ok) file_put_contents($stateFile, "$sha $sitesKey");
