/* Tasty Bites – static fallbacks (live menu, branches and settings come from api/site.php) */
window.TB = {
  config: {
    whatsapp: '201203101104',   // sample-site contact (Planet Creative Marketing) until the client confirms its own line
    hotline: '01203101104',
    email: 'info@theplanetco.com',
    instagram: 'https://www.instagram.com/tastybites_eg/',
    talabat: 'https://www.talabat.com/egypt/restaurants?search=tasty%20bites'
  },
  branches: [
    { id:'madinaty', city:{ar:'مدينتي', en:'Madinaty'}, name:{ar:'كرافت زون – B3', en:'Craft Zone – B3'},
      addr:{ar:'كرافت زون، بلوك B3، مدينتي – القاهرة الجديدة', en:'Craft Zone, Block B3, Madinaty – New Cairo'},
      phone:'01203101104', map:'Tasty Bites Craft Zone B3 Madinaty', img:'cut/sw1-s', tag:{ar:'كل يوم 11ص – 1ص', en:'Daily 11 AM – 1 AM'} }
  ],
  soon: [],
  marquee: {
    ar: ['فرنش توست بالموز المكرمل','ألفريدو كريمي','كرات الماك آند تشيز','أصابع الدجاج المقلية','سلطة اللحم فييستا','ساندويتش دجاج بالبيستو','كرات دجاج بافلو','دجاج كاجون مقرمش'],
    en: ['Banana caramel french toast','Alfredo pasta','Mac & cheese balls','Chicken fingers','Fiesta salad','Pesto chicken sandwich','Tasty bombs','Crispy cajun']
  }
};
