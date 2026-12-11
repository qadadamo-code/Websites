<?php
/** Sends any due appointment reminders. Safe to call often (e.g. from a cron or uptime pinger); each reminder is sent once. */
require dirname(__DIR__) . '/inc/core.php';
json_out(['ok' => true, 'sent' => ad_reminders(true)]);
