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
    ar: ['فرنش توست بالموز المكرمل','كريمي ألفريدو باستا','كرات ماك أند تشيز','تشكن تندر ستريبس','سلطة لحم بقري','أميركان برجر','بافلو وينجز','كريسبي كيجون باستا'],
    en: ['Caramelized banana french toast','Creamy Alfredo pasta','Mac & cheese balls','Chicken tender strips','Beef salad','American burger','Buffalo wings','Crispy Cajun pasta']
  }
};
