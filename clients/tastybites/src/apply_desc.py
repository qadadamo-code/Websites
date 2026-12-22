"""Merge v3 menu data (descriptions, tags, photos, add-ons, choices) and branch fixes into data/menu.seed.json.
The same data is written to data/v3-menu.json, which inc/v3.php uses to migrate a live storage without touching orders."""
import json, pathlib, sys
root = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / 'src'))
from descriptions import D
seed = json.loads((root / 'data/menu.seed.json').read_text())

def A(i, ar, en, p): return {'id': i, 'nameAr': ar, 'nameEn': en, 'price': p}
ADD = {
 'tajin': [A('rice', 'أرز أبيض زيادة', 'Extra white rice', 45), A('bread', 'عيش بلدي زيادة', 'Extra baladi bread', 15), A('salad', 'سلطة خضرا', 'Green salad', 55)],
 'grill': [A('rice', 'أرز زيادة', 'Extra rice', 45), A('tahini', 'طحينة', 'Tahini', 30), A('baba', 'بابا غنوج', 'Baba ghanoug', 45), A('salad', 'سلطة خضرا', 'Green salad', 55), A('bread', 'عيش بلدي زيادة', 'Extra baladi bread', 15)],
 'fattah': [A('meat', 'لحمة زيادة', 'Extra meat', 120), A('tasha', 'صلصة خل وتوم زيادة', 'Extra garlic-vinegar sauce', 20), A('salad', 'سلطة خضرا', 'Green salad', 55)],
 'main': [A('rice', 'أرز زيادة', 'Extra rice', 45), A('fries', 'بطاطس محمّرة', 'French fries', 55), A('salad', 'سلطة خضرا', 'Green salad', 55)],
 'sea': [A('rice', 'أرز صيادية زيادة', 'Extra sayadeya rice', 55), A('tahini', 'طحينة', 'Tahini', 30), A('salad', 'سلطة خضرا', 'Green salad', 55)],
 'feteer': [A('honey', 'عسل نحل', 'Bee honey', 35), A('cream', 'قشطة', 'Clotted cream', 45), A('molasses', 'عسل أسود وطحينة', 'Molasses & tahini', 35), A('oldcheese', 'جبنة قديمة', 'Aged cheese', 40)],
 'breakfast': [A('bread', 'عيش بلدي زيادة', 'Extra baladi bread', 15), A('tameya', 'طعمية زيادة', 'Extra tameya', 30), A('eggs', 'بيض زيادة', 'Extra eggs', 35)],
 'starters': [A('bread', 'عيش بلدي زيادة', 'Extra baladi bread', 15)],
 'dessert': [A('icecream', 'بولة آيس كريم فانيليا', 'Vanilla ice-cream scoop', 45), A('cream', 'قشطة', 'Clotted cream', 45), A('nuts', 'مكسرات زيادة', 'Extra nuts', 40)],
 'drinks': [],
}
SIDE = {'nameAr': 'اختار الطبق الجانبي', 'nameEn': 'Choose your side', 'opts': [
  {'id': 'rice', 'nameAr': 'أرز', 'nameEn': 'Rice'}, {'id': 'veg', 'nameAr': 'خضار سوتيه', 'nameEn': 'Sautéed vegetables'}, {'id': 'mash', 'nameAr': 'بطاطس بيوريه', 'nameEn': 'Mashed potato'}]}
CHOICE = {
 'tajin-01': {'nameAr': 'الفرخة', 'nameEn': 'The chicken', 'opts': [{'id': 'grilled', 'nameAr': 'مشوية', 'nameEn': 'Grilled'}, {'id': 'fried', 'nameAr': 'محمّرة', 'nameEn': 'Fried'}]},
 'grill-07': {'nameAr': 'الحشو', 'nameEn': 'Stuffing', 'opts': [{'id': 'freekeh', 'nameAr': 'فريك', 'nameEn': 'Freekeh'}, {'id': 'rice', 'nameAr': 'أرز', 'nameEn': 'Rice'}]},
}
menu_dir = root / 'assets/img/menu'
out = {}
for it in seed['items']:
    i = it['id']
    if i in D:
        en, ar, tags = D[i]
        it['descEn'], it['descAr'], it['tags'] = en, ar, tags
    if (menu_dir / f'{i}-s.webp').exists():
        it['image'] = f'assets/img/menu/{i}-s.webp'
    it['addons'] = ADD.get(it['cat'], [])
    if i in CHOICE: it['choice'] = CHOICE[i]
    elif it['cat'] == 'grill' and i not in ('grill-01',): it['choice'] = SIDE
    else: it.pop('choice', None)
    out[i] = {k: it.get(k) for k in ('descAr', 'descEn', 'tags', 'image', 'addons', 'choice')}

BR = {
 'zamalek': {'img': 'branch/zamalek-s', 'gallery': [f'branch/zamalek-{n}' for n in range(1, 6)], 'map': '30.060696689816,31.221206893773',
   'zones': [{'id': 'z1', 'nameAr': 'الزمالك', 'nameEn': 'Zamalek', 'fee': 30, 'min': 300, 'eta': 30}, {'id': 'z2', 'nameAr': 'وسط البلد وجاردن سيتي', 'nameEn': 'Downtown & Garden City', 'fee': 45, 'min': 300, 'eta': 40},
             {'id': 'z3', 'nameAr': 'المهندسين والدقي والعجوزة', 'nameEn': 'Mohandessin, Dokki & Agouza', 'fee': 45, 'min': 350, 'eta': 45}, {'id': 'z4', 'nameAr': 'مدينة نصر ومصر الجديدة والمعادي', 'nameEn': 'Nasr City, Heliopolis & Maadi', 'fee': 80, 'min': 600, 'eta': 65}]},
 'mamsha': {'img': 'branch/mamsha-s', 'gallery': ['branch/mamsha'], 'map': '30.073689917257,31.227285729934',
   'zones': [{'id': 'm1', 'nameAr': 'بولاق والزمالك وماسبيرو', 'nameEn': 'Boulaq, Zamalek & Maspero', 'fee': 35, 'min': 300, 'eta': 30}, {'id': 'm2', 'nameAr': 'شبرا وروض الفرج', 'nameEn': 'Shubra & Rod El Farag', 'fee': 45, 'min': 300, 'eta': 40},
             {'id': 'm3', 'nameAr': 'وسط البلد وجاردن سيتي', 'nameEn': 'Downtown & Garden City', 'fee': 45, 'min': 300, 'eta': 40}, {'id': 'm4', 'nameAr': 'مصر الجديدة ومدينة نصر', 'nameEn': 'Heliopolis & Nasr City', 'fee': 75, 'min': 600, 'eta': 60}]},
 'amwaj': {'img': 'branch/amwaj-s', 'gallery': ['branch/amwaj'], 'map': '30.991304422024,28.682782850205', 'zones': []},
 'marassi': {'img': 'branch/marassi-s', 'gallery': ['branch/marassi'], 'map': '30.964652098635,28.759514829495', 'zones': []},
}
for b in seed['branches']:
    if b['id'] in BR: b.update(BR[b['id']])
(root / 'data/menu.seed.json').write_text(json.dumps(seed, ensure_ascii=False, indent=1))
(root / 'data/v3-menu.json').write_text(json.dumps({'items': out, 'branches': BR}, ensure_ascii=False))
print(len(out), sum(1 for v in out.values() if 'menu/' in (v['image'] or '')))
