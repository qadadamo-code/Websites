// Analytics and ad tools an owner can connect to a published site from the project hub (SEO tab): Google Analytics 4,
// Google Tag Manager, Meta Pixel, TikTok Pixel, Microsoft Clarity and the Search Console verification tag.
// Every id is checked against its official format before it is written into the page, so a saved value can never
// become arbitrary script. Orders, bookings and messages tracked by the runtime are sent as conversion events.

export const PIXELS = {
  px_ga4: { re: /^G-[A-Z0-9]{6,12}$/, ar: 'Google Analytics 4', hint: 'G-XXXXXXXXXX' },
  px_gtm: { re: /^GTM-[A-Z0-9]{5,9}$/, ar: 'Google Tag Manager', hint: 'GTM-XXXXXXX' },
  px_meta: { re: /^\d{10,20}$/, ar: 'Meta Pixel', hint: '123456789012345' },
  px_tiktok: { re: /^[A-Z0-9]{15,25}$/, ar: 'TikTok Pixel', hint: 'C1A2B3C4D5E6F7G8H9I0' },
  px_clarity: { re: /^[a-z0-9]{8,12}$/, ar: 'Microsoft Clarity', hint: 'abcd1234ef' },
  px_gsc: { re: /^[A-Za-z0-9_-]{20,80}$/, ar: 'Google Search Console', hint: 'رمز التحقق من وسم google-site-verification' },
} as const;
export type PixelKey = keyof typeof PIXELS;

/** The owner's value if it matches the official format, otherwise ''. */
export function pixelId(memory: Record<string, unknown>, key: PixelKey): string {
  const v = typeof memory[key] === 'string' ? (memory[key] as string).trim() : '';
  return PIXELS[key].re.test(v) ? v : '';
}

/** Tags for the page head. Empty when nothing is connected. */
export function sitePixelsHead(memory: Record<string, unknown>): string {
  const ga = pixelId(memory, 'px_ga4'), gtm = pixelId(memory, 'px_gtm'), meta = pixelId(memory, 'px_meta');
  const tt = pixelId(memory, 'px_tiktok'), cl = pixelId(memory, 'px_clarity'), gsc = pixelId(memory, 'px_gsc');
  let h = '';
  if (gsc) h += `<meta name="google-site-verification" content="${gsc}">`;
  if (ga) h += `<script async src="https://www.googletagmanager.com/gtag/js?id=${ga}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config','${ga}');</script>`;
  if (gtm) h += `<script>(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtm}');</script>`;
  if (meta) h += `<script>!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${meta}');fbq('track','PageView');</script>`;
  if (tt) h += `<script>!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=r;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=r+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${tt}');ttq.page();}(window,document,'ttq');</script>`;
  if (cl) h += `<script>(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${cl}");</script>`;
  if (ga || gtm || meta || tt) {
    // conversion events: order -> purchase, booking -> schedule/lead, message -> contact/lead
    h += `<script>window.najmPixel=function(type,total){var cur='EGP',v=typeof total==='number'?total:undefined;try{if(window.gtag){if(type==='order'||type==='payment')gtag('event','purchase',{value:v,currency:cur});else if(type==='booking')gtag('event','generate_lead',{method:'booking'});else if(type==='contact'||type==='whatsapp')gtag('event','generate_lead',{method:type})}}catch(e){}try{if(window.dataLayer)dataLayer.push({event:'najm_'+type,value:v})}catch(e){}try{if(window.fbq){if(type==='order'||type==='payment')fbq('track','Purchase',{value:v||0,currency:cur});else if(type==='booking')fbq('track','Schedule');else if(type==='contact'||type==='whatsapp')fbq('track','Contact')}}catch(e){}try{if(window.ttq){if(type==='order'||type==='payment')ttq.track('CompletePayment',{value:v||0,currency:cur});else if(type==='booking'||type==='contact'||type==='whatsapp')ttq.track('Contact')}}catch(e){}};</script>`;
  }
  return h;
}
