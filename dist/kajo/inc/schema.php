<?php
// Versioned schema migrations. Append new steps; never edit an applied one.
declare(strict_types=1);

function kj_migrate(PDO $pdo): void
{
    $pdo->exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)');
    $ver = (int)($pdo->query("SELECT value FROM meta WHERE key='schema'")->fetchColumn() ?: 0);
    $steps = kj_schema_steps();
    if ($ver >= count($steps)) return;
    $pdo->beginTransaction();
    try {
        for ($i = $ver; $i < count($steps); $i++) {
            $step = $steps[$i];
            if (is_string($step)) $pdo->exec($step); else $step($pdo);
        }
        $pdo->prepare("INSERT INTO meta(key,value) VALUES('schema',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value")->execute([count($steps)]);
        $pdo->commit();
    } catch (Throwable $e) {
        $pdo->rollBack();
        throw $e;
    }
}

function kj_schema_steps(): array
{
    return [
        // 1: core tables
        <<<SQL
        CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE kv (key TEXT PRIMARY KEY, value TEXT);
        CREATE TABLE users (
            id INTEGER PRIMARY KEY, name TEXT NOT NULL, username TEXT UNIQUE NOT NULL, pass_hash TEXT NOT NULL,
            pin_hash TEXT, role TEXT NOT NULL DEFAULT 'cashier', perms TEXT DEFAULT '[]', phone TEXT,
            active INTEGER NOT NULL DEFAULT 1, must_change INTEGER NOT NULL DEFAULT 0, session_ver INTEGER NOT NULL DEFAULT 1,
            max_discount REAL NOT NULL DEFAULT 5, last_login TEXT, created_at TEXT NOT NULL
        );
        CREATE TABLE categories (
            id INTEGER PRIMARY KEY, name_ar TEXT NOT NULL, name_en TEXT NOT NULL DEFAULT '', line TEXT NOT NULL DEFAULT 'coffee',
            sort INTEGER NOT NULL DEFAULT 0, pos INTEGER NOT NULL DEFAULT 1, online INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1
        );
        CREATE TABLE products (
            id INTEGER PRIMARY KEY, cat_id INTEGER REFERENCES categories(id), kind TEXT NOT NULL DEFAULT 'product',
            name_ar TEXT NOT NULL, name_en TEXT NOT NULL DEFAULT '', desc_ar TEXT DEFAULT '', desc_en TEXT DEFAULT '',
            sku TEXT, barcode TEXT, plu TEXT, unit TEXT NOT NULL DEFAULT 'kg', price INTEGER NOT NULL DEFAULT 0, cost INTEGER NOT NULL DEFAULT 0,
            origin TEXT DEFAULT '', roast TEXT DEFAULT '', image TEXT DEFAULT '', presets TEXT DEFAULT '[]', components TEXT DEFAULT '[]',
            track INTEGER NOT NULL DEFAULT 1, reorder REAL NOT NULL DEFAULT 0, shelf_days INTEGER NOT NULL DEFAULT 0,
            pos INTEGER NOT NULL DEFAULT 1, online INTEGER NOT NULL DEFAULT 1, featured INTEGER NOT NULL DEFAULT 0,
            sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        );
        CREATE UNIQUE INDEX products_barcode ON products(barcode) WHERE barcode IS NOT NULL AND barcode <> '';
        CREATE UNIQUE INDEX products_plu ON products(plu) WHERE plu IS NOT NULL AND plu <> '';
        CREATE TABLE lots (
            id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), code TEXT NOT NULL,
            qty_in REAL NOT NULL, qty_left REAL NOT NULL, unit_cost INTEGER NOT NULL DEFAULT 0,
            made_on TEXT, expires_on TEXT, source TEXT DEFAULT '', note TEXT DEFAULT '', created_at TEXT NOT NULL
        );
        CREATE INDEX lots_product ON lots(product_id, qty_left);
        CREATE TABLE stock_moves (
            id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL REFERENCES products(id), lot_id INTEGER,
            qty REAL NOT NULL, unit_cost INTEGER NOT NULL DEFAULT 0, type TEXT NOT NULL, ref_type TEXT, ref_id INTEGER,
            note TEXT DEFAULT '', user_id INTEGER, at TEXT NOT NULL
        );
        CREATE INDEX moves_product ON stock_moves(product_id, at);
        CREATE TABLE suppliers (id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT, note TEXT, created_at TEXT NOT NULL);
        CREATE TABLE receipts_in (
            id INTEGER PRIMARY KEY, supplier_id INTEGER, ref TEXT, total INTEGER NOT NULL DEFAULT 0, paid INTEGER NOT NULL DEFAULT 0,
            note TEXT, user_id INTEGER, at TEXT NOT NULL
        );
        CREATE TABLE roasts (
            id INTEGER PRIMARY KEY, code TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'roast', in_product_id INTEGER NOT NULL, in_qty REAL NOT NULL,
            out_product_id INTEGER NOT NULL, out_qty REAL NOT NULL, loss_pct REAL NOT NULL DEFAULT 0, level TEXT DEFAULT '',
            unit_cost INTEGER NOT NULL DEFAULT 0, lot_id INTEGER, note TEXT, user_id INTEGER, at TEXT NOT NULL
        );
        CREATE TABLE customers (
            id INTEGER PRIMARY KEY, name TEXT, phone TEXT UNIQUE, email TEXT, address TEXT, points INTEGER NOT NULL DEFAULT 0,
            total_spent INTEGER NOT NULL DEFAULT 0, orders_count INTEGER NOT NULL DEFAULT 0, note TEXT, created_at TEXT NOT NULL
        );
        CREATE TABLE shifts (
            id INTEGER PRIMARY KEY, uuid TEXT UNIQUE, user_id INTEGER NOT NULL, device TEXT, opened_at TEXT NOT NULL, closed_at TEXT,
            opening_cash INTEGER NOT NULL DEFAULT 0, expected_cash INTEGER, counted_cash INTEGER, diff INTEGER, note TEXT, closed_by INTEGER
        );
        CREATE TABLE cash_moves (
            id INTEGER PRIMARY KEY, uuid TEXT UNIQUE, shift_id INTEGER NOT NULL, type TEXT NOT NULL, amount INTEGER NOT NULL, reason TEXT, user_id INTEGER, at TEXT NOT NULL
        );
        CREATE TABLE orders (
            id INTEGER PRIMARY KEY, uuid TEXT UNIQUE NOT NULL, code TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'pos',
            status TEXT NOT NULL, customer_id INTEGER, customer_name TEXT, customer_phone TEXT,
            cashier_id INTEGER, shift_id INTEGER, device TEXT,
            subtotal INTEGER NOT NULL DEFAULT 0, discount INTEGER NOT NULL DEFAULT 0, delivery_fee INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0,
            paid INTEGER NOT NULL DEFAULT 0, change_due INTEGER NOT NULL DEFAULT 0, cost INTEGER NOT NULL DEFAULT 0,
            fulfil TEXT DEFAULT 'counter', address TEXT, note TEXT, pay_method TEXT, pay_proof TEXT, track_key TEXT,
            void_reason TEXT, refund_of INTEGER, created_at TEXT NOT NULL, paid_at TEXT, updated_at TEXT NOT NULL
        );
        CREATE INDEX orders_created ON orders(created_at);
        CREATE INDEX orders_status ON orders(status, source);
        CREATE TABLE order_lines (
            id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL REFERENCES orders(id), product_id INTEGER, name TEXT NOT NULL, unit TEXT NOT NULL,
            qty REAL NOT NULL, price INTEGER NOT NULL, discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, cost INTEGER NOT NULL DEFAULT 0, note TEXT
        );
        CREATE INDEX lines_order ON order_lines(order_id);
        CREATE INDEX lines_product ON order_lines(product_id);
        CREATE TABLE payments (
            id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, method TEXT NOT NULL, amount INTEGER NOT NULL, ref TEXT, shift_id INTEGER, at TEXT NOT NULL
        );
        CREATE INDEX payments_order ON payments(order_id);
        CREATE TABLE audit (
            id INTEGER PRIMARY KEY, user_id INTEGER, action TEXT NOT NULL, entity TEXT, entity_id INTEGER, data TEXT, ip TEXT, at TEXT NOT NULL
        );
        CREATE INDEX audit_at ON audit(at);
        SQL,
        // 2: seed
        fn(PDO $pdo) => kj_seed($pdo),
        // 3: sample opening stock so the demo isn't all "sold out" (client replaces it with a real count)
        function (PDO $pdo) {
            $now = date('Y-m-d H:i:s'); $today = date('Y-m-d');
            $rows = $pdo->query("SELECT id, unit, cost, shelf_days, kind FROM products")->fetchAll(PDO::FETCH_ASSOC);
            $lot = $pdo->prepare('INSERT INTO lots(product_id,code,qty_in,qty_left,unit_cost,made_on,expires_on,source,note,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)');
            $mv = $pdo->prepare('INSERT INTO stock_moves(product_id,lot_id,qty,unit_cost,type,note,at) VALUES(?,?,?,?,?,?,?)');
            foreach ($rows as $p) {
                $qty = $p['kind'] === 'raw' ? 60.0 : ($p['unit'] === 'kg' ? 12.0 : 15.0);
                $exp = (int)$p['shelf_days'] > 0 ? date('Y-m-d', strtotime("$today +" . (int)$p['shelf_days'] . ' days')) : null;
                $lot->execute([$p['id'], date('ymd') . '-' . $p['id'] . '-0', $qty, $qty, (int)$p['cost'], $today, $exp, 'opening', 'رصيد تجريبي', $now]);
                $mv->execute([$p['id'], (int)$pdo->lastInsertId(), $qty, (int)$p['cost'], 'opening', 'رصيد تجريبي', $now]);
            }
        },
        // 4: phase 2: offers, scale labels, handover, accounting, HR, product photos/options
        fn(PDO $pdo) => kj_phase2($pdo),
        // 5: phase 3: warehouses, availability, customer profiles + addresses, coffee recipes, loyalty ledger, bundle offers, site videos
        fn(PDO $pdo) => kj_phase3($pdo),
        // 6: sample site videos (hero + reels) until the shop uploads its own from the dashboard
        function (PDO $pdo) {
            if ((int)$pdo->query('SELECT COUNT(*) FROM videos')->fetchColumn()) return;
            $v = $pdo->prepare('INSERT INTO videos(title_ar,title_en,src,poster,place,product_id,sort,created_at) VALUES(?,?,?,?,?,?,?,?)');
            $now = date('Y-m-d H:i:s');
            $pid = function (string $name) use ($pdo) { $st = $pdo->prepare('SELECT id FROM products WHERE name_ar=? LIMIT 1'); $st->execute([$name]); $x = $st->fetchColumn(); return $x ? (int)$x : null; };
            $v->execute(['من المحمصة للكيس', 'From the roaster to the bag', 'assets/video/hero.mp4', 'assets/video/hero.webp', 'hero', null, 0, $now]);
            $v->execute(['دفعة البن النهارده', "Today's coffee batch", 'assets/video/reel-coffee.mp4', 'assets/video/reel-coffee.webp', 'reel', $pid('برازيلي وسط'), 1, $now]);
            $v->execute(['كاچو محمص على الهادي', 'Slow-roasted cashews', 'assets/video/reel-cashew.mp4', 'assets/video/reel-cashew.webp', 'reel', $pid('كاچو W240 محمص'), 2, $now]);
            $v->execute(['عسل خام زي ما هو', 'Raw honey, as it is', 'assets/video/reel-honey.mp4', 'assets/video/reel-honey.webp', 'reel', $pid('عسل موالح خام 450 جم'), 3, $now]);
        },
        // 7: weighs printed on the external Rongta scale, pulled by the bridge; the cashier adds them to any open invoice
        <<<SQL
        CREATE TABLE scale_weighs (
            id INTEGER PRIMARY KEY AUTOINCREMENT, ext TEXT NOT NULL UNIQUE, plu TEXT, product_id INTEGER, name TEXT,
            grams INTEGER NOT NULL DEFAULT 0, unit_price INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL DEFAULT 0,
            weighed_at TEXT, received_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', taken_by TEXT, taken_at TEXT, order_id INTEGER, raw TEXT
        );
        CREATE INDEX scale_weighs_st ON scale_weighs(status, received_at);
        SQL,
        // 8: delivery: ordering apps / delivery companies (contracts, commissions, settlements), drivers as employees with live location
        function (PDO $pdo) { require_once __DIR__ . '/delivery.php'; kj_delivery_schema($pdo); },
        // 9: accounting phase 1 (tree chart, mapping, branches, cost centers, periods, approvals)
        function (PDO $pdo) { require_once __DIR__ . '/acct.php'; kj_acct_schema($pdo); },
        // 10: cashier controls (approvals, credit notes, partial returns, shift review)
        function (PDO $pdo) { require_once __DIR__ . '/posctl.php'; kj_posctl_schema($pdo); },
        // 11: receipt/payment vouchers, banks, party statements, journal editing
        function (PDO $pdo) { require_once __DIR__ . '/vouchers.php'; kj_vouchers_schema($pdo); },
        // 12: QA fixes: unambiguous opening hours (old «12 م» read as noon while the English said midnight). Only replaces the untouched sample text.
        function (PDO $pdo) {
            $st = $pdo->prepare("UPDATE settings SET value=? WHERE key=? AND value=?");
            $st->execute([json_encode('يوميًا من 10 صباحًا لـ 12 منتصف الليل', JSON_UNESCAPED_UNICODE), 'hours_ar', json_encode('يوميًا 10 ص – 12 م', JSON_UNESCAPED_UNICODE)]);
            $st->execute([json_encode('Daily 10 AM – 12 midnight', JSON_UNESCAPED_UNICODE), 'hours_en', json_encode('Daily 10 AM – 12 AM', JSON_UNESCAPED_UNICODE)]);
        },
        // 13: handover: the shop owner's own account (temporary password, must change it on first login); live driver tracking is off
        function (PDO $pdo) {
            $st = $pdo->prepare('SELECT COUNT(*) FROM users WHERE username=?'); $st->execute(['saqr']);
            if (!(int)$st->fetchColumn()) {
                $pdo->prepare("INSERT INTO users(name,username,pass_hash,role,must_change,max_discount,created_at) VALUES(?,?,?,?,1,100,?)")
                    ->execute(['محمد صقر', 'saqr', '$2y$10$62ke49ucgLlsh1nzD//1iO88lMXh1sYKQyCgr6Nw3VJ4ZnCaryy2.', 'owner', date('Y-m-d H:i:s')]);
            }
            $pdo->exec("INSERT INTO settings(key,value) VALUES('order_eta_delivery','60') ON CONFLICT(key) DO NOTHING");
            $pdo->exec("INSERT INTO settings(key,value) VALUES('order_eta_pickup','20') ON CONFLICT(key) DO NOTHING");
        },
        // 14: purchase orders to suppliers (draft -> approved -> partial/received), receiving goes through receipts_in + stock lots + journal
        function (PDO $pdo) {
            $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS purchase_orders (
                id INTEGER PRIMARY KEY, code TEXT NOT NULL, supplier_id INTEGER REFERENCES suppliers(id), status TEXT NOT NULL DEFAULT 'draft',
                wh_id INTEGER, expected_on TEXT, note TEXT, total INTEGER NOT NULL DEFAULT 0, user_id INTEGER, approved_by INTEGER,
                approved_at TEXT, created_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS po_lines (
                id INTEGER PRIMARY KEY, po_id INTEGER NOT NULL REFERENCES purchase_orders(id), product_id INTEGER NOT NULL REFERENCES products(id),
                qty REAL NOT NULL, received REAL NOT NULL DEFAULT 0, unit_cost INTEGER NOT NULL DEFAULT 0
            );
            CREATE INDEX IF NOT EXISTS po_lines_po ON po_lines(po_id);
            SQL);
        },
        // 15: WhatsApp notifications log (Cloud API when connected, otherwise 'off' = cashier sends with the wa.me button)
        function (PDO $pdo) {
            $pdo->exec("CREATE TABLE IF NOT EXISTS wa_log (id INTEGER PRIMARY KEY, order_id INTEGER, to_phone TEXT NOT NULL, event TEXT NOT NULL, body TEXT NOT NULL, status TEXT NOT NULL, error TEXT, at TEXT NOT NULL, sent_at TEXT)");
            $pdo->exec("CREATE INDEX IF NOT EXISTS wa_log_at ON wa_log(at)");
        },
        // 16: ETA e-receipts (one row per paid sale, chained by previousUUID per POS serial) + EGS item code per product
        function (PDO $pdo) {
            $pdo->exec("CREATE TABLE IF NOT EXISTS eta_receipts (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL UNIQUE, pos_serial TEXT NOT NULL, receipt_number TEXT NOT NULL, uuid TEXT NOT NULL, prev_uuid TEXT, json TEXT NOT NULL, status TEXT NOT NULL, submission_uuid TEXT, long_id TEXT, error TEXT, at TEXT NOT NULL, sent_at TEXT)");
            $cols = array_column($pdo->query('PRAGMA table_info(products)')->fetchAll(PDO::FETCH_ASSOC), 'name');
            if (!in_array('eta_code', $cols, true)) $pdo->exec("ALTER TABLE products ADD COLUMN eta_code TEXT NOT NULL DEFAULT ''");
        },
    ];
}

