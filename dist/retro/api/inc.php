<?php
// Planet ON AIR settings store. Data lives in ../storage (never overwritten by the deploy).
const ONAIR_HASH = '$2y$10$feFiOri6V0jgexfFkv1kN.ma5vjOMYbXfefaonfLrdSQGCFX0m6Yy';
define('ONAIR_DIR', dirname(__DIR__) . '/storage');
function onair_defaults() {
    return [
        'ticker_ar' => '', 'ticker_en' => '',
        'offer_on' => false, 'offer_ar' => '', 'offer_en' => '', 'offer_link' => '',
        'reward_ar' => 'هدية خاصة من بلانيت على أول مشروع معنا', 'reward_en' => 'A special gift from Planet on your first project',
        'reward_at' => 6,
        'hide' => [], 'era' => 'now',
        'meta_pixel' => '', 'ga_id' => '',
        'updated' => '',
    ];
}
function onair_get() {
    $f = ONAIR_DIR . '/settings.json';
    $d = is_file($f) ? json_decode((string)file_get_contents($f), true) : null;
    return array_merge(onair_defaults(), is_array($d) ? $d : []);
}
function onair_put($d) {
    if (!is_dir(ONAIR_DIR)) { mkdir(ONAIR_DIR, 0750, true); }
    if (!is_file(ONAIR_DIR . '/.htaccess')) file_put_contents(ONAIR_DIR . '/.htaccess', "Require all denied\nDeny from all\n");
    $tmp = ONAIR_DIR . '/settings.json.tmp';
    file_put_contents($tmp, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
    rename($tmp, ONAIR_DIR . '/settings.json');
}
