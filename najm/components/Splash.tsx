// Entry screen on the home page: a line of code types itself, then becomes the Najm logo.
// Pure CSS (about 2 seconds), shown once per browser session; see .splash in globals.css
// and the inline script in app/layout.tsx that sets html.no-splash.
export default function Splash() {
  return (
    <div className="splash" aria-hidden="true">
      <div className="splash-in">
        <div className="splash-code" dir="ltr">
          <span className="ln">1</span>
          <span className="ty"><i>&lt;</i>najm<i> /&gt;</i></span>
        </div>
        <div className="splash-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/najm-logo-white.png" alt="" width={960} height={430} />
          <svg className="splash-star" viewBox="-50 -50 100 100"><path fill="#FCBB00" d="M0-50C4-18 18-4 50 0 18 4 4 18 0 50-4 18-18 4-50 0-18-4-4-18 0-50Z" /></svg>
        </div>
        <div className="splash-bar"><i /></div>
      </div>
    </div>
  );
}