/** Step 8. Everything starts empty: the management defines partners, zones and drivers from the dashboard. */
function kj_delivery_schema(PDO $pdo): void
{
    $pdo->exec(<<<SQL
    CREATE TABLE delivery_partners (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'orders', phone TEXT, contact TEXT, email TEXT,
        contract_no TEXT, contract_from TEXT, contract_to TEXT, commission_pct REAL NOT NULL DEFAULT 0, fee_per_order INTEGER NOT NULL DEFAULT 0,
        collects_cash INTEGER NOT NULL DEFAULT 0, settle_days INTEGER NOT NULL DEFAULT 7, store_ref TEXT, account_id INTEGER,
        active INTEGER NOT NULL DEFAULT 1, note TEXT, created_at TEXT NOT NULL
    );
    CREATE TABLE delivery_zones (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, fee INTEGER NOT NULL DEFAULT 0, driver_fee INTEGER NOT NULL DEFAULT 0, courier_fee INTEGER NOT NULL DEFAULT 0,
        min_order INTEGER NOT NULL DEFAULT 0, eta_min INTEGER NOT NULL DEFAULT 45, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE delivery_events (id INTEGER PRIMARY KEY, order_id INTEGER NOT NULL, status TEXT NOT NULL, at TEXT NOT NULL, user_id INTEGER, emp_id INTEGER, lat REAL, lng REAL, note TEXT);
    CREATE INDEX delivery_events_o ON delivery_events(order_id);
    CREATE TABLE driver_pings (id INTEGER PRIMARY KEY, emp_id INTEGER NOT NULL, order_id INTEGER, lat REAL NOT NULL, lng REAL NOT NULL, acc REAL, at TEXT NOT NULL);
    CREATE INDEX driver_pings_e ON driver_pings(emp_id, at);
    CREATE TABLE delivery_settlements (
        id INTEGER PRIMARY KEY, kind TEXT NOT NULL, ref_id INTEGER NOT NULL, amount INTEGER NOT NULL, account_id INTEGER, journal_id INTEGER, note TEXT, at TEXT NOT NULL, user_id INTEGER
    );
    ALTER TABLE employees ADD COLUMN is_driver INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE employees ADD COLUMN vehicle TEXT;
    ALTER TABLE employees ADD COLUMN plate TEXT;
    ALTER TABLE employees ADD COLUMN license_no TEXT;
    ALTER TABLE employees ADD COLUMN license_exp TEXT;
    ALTER TABLE employees ADD COLUMN driver_fee INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE employees ADD COLUMN driver_token TEXT;
    ALTER TABLE employees ADD COLUMN driver_on INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE employees ADD COLUMN last_lat REAL;
    ALTER TABLE employees ADD COLUMN last_lng REAL;
    ALTER TABLE employees ADD COLUMN last_seen TEXT;
    ALTER TABLE orders ADD COLUMN channel TEXT;
    ALTER TABLE orders ADD COLUMN partner_id INTEGER;
    ALTER TABLE orders ADD COLUMN ext_ref TEXT;
    ALTER TABLE orders ADD COLUMN zone_id INTEGER;
    ALTER TABLE orders ADD COLUMN driver_id INTEGER;
    ALTER TABLE orders ADD COLUMN courier_id INTEGER;
    ALTER TABLE orders ADD COLUMN dlv_status TEXT;
    ALTER TABLE orders ADD COLUMN cod INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE orders ADD COLUMN driver_fee INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE orders ADD COLUMN courier_fee INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE orders ADD COLUMN commission INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE orders ADD COLUMN assigned_at TEXT;
    ALTER TABLE orders ADD COLUMN picked_at TEXT;
    ALTER TABLE orders ADD COLUMN delivered_at TEXT;
    CREATE INDEX orders_dlv ON orders(fulfil, dlv_status);
    ALTER TABLE payroll ADD COLUMN delivery INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE payroll ADD COLUMN deliveries INTEGER NOT NULL DEFAULT 0;
    SQL);
    $acc = $pdo->prepare('INSERT OR IGNORE INTO accounts(code,name,type,parent_code,is_cash,system) VALUES(?,?,?,?,0,1)');
    foreach ([['1160', 'نقدية مع المناديب (تحت التحصيل)', 'asset', '1000'], ['1450', 'شركات الطلبات والتوصيل', 'asset', '1000'],
        ['6710', 'عمولات تطبيقات الطلبات', 'expense', '6000'], ['6720', 'رسوم شركات التوصيل', 'expense', '6000']] as $a) $acc->execute($a);
    // Active website orders that are already waiting for delivery join the delivery board.
    $pdo->exec("UPDATE orders SET dlv_status='new', channel='site' WHERE source='online' AND fulfil='delivery' AND status IN ('pending','accepted','ready','out')");
    $pdo->exec("UPDATE orders SET channel=CASE WHEN source='online' THEN 'site' ELSE 'store' END WHERE channel IS NULL");
}

function kj_seed(PDO $pdo): void
{
    $now = date('Y-m-d H:i:s');
    $ins = function (string $t, array $r) use ($pdo) {
        $c = array_keys($r);
        $pdo->prepare("INSERT INTO $t (" . implode(',', $c) . ') VALUES (' . implode(',', array_fill(0, count($c), '?')) . ')')->execute(array_values($r));
        return (int)$pdo->lastInsertId();
    };

    // Initial accounts (hashes only; passwords were handed to the owner, who must change them on first login).
    $ins('users', ['name' => 'المالك', 'username' => 'admin', 'pass_hash' => '$2y$10$.VFI52TsdY5BebsVEATBxevLHZIpO7DSVDZ.2zek00AEKLJ107QM.', 'role' => 'owner', 'must_change' => 1, 'max_discount' => 100, 'created_at' => $now]);
    $ins('users', ['name' => 'كاشير 1', 'username' => 'cashier', 'pass_hash' => '$2y$10$5MGQX9zdIVuOf6gvRbCnvOrn54j4qO5jnQk7cdKvqzQeDQvw6UbYe', 'role' => 'cashier', 'must_change' => 1, 'max_discount' => 5, 'created_at' => $now]);

    $settings = [
        'store_name_ar' => 'كاچو و بن', 'store_name_en' => 'Kajo & Bon',
        'tagline_ar' => 'محمصة البن والمكسرات والعسل', 'tagline_en' => 'Coffee, nuts & honey roastery',
        'phone' => '01203101104', 'whatsapp' => '201203101104', 'address_ar' => 'العنوان يتحدد قبل الافتتاح', 'address_en' => 'Address to be confirmed',
        'hours_ar' => 'يوميًا من 10 صباحًا لـ 12 منتصف الليل', 'hours_en' => 'Daily 10 AM – 12 midnight',
        'receipt_footer' => 'شكرًا. نستناك الدفعة الجاية.', 'tax_reg' => '', 'currency' => 'ج.م',
        'scale_prefixes' => ['20', '21'], 'scale_mode' => 'weight', // EAN-13: PP + PLU(5) + grams(5) + check
        'points_per_egp' => 0.1, 'point_value' => 10, // 1 point per 10 EGP; 1 point = 0.10 EGP
        'delivery_fee' => 4000, 'online_min' => 15000, 'online_open' => true,
        'pay_methods' => ['cash' => 'كاش', 'card' => 'فيزا', 'instapay' => 'InstaPay', 'vfcash' => 'فودافون كاش'],
        'instapay_handle' => 'kajobon@instapay', 'vfcash_number' => '01203101104',
        'max_discount_default' => 5, 'device_seq' => 0,
    ];
    foreach ($settings as $k => $v) $pdo->prepare('INSERT INTO settings(key,value) VALUES(?,?)')->execute([$k, json_encode($v, JSON_UNESCAPED_UNICODE)]);

    $cats = [
        ['بن محمص', 'Roasted coffee', 'coffee', 1, 1],
        ['بن محوّج وتركي', 'Turkish & spiced', 'coffee', 2, 1],
        ['كاچو', 'Cashew', 'nuts', 3, 1],
        ['مكسرات', 'Nuts', 'nuts', 4, 1],
        ['عسل', 'Honey', 'honey', 5, 1],
        ['هدايا وعلب', 'Gifts & boxes', 'gifts', 6, 1],
        ['خامات', 'Raw materials', 'raw', 9, 0],
    ];
    $catId = [];
    foreach ($cats as [$ar, $en, $line, $sort, $online]) $catId[$ar] = $ins('categories', ['name_ar' => $ar, 'name_en' => $en, 'line' => $line, 'sort' => $sort, 'online' => $online, 'pos' => $line === 'raw' ? 0 : 1]);

    $w = json_encode([100, 250, 500, 1000]);
    // [cat, ar, en, unit, price EGP, cost EGP, plu, origin, roast, desc_ar, desc_en, shelf_days, kind]
    $products = [
        ['بن محمص', 'برازيلي وسط', 'Brazilian medium', 'kg', 820, 520, '00101', 'البرازيل', 'وسط', 'متوازن وناعم، شوكولاتة وبندق.', 'Smooth and balanced: chocolate, hazelnut.', 30],
        ['بن محمص', 'كولومبي سوبريمو', 'Colombian Supremo', 'kg', 980, 640, '00102', 'كولومبيا', 'وسط', 'حموضة لطيفة وطعم كراميل.', 'Bright acidity, caramel finish.', 30],
        ['بن محمص', 'إثيوبي يرجاتشيف', 'Ethiopian Yirgacheffe', 'kg', 1180, 780, '00103', 'إثيوبيا', 'فاتح', 'زهري وفواكه، للمحبين الحقيقيين.', 'Floral and fruity.', 30],
        ['بن محمص', 'إسبريسو بلند', 'Espresso blend', 'kg', 900, 580, '00104', 'خلطة', 'غامق', 'كريما تقيلة وطعم جريء.', 'Heavy crema, bold taste.', 30],
        ['بن محوّج وتركي', 'تركي سادة', 'Turkish plain', 'kg', 760, 480, '00201', 'البرازيل', 'وسط', 'مطحون ناعم للكنكة.', 'Fine ground for cezve.', 30],
        ['بن محوّج وتركي', 'تركي محوّج', 'Turkish with cardamom', 'kg', 840, 520, '00202', 'البرازيل', 'وسط', 'محوّج بحبهان طازة.', 'With fresh cardamom.', 30],
        ['بن محوّج وتركي', 'تحويجة كاچو و بن', 'House spice mix', 'kg', 1100, 650, '00203', '', '', 'خلطة البيت للقهوة.', 'Our house coffee spice.', 90],
        ['كاچو', 'كاچو W240 محمص', 'Cashew W240 roasted', 'kg', 1250, 860, '00301', 'فيتنام', '', 'الحباية الكبيرة للضيافة.', 'Large kernels for guests.', 60],
        ['كاچو', 'كاچو W320 محمص', 'Cashew W320 roasted', 'kg', 1080, 740, '00302', 'فيتنام', '', 'للأكل اليومي.', 'For everyday snacking.', 60],
        ['كاچو', 'كاچو بالعسل', 'Honey cashew', 'kg', 1380, 900, '00303', '', '', 'كاچو محمص بالعسل.', 'Roasted with honey.', 45],
        ['كاچو', 'كاچو مملح', 'Salted cashew', 'kg', 1200, 820, '00304', '', '', 'محمص على الهادي ومملح خفيف.', 'Slow roasted, lightly salted.', 60],
        ['مكسرات', 'لوز محمص', 'Roasted almonds', 'kg', 900, 620, '00401', 'أمريكا', '', '', '', 60],
        ['مكسرات', 'بندق محمص', 'Roasted hazelnuts', 'kg', 950, 650, '00402', 'تركيا', '', '', '', 60],
        ['مكسرات', 'فستق حلبي', 'Pistachios', 'kg', 1450, 1050, '00403', 'إيران', '', '', '', 60],
        ['مكسرات', 'عين جمل', 'Walnuts', 'kg', 880, 600, '00404', 'تشيلي', '', '', '', 60],
        ['مكسرات', 'مكسرات مشكلة', 'Mixed nuts', 'kg', 1050, 720, '00405', '', '', '', '', 45],
    ];
    $sort = 0;
    foreach ($products as $p) {
        [$cat, $ar, $en, $unit, $price, $cost, $plu, $origin, $roast, $dar, $den, $shelf] = $p;
        $ins('products', ['cat_id' => $catId[$cat], 'name_ar' => $ar, 'name_en' => $en, 'unit' => $unit, 'price' => $price * 100, 'cost' => $cost * 100,
            'plu' => $plu, 'barcode' => null, 'origin' => $origin, 'roast' => $roast, 'desc_ar' => $dar, 'desc_en' => $den, 'presets' => $w,
            'shelf_days' => $shelf, 'reorder' => 5, 'sort' => ++$sort, 'featured' => in_array($plu, ['00101', '00301', '00303'], true) ? 1 : 0, 'created_at' => $now, 'updated_at' => $now]);
    }
    $pcs = [
        ['عسل', 'عسل موالح خام 450 جم', 'Raw citrus honey 450 g', 260, 170, '6224000000011', 'مصر', 'العسل الطبيعي بيجمّد في البرد. ده دليل، مش عيب.', 'Natural honey crystallises in the cold.', 365],
        ['عسل', 'عسل برسيم 450 جم', 'Clover honey 450 g', 220, 140, '6224000000028', 'مصر', '', '', 365],
        ['عسل', 'عسل سدر 450 جم', 'Sidr honey 450 g', 650, 450, '6224000000035', 'اليمن', '', '', 365],
        ['هدايا وعلب', 'علبة هدايا كاچو و بن', 'Kajo & Bon gift box', 1450, 980, '6224000000042', '', 'بن 250 جم + كاچو 250 جم + عسل 450 جم في علبة.', 'Coffee 250 g + cashew 250 g + honey jar.', 60],
        ['هدايا وعلب', 'علبة الياميش', 'Yamish box', 1200, 800, '6224000000059', '', 'ياميش متعبي ومتغلف بإيدينا.', 'Hand-packed Ramadan box.', 60],
    ];
    foreach ($pcs as [$cat, $ar, $en, $price, $cost, $bc, $origin, $dar, $den, $shelf]) {
        $ins('products', ['cat_id' => $catId[$cat], 'name_ar' => $ar, 'name_en' => $en, 'unit' => 'pc', 'price' => $price * 100, 'cost' => $cost * 100,
            'barcode' => $bc, 'origin' => $origin, 'desc_ar' => $dar, 'desc_en' => $den, 'presets' => '[]', 'shelf_days' => $shelf, 'reorder' => 6,
            'sort' => ++$sort, 'featured' => $bc === '6224000000042' ? 1 : 0, 'created_at' => $now, 'updated_at' => $now]);
    }
    foreach ([['بن أخضر برازيلي', 'Green coffee — Brazil', 380], ['بن أخضر كولومبي', 'Green coffee — Colombia', 480], ['بن أخضر إثيوبي', 'Green coffee — Ethiopia', 600], ['كاچو خام W240', 'Raw cashew W240', 720], ['كاچو خام W320', 'Raw cashew W320', 620]] as [$ar, $en, $cost]) {
        $ins('products', ['cat_id' => $catId['خامات'], 'kind' => 'raw', 'name_ar' => $ar, 'name_en' => $en, 'unit' => 'kg', 'price' => 0, 'cost' => $cost * 100,
            'pos' => 0, 'online' => 0, 'reorder' => 20, 'sort' => ++$sort, 'created_at' => $now, 'updated_at' => $now]);
    }
}


function kj_phase2(PDO $pdo): void
{
    $now = date('Y-m-d H:i:s');
    $pdo->exec(<<<SQL
    ALTER TABLE products ADD COLUMN sale_price INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE products ADD COLUMN sale_from TEXT;
    ALTER TABLE products ADD COLUMN sale_to TEXT;
    ALTER TABLE products ADD COLUMN tiers TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE products ADD COLUMN options TEXT NOT NULL DEFAULT '[]';
    ALTER TABLE products ADD COLUMN badge TEXT NOT NULL DEFAULT '';
    ALTER TABLE products ADD COLUMN note_hint TEXT NOT NULL DEFAULT '';
    ALTER TABLE shifts ADD COLUMN denoms TEXT;
    ALTER TABLE shifts ADD COLUMN handover_from TEXT;
    ALTER TABLE shifts ADD COLUMN handover_amount INTEGER;
    ALTER TABLE orders ADD COLUMN offer_id INTEGER;
    ALTER TABLE orders ADD COLUMN coupon TEXT;
    ALTER TABLE receipts_in ADD COLUMN paid_from INTEGER;
    CREATE TABLE offers (
        id INTEGER PRIMARY KEY, name_ar TEXT NOT NULL, name_en TEXT NOT NULL DEFAULT '', kind TEXT NOT NULL DEFAULT 'pct', value REAL NOT NULL DEFAULT 0,
        scope TEXT NOT NULL DEFAULT 'all', target_id INTEGER, min_total INTEGER NOT NULL DEFAULT 0, code TEXT, starts TEXT, ends TEXT,
        pos INTEGER NOT NULL DEFAULT 1, online INTEGER NOT NULL DEFAULT 1, active INTEGER NOT NULL DEFAULT 1, max_uses INTEGER NOT NULL DEFAULT 0,
        uses INTEGER NOT NULL DEFAULT 0, show_banner INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
    );
    CREATE TABLE scale_labels (
        id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, product_id INTEGER NOT NULL, qty REAL NOT NULL, unit_price INTEGER NOT NULL,
        discount INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, note TEXT, user_id INTEGER, device TEXT, printed_at TEXT NOT NULL,
        order_id INTEGER, used_at TEXT, status TEXT NOT NULL DEFAULT 'printed'
    );
    CREATE INDEX scale_labels_at ON scale_labels(printed_at);
    CREATE TABLE accounts (
        id INTEGER PRIMARY KEY, code TEXT UNIQUE NOT NULL, name TEXT NOT NULL, type TEXT NOT NULL, parent_code TEXT,
        is_cash INTEGER NOT NULL DEFAULT 0, system INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1
    );
    CREATE TABLE journal (id INTEGER PRIMARY KEY, at TEXT NOT NULL, ref_type TEXT, ref_id INTEGER, memo TEXT, user_id INTEGER, created_at TEXT NOT NULL);
    CREATE INDEX journal_at ON journal(at);
    CREATE INDEX journal_ref ON journal(ref_type, ref_id);
    CREATE TABLE journal_lines (id INTEGER PRIMARY KEY, journal_id INTEGER NOT NULL, account_id INTEGER NOT NULL, debit INTEGER NOT NULL DEFAULT 0, credit INTEGER NOT NULL DEFAULT 0, note TEXT);
    CREATE INDEX jl_account ON journal_lines(account_id);
    CREATE INDEX jl_journal ON journal_lines(journal_id);
    CREATE TABLE expenses (
        id INTEGER PRIMARY KEY, at TEXT NOT NULL, account_id INTEGER NOT NULL, amount INTEGER NOT NULL, paid_from INTEGER NOT NULL,
        supplier_id INTEGER, shift_id INTEGER, note TEXT, attachment TEXT, user_id INTEGER, journal_id INTEGER, created_at TEXT NOT NULL
    );
    CREATE TABLE supplier_payments (id INTEGER PRIMARY KEY, supplier_id INTEGER NOT NULL, amount INTEGER NOT NULL, paid_from INTEGER NOT NULL, note TEXT, at TEXT NOT NULL, user_id INTEGER, journal_id INTEGER);
    CREATE TABLE employees (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, phone TEXT, job TEXT, national_id TEXT, salary INTEGER NOT NULL DEFAULT 0, pay_type TEXT NOT NULL DEFAULT 'monthly',
        work_hours REAL NOT NULL DEFAULT 8, hire_date TEXT, user_id INTEGER, clock_pin TEXT, active INTEGER NOT NULL DEFAULT 1, note TEXT, created_at TEXT NOT NULL
    );
    CREATE TABLE attendance (id INTEGER PRIMARY KEY, employee_id INTEGER NOT NULL, in_at TEXT NOT NULL, out_at TEXT, minutes INTEGER, source TEXT DEFAULT 'pos', note TEXT);
    CREATE INDEX att_emp ON attendance(employee_id, in_at);
    CREATE TABLE advances (id INTEGER PRIMARY KEY, employee_id INTEGER NOT NULL, amount INTEGER NOT NULL, at TEXT NOT NULL, note TEXT, paid_from INTEGER, payroll_id INTEGER, journal_id INTEGER, user_id INTEGER);
    CREATE TABLE payroll (
        id INTEGER PRIMARY KEY, month TEXT NOT NULL, employee_id INTEGER NOT NULL, base INTEGER NOT NULL DEFAULT 0, days REAL NOT NULL DEFAULT 0, hours REAL NOT NULL DEFAULT 0,
        bonus INTEGER NOT NULL DEFAULT 0, deductions INTEGER NOT NULL DEFAULT 0, advances INTEGER NOT NULL DEFAULT 0, net INTEGER NOT NULL DEFAULT 0,
        paid INTEGER NOT NULL DEFAULT 0, paid_at TEXT, paid_from INTEGER, journal_id INTEGER, note TEXT, UNIQUE(month, employee_id)
    );
    SQL);

    $acc = $pdo->prepare('INSERT INTO accounts(code,name,type,parent_code,is_cash,system) VALUES(?,?,?,?,?,1)');
    foreach ([
        ['1000', 'الأصول', 'asset', null, 0], ['1100', 'نقدية الدرج (الكاشير)', 'asset', '1000', 1], ['1110', 'الخزنة الرئيسية', 'asset', '1000', 1],
        ['1120', 'البنك', 'asset', '1000', 1], ['1130', 'محفظة InstaPay', 'asset', '1000', 1], ['1140', 'فودافون كاش', 'asset', '1000', 1],
        ['1150', 'ماكينة الفيزا (تسويات)', 'asset', '1000', 1], ['1200', 'المخزون', 'asset', '1000', 0], ['1300', 'سلف الموظفين', 'asset', '1000', 0], ['1400', 'عملاء آجل', 'asset', '1000', 0],
        ['2000', 'الخصوم', 'liability', null, 0], ['2100', 'الموردين', 'liability', '2000', 0], ['2200', 'رواتب مستحقة', 'liability', '2000', 0], ['2300', 'ضرائب مستحقة', 'liability', '2000', 0],
        ['3000', 'حقوق الملكية', 'equity', null, 0], ['3100', 'رأس المال', 'equity', '3000', 0], ['3200', 'مسحوبات المالك', 'equity', '3000', 0], ['3300', 'أرباح محتجزة', 'equity', '3000', 0],
        ['4000', 'الإيرادات', 'income', null, 0], ['4100', 'المبيعات', 'income', '4000', 0], ['4200', 'رسوم التوصيل', 'income', '4000', 0], ['4900', 'مرتجعات المبيعات', 'income', '4000', 0],
        ['5000', 'تكلفة المبيعات', 'expense', null, 0], ['5100', 'تكلفة البضاعة المباعة', 'expense', '5000', 0], ['5200', 'هالك وتسويات جرد', 'expense', '5000', 0],
        ['6000', 'المصروفات', 'expense', null, 0], ['6100', 'إيجار', 'expense', '6000', 0], ['6200', 'رواتب وأجور', 'expense', '6000', 0], ['6300', 'كهرباء ومياه وغاز', 'expense', '6000', 0],
        ['6400', 'تغليف وأكياس وعلب', 'expense', '6000', 0], ['6500', 'تسويق وإعلانات', 'expense', '6000', 0], ['6600', 'صيانة', 'expense', '6000', 0], ['6700', 'مواصلات وتوصيل', 'expense', '6000', 0],
        ['6800', 'عمولات بنكية ودفع إلكتروني', 'expense', '6000', 0], ['6850', 'عجز وزيادة الخزينة', 'expense', '6000', 0], ['6900', 'مصروفات متنوعة', 'expense', '6000', 0],
    ] as $a) $acc->execute($a);

    // Opening entry for the sample stock so the balance sheet balances.
    $stockVal = (int)$pdo->query("SELECT COALESCE(SUM(qty_left*unit_cost),0) FROM lots")->fetchColumn();
    if ($stockVal > 0) {
        $pdo->prepare('INSERT INTO journal(at,ref_type,memo,created_at) VALUES(?,?,?,?)')->execute([$now, 'opening', 'رصيد المخزون الافتتاحي (تجريبي)', $now]);
        $jid = (int)$pdo->lastInsertId();
        $id = fn($c) => (int)$pdo->query("SELECT id FROM accounts WHERE code='$c'")->fetchColumn();
        $l = $pdo->prepare('INSERT INTO journal_lines(journal_id,account_id,debit,credit) VALUES(?,?,?,?)');
        $l->execute([$jid, $id('1200'), $stockVal, 0]);
        $l->execute([$jid, $id('3100'), 0, $stockVal]);
    }

    // Real photos + options + sample offers/tiers.
    $grind = json_encode([['name' => 'الطحن', 'name_en' => 'Grind', 'choices' => ['حبوب كاملة', 'إسبريسو', 'فلتر / V60', 'فرنساوي', 'تركي ناعم']]], JSON_UNESCAPED_UNICODE);
    foreach ($pdo->query("SELECT p.id, p.plu, p.barcode, c.line, c.name_ar cat FROM products p LEFT JOIN categories c ON c.id=p.cat_id WHERE p.kind<>'raw'")->fetchAll(PDO::FETCH_ASSOC) as $p) {
        $img = is_file(KJ_ROOT . '/assets/products/p' . $p['id'] . '.webp') ? 'assets/products/p' . $p['id'] . '.webp' : '';
        $set = ['image' => $img];
        if ($p['cat'] === 'بن محمص') { $set['options'] = $grind; $set['note_hint'] = 'مثلًا: طحن متوسط، تغليف هدية'; }
        if ($p['line'] === 'nuts') $set['tiers'] = json_encode([['min' => 2, 'pct' => 5], ['min' => 5, 'pct' => 10]]);
        $cols = implode(',', array_map(fn($k) => "$k=?", array_keys($set)));
        $pdo->prepare("UPDATE products SET $cols WHERE id=? AND (image IS NULL OR image='')")->execute([...array_values($set), $p['id']]);
    }
    $pdo->exec("UPDATE products SET sale_price=1150*100, badge='عرض' WHERE plu='00301'");
    $pdo->exec("UPDATE products SET badge='جديد' WHERE plu='00303'");
    $o = $pdo->prepare('INSERT INTO offers(name_ar,name_en,kind,value,scope,target_id,min_total,code,pos,online,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?)');
    $o->execute(['توصيل مجاني للطلبات فوق 1,000 ج.م', 'Free delivery over EGP 1,000', 'free_delivery', 0, 'all', null, 100000, null, 0, 1, $now]);
    $o->execute(['خصم 10% بكود KAJO10', '10% off with code KAJO10', 'pct', 10, 'all', null, 30000, 'KAJO10', 1, 1, $now]);
    $pdo->prepare('INSERT INTO employees(name,phone,job,salary,hire_date,created_at) VALUES(?,?,?,?,?,?)')->execute(['موظف تجريبي', '01000000000', 'كاشير', 600000, date('Y-m-d'), $now]);

    $set = $pdo->prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value");
    foreach ([
        'scale_label_mode' => 'serial', 'scale_label_size' => '58x40', 'receipt_width' => '80', 'receipt_qr' => true,
        'receipt_footer' => 'شكرًا لزيارتك · تاريخ التحميص على كل كيس', 'denoms' => [200, 100, 50, 20, 10, 5, 1, 0.5, 0.25],
        'pay_accounts' => ['cash' => '1100', 'card' => '1150', 'instapay' => '1130', 'vfcash' => '1140'],
    ] as $k => $v) $set->execute([$k, json_encode($v, JSON_UNESCAPED_UNICODE)]);
}


function kj_phase3(PDO $pdo): void
{
    $now = date('Y-m-d H:i:s');
    $pdo->exec(<<<SQL
    CREATE TABLE warehouses (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, code TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'store', address TEXT DEFAULT '',
        sells INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, note TEXT DEFAULT '', created_at TEXT NOT NULL
    );
    ALTER TABLE lots ADD COLUMN wh_id INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE stock_moves ADD COLUMN wh_id INTEGER NOT NULL DEFAULT 1;
    CREATE INDEX moves_wh ON stock_moves(wh_id, product_id);
    CREATE INDEX lots_wh ON lots(wh_id, product_id, qty_left);
    ALTER TABLE receipts_in ADD COLUMN wh_id INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE roasts ADD COLUMN wh_id INTEGER NOT NULL DEFAULT 1;
    CREATE TABLE transfers (
        id INTEGER PRIMARY KEY, code TEXT NOT NULL, from_wh INTEGER NOT NULL, to_wh INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'sent',
        note TEXT DEFAULT '', value INTEGER NOT NULL DEFAULT 0, user_id INTEGER, received_by INTEGER, at TEXT NOT NULL, received_at TEXT
    );
    CREATE TABLE transfer_lines (id INTEGER PRIMARY KEY, transfer_id INTEGER NOT NULL, product_id INTEGER NOT NULL, qty REAL NOT NULL, received REAL, unit_cost INTEGER NOT NULL DEFAULT 0, lots TEXT DEFAULT '[]');
    CREATE TABLE counts (
        id INTEGER PRIMARY KEY, code TEXT NOT NULL, wh_id INTEGER NOT NULL, cat_id INTEGER, status TEXT NOT NULL DEFAULT 'open', blind INTEGER NOT NULL DEFAULT 0,
        note TEXT DEFAULT '', value_diff INTEGER NOT NULL DEFAULT 0, user_id INTEGER, posted_by INTEGER, created_at TEXT NOT NULL, posted_at TEXT
    );
    CREATE TABLE count_lines (id INTEGER PRIMARY KEY, count_id INTEGER NOT NULL, product_id INTEGER NOT NULL, expected REAL NOT NULL DEFAULT 0, counted REAL, unit_cost INTEGER NOT NULL DEFAULT 0, UNIQUE(count_id, product_id));

    ALTER TABLE products ADD COLUMN avail TEXT NOT NULL DEFAULT '';
    ALTER TABLE products ADD COLUMN video TEXT NOT NULL DEFAULT '';
    ALTER TABLE products ADD COLUMN blendable INTEGER NOT NULL DEFAULT 0;

    ALTER TABLE customers ADD COLUMN pin_hash TEXT;
    ALTER TABLE customers ADD COLUMN birthday TEXT;
    ALTER TABLE customers ADD COLUMN tags TEXT NOT NULL DEFAULT '';
    ALTER TABLE customers ADD COLUMN claim_code TEXT;
    ALTER TABLE customers ADD COLUMN ref_code TEXT;
    ALTER TABLE customers ADD COLUMN referred_by INTEGER;
    ALTER TABLE customers ADD COLUMN ref_rewarded INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE customers ADD COLUMN last_order_at TEXT;
    ALTER TABLE customers ADD COLUMN marketing INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE customers ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE customers ADD COLUMN source TEXT NOT NULL DEFAULT 'pos';
    ALTER TABLE customers ADD COLUMN updated_at TEXT;
    CREATE TABLE customer_addresses (
        id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, label TEXT NOT NULL DEFAULT 'البيت', area TEXT DEFAULT '', street TEXT DEFAULT '',
        building TEXT DEFAULT '', floor TEXT DEFAULT '', apt TEXT DEFAULT '', landmark TEXT DEFAULT '', lat REAL, lng REAL, phone2 TEXT DEFAULT '',
        is_default INTEGER NOT NULL DEFAULT 0, note TEXT DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT
    );
    CREATE INDEX caddr_c ON customer_addresses(customer_id);
    CREATE TABLE recipes (
        id INTEGER PRIMARY KEY, customer_id INTEGER, name TEXT NOT NULL, parts TEXT NOT NULL DEFAULT '[]', roast TEXT DEFAULT '', grind TEXT DEFAULT '',
        extras TEXT NOT NULL DEFAULT '[]', default_g INTEGER NOT NULL DEFAULT 250, note TEXT DEFAULT '', public INTEGER NOT NULL DEFAULT 0,
        image TEXT DEFAULT '', times INTEGER NOT NULL DEFAULT 0, last_at TEXT, created_by TEXT NOT NULL DEFAULT 'staff', user_id INTEGER,
        active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT
    );
    CREATE INDEX recipes_c ON recipes(customer_id);
    CREATE TABLE loyalty (
        id INTEGER PRIMARY KEY, customer_id INTEGER NOT NULL, points INTEGER NOT NULL, type TEXT NOT NULL, order_id INTEGER, note TEXT DEFAULT '',
        user_id INTEGER, at TEXT NOT NULL
    );
    CREATE INDEX loyalty_c ON loyalty(customer_id, at);
    ALTER TABLE orders ADD COLUMN points_used INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE orders ADD COLUMN points_value INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE orders ADD COLUMN points_earned INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE orders ADD COLUMN address_id INTEGER;
    ALTER TABLE orders ADD COLUMN lat REAL;
    ALTER TABLE orders ADD COLUMN lng REAL;
    ALTER TABLE orders ADD COLUMN promos TEXT;
    ALTER TABLE orders ADD COLUMN wh_id INTEGER;
    ALTER TABLE order_lines ADD COLUMN recipe_id INTEGER;
    ALTER TABLE order_lines ADD COLUMN parts TEXT;

    ALTER TABLE offers ADD COLUMN rules TEXT NOT NULL DEFAULT '{}';
    ALTER TABLE offers ADD COLUMN stack INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE offers ADD COLUMN image TEXT NOT NULL DEFAULT '';
    ALTER TABLE offers ADD COLUMN desc_ar TEXT NOT NULL DEFAULT '';
    ALTER TABLE offers ADD COLUMN desc_en TEXT NOT NULL DEFAULT '';
    ALTER TABLE offers ADD COLUMN members_only INTEGER NOT NULL DEFAULT 0;

    CREATE TABLE videos (
        id INTEGER PRIMARY KEY, title_ar TEXT NOT NULL DEFAULT '', title_en TEXT NOT NULL DEFAULT '', src TEXT NOT NULL, poster TEXT DEFAULT '',
        place TEXT NOT NULL DEFAULT 'reel', product_id INTEGER, sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, views INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
    );
    SQL);

    $wh = $pdo->prepare('INSERT INTO warehouses(id,name,code,kind,sells,sort,created_at) VALUES(?,?,?,?,?,?,?)');
    $wh->execute([1, 'المحل (رف البيع)', 'SHOP', 'store', 1, 1, $now]);
    $wh->execute([2, 'المخزن الرئيسي', 'MAIN', 'warehouse', 0, 2, $now]);
    $wh->execute([3, 'المحمصة', 'ROAST', 'production', 0, 3, $now]);

    $pdo->exec("UPDATE products SET blendable=1 WHERE cat_id IN (SELECT id FROM categories WHERE line='coffee')");
    $pdo->exec("UPDATE customers SET updated_at=created_at");
    foreach ($pdo->query('SELECT id, points FROM customers WHERE points>0')->fetchAll(PDO::FETCH_ASSOC) as $c) {
        $pdo->prepare('INSERT INTO loyalty(customer_id,points,type,note,at) VALUES(?,?,?,?,?)')->execute([$c['id'], $c['points'], 'opening', 'رصيد سابق', $now]);
    }
    foreach ($pdo->query("SELECT id, address FROM customers WHERE address IS NOT NULL AND address<>''")->fetchAll(PDO::FETCH_ASSOC) as $c) {
        $pdo->prepare('INSERT INTO customer_addresses(customer_id,label,street,is_default,created_at) VALUES(?,?,?,1,?)')->execute([$c['id'], 'العنوان', $c['address'], $now]);
    }

    // Sample house blends (public recipes) built from the coffee catalogue.
    $id = fn(string $plu) => (int)$pdo->query("SELECT id FROM products WHERE plu='$plu'")->fetchColumn();
    $r = $pdo->prepare('INSERT INTO recipes(customer_id,name,parts,roast,grind,default_g,note,public,created_at) VALUES(NULL,?,?,?,?,?,?,1,?)');
    $r->execute(['خلطة الصباح', json_encode([['id' => $id('00101'), 'pct' => 70], ['id' => $id('00102'), 'pct' => 30]]), 'وسط', 'فلتر / V60', 250, 'ناعمة ومتوازنة للفطار.', $now]);
    $r->execute(['تركي العيلة', json_encode([['id' => $id('00205') ?: $id('00201'), 'pct' => 85], ['id' => $id('00203'), 'pct' => 15]]), 'وسط', 'تركي ناعم', 250, 'تركي محوّج على طريقة البيت.', $now]);
    $r->execute(['إسبريسو قوي', json_encode([['id' => $id('00104'), 'pct' => 60], ['id' => $id('00101'), 'pct' => 40]]), 'غامق', 'إسبريسو', 500, 'كريما تقيلة.', $now]);

    // Sample bundle offers.
    $o = $pdo->prepare('INSERT INTO offers(name_ar,name_en,kind,value,scope,rules,stack,desc_ar,desc_en,pos,online,created_at) VALUES(?,?,?,?,?,?,1,?,?,1,1,?)');
    $o->execute(['باقة الضيافة', 'Hospitality bundle', 'bundle', 850, 'all',
        json_encode(['items' => [['pid' => $id('00101'), 'qty' => 0.5], ['pid' => $id('00302'), 'qty' => 0.5]]]),
        'نص كيلو برازيلي + نص كيلو كاچو W320 بسعر خاص.', 'Half kilo Brazilian + half kilo cashew W320 at a special price.', $now]);
    $catNuts = (int)$pdo->query("SELECT id FROM categories WHERE name_ar='مكسرات'")->fetchColumn();
    $o->execute(['مكسرات: 2 كيلو + نص كيلو هدية', 'Nuts: buy 2 kg get 0.5 kg free', 'bxgy', 100, 'cat',
        json_encode(['buy' => ['cat' => $catNuts, 'qty' => 2], 'get' => ['cat' => $catNuts, 'qty' => 0.5]]),
        'اشتري 2 كيلو مكسرات وخد نص كيلو من الأرخص هدية.', 'Buy 2 kg of nuts, the cheapest half kilo is on us.', $now]);
    $catHoney = (int)$pdo->query("SELECT id FROM categories WHERE name_ar='عسل'")->fetchColumn();
    $o->execute(['أي 3 برطمانات عسل بـ 650', 'Any 3 honey jars for 650', 'mix', 650, 'cat',
        json_encode(['pool' => ['cat' => $catHoney], 'qty' => 3]), 'اختار أي 3 برطمانات عسل وادفع 650 بس.', 'Pick any 3 honey jars for EGP 650.', $now]);

    $set = $pdo->prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value");
    foreach ([
        'wh_pos' => 1, 'wh_online' => 1, 'wh_receive' => 2, 'wh_roast' => 3,
        'stock_online' => 'soldout', 'stock_pos' => 'warn', 'stock_low' => 2, 'stock_show_qty' => false, 'stock_reserve' => true,
        'loyalty' => [
            'enabled' => true, 'earn_per_egp' => 0.1, 'point_value' => 10, 'min_redeem' => 100, 'max_redeem_pct' => 30,
            'expiry_days' => 365, 'signup_bonus' => 50, 'birthday_bonus' => 100, 'referral_bonus' => 100, 'channels' => ['pos' => true, 'online' => true],
            'tiers' => [
                ['name' => 'بن أخضر', 'name_en' => 'Green', 'min' => 0, 'mult' => 1],
                ['name' => 'محمّص', 'name_en' => 'Roasted', 'min' => 3000, 'mult' => 1.25],
                ['name' => 'إسبريسو', 'name_en' => 'Espresso', 'min' => 10000, 'mult' => 1.5],
            ],
        ],
        'recipes' => [
            'enabled' => true, 'fee_per_kg' => 0, 'min_pct' => 10, 'max_parts' => 4, 'online_builder' => true,
            'roasts' => ['فاتح', 'وسط', 'غامق'], 'grinds' => ['حبوب كاملة', 'إسبريسو', 'فلتر / V60', 'فرنساوي', 'تركي ناعم'],
            'extras' => [['name' => 'حبهان', 'name_en' => 'Cardamom', 'price' => 0], ['name' => 'محوّج', 'name_en' => 'Spiced', 'price' => 0], ['name' => 'مستكة', 'name_en' => 'Mastic', 'price' => 0]],
            'sizes' => [250, 500, 1000],
        ],
        'site_video' => ['hero' => true, 'reels' => true, 'autoplay' => true],
    ] as $k => $v) $set->execute([$k, json_encode($v, JSON_UNESCAPED_UNICODE)]);
}
