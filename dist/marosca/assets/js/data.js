/* Marosca Hurghada: site content (sample prices, edit freely) */
window.MR = {
  whatsapp: '201203101104',
  phone: '+201203101104',
  mapQuery: 'Marosca furniture Nasr Street Hurghada',

  rooms: [
    { id: 'living',   img: 'hero-day-sm.webp', ar: 'الريسبشن والليفينج', en: 'Living rooms',  dAr: 'كنب، ركنات، فوتيهات وترابيزات', dEn: 'Sofas, sectionals, armchairs, tables' },
    { id: 'dining',   img: 'dining.webp',      ar: 'السفرة',            en: 'Dining',        dAr: 'ترابيزات وكراسي ونيش', dEn: 'Tables, chairs, buffets' },
    { id: 'bedroom',  img: 'bedroom.webp',     ar: 'غرف النوم',         en: 'Bedrooms',      dAr: 'سراير، كومودينو، دواليب', dEn: 'Beds, nightstands, wardrobes' },
    { id: 'kitchen',  img: 'kitchen.webp',     ar: 'المطابخ',           en: 'Kitchens',      dAr: 'تفصيل بالمقاس والخامة اللي تحبها', dEn: 'Made to measure, your finish' },
    { id: 'tv',       img: 'tv.webp',          ar: 'وحدات التلفزيون',    en: 'TV units',      dAr: 'مكتبات وبانوهات بإضاءة مخفية', dEn: 'Wall units with hidden lighting' },
    { id: 'lighting', img: 'lighting.webp',    ar: 'الإضاءة',           en: 'Lighting',      dAr: 'نجف، معلقات، أباجورات ولمبادير', dEn: 'Chandeliers, pendants, lamps' }
  ],

  cats: [
    { id: 'all', ar: 'الكل', en: 'All' },
    { id: 'seating', ar: 'قعدات', en: 'Seating' },
    { id: 'tables', ar: 'ترابيزات', en: 'Tables' },
    { id: 'lighting', ar: 'إضاءة', en: 'Lighting' },
    { id: 'decor', ar: 'ديكور', en: 'Decor' }
  ],

  products: [
    { id: 'p1', cat: 'seating',  img: 'p-armchair.webp',   ar: 'فوتيه وينج قطيفة', en: 'Velvet wing armchair', price: 14500, old: 18000,
      colors: ['#1f2a5c', '#6b2a2a', '#d8cbb2'], mAr: 'قطيفة · رجل نحاس', mEn: 'Velvet · brass legs' },
    { id: 'p2', cat: 'seating',  img: 'p-sofa.webp',       ar: 'كنبة بوكليه ٣ مقاعد', en: 'Bouclé 3-seater sofa', price: 32000,
      colors: ['#efe6d6', '#b9a68a', '#2e3192'], mAr: 'بوكليه · 220 سم', mEn: 'Bouclé · 220 cm' },
    { id: 'p3', cat: 'lighting', img: 'p-chandelier.webp', ar: 'نجفة جلوب ٨ لمبات', en: 'Globe chandelier, 8 lights', price: 9800, old: 12500,
      colors: ['#c9a24a', '#2b2b2b'], mAr: 'نحاس · زجاج أوبال', mEn: 'Brass · opal glass' },
    { id: 'p4', cat: 'lighting', img: 'p-floorlamp.webp',  ar: 'لمبادير آرك', en: 'Arc floor lamp', price: 6200,
      colors: ['#c9a24a', '#1a1a1a'], mAr: 'نحاس · شيد كتان', mEn: 'Brass · linen shade' },
    { id: 'p5', cat: 'tables',   img: 'p-dining.webp',     ar: 'سفرة مدورة + ٤ كراسي', en: 'Round dining set + 4 chairs', price: 38500,
      colors: ['#6a4429', '#2c1d14'], mAr: 'خشب جوز · قطر 120 سم', mEn: 'Walnut · Ø120 cm' },
    { id: 'p6', cat: 'decor',    img: 'p-mirror.webp',     ar: 'مراية + كونسول', en: 'Mirror + console', price: 11900,
      colors: ['#c9a24a', '#6a4429'], mAr: 'إطار نحاس · خشب جوز', mEn: 'Brass frame · walnut' }
  ],

  lightModes: [
    { id: 'warm',    k: 2700, ar: 'دافي', en: 'Warm',    tint: 'rgba(255,170,80,.30)' },
    { id: 'neutral', k: 4000, ar: 'طبيعي', en: 'Neutral', tint: 'rgba(255,236,200,.14)' },
    { id: 'cool',    k: 6000, ar: 'أبيض', en: 'Cool',    tint: 'rgba(170,205,255,.24)' }
  ]
};
