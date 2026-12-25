/* 45 faces of Planet Creative Marketing.
   d = night palette, l = day palette: [background, surface, text, muted, accent, accent-2]
   fl/fa/fd/fm = Latin / Arabic / display / mono fonts. The other keys pick layout
   variants and motion (see engine.js). css = the theme's own details. */
(() => {
  const NAVY = '#143659', MINT = '#92C5B4'
  const O = {
    work: ['hero', 'work', 'ticker', 'services', 'fresh', 'stats', 'team', 'clients', 'systems', 'sites', 'reels', 'process', 'manifesto', 'updates', 'faq', 'contact'],
    film: ['hero', 'reels', 'stats', 'work', 'services', 'fresh', 'team', 'systems', 'sites', 'clients', 'manifesto', 'process', 'updates', 'faq', 'contact'],
    sys: ['hero', 'ticker', 'systems', 'services', 'stats', 'work', 'sites', 'fresh', 'team', 'updates', 'clients', 'process', 'pillars', 'faq', 'contact'],
    people: ['hero', 'manifesto', 'team', 'services', 'work', 'fresh', 'clients', 'stats', 'reels', 'systems', 'sites', 'process', 'updates', 'faq', 'contact'],
    web: ['hero', 'stats', 'sites', 'services', 'work', 'systems', 'fresh', 'reels', 'team', 'clients', 'manifesto', 'process', 'pillars', 'updates', 'faq', 'contact'],
    lean: ['hero', 'manifesto', 'services', 'work', 'stats', 'fresh', 'team', 'clients', 'systems', 'reels', 'process', 'updates', 'faq', 'contact']
  }
  const T = [
    { id: 'orbit', en: 'Orbit', ar: 'المدار', m: 'dark', d: ['#060d1a', '#0d1a2e', '#eef4f8', '#8fa3b8', MINT, '#4d7fb8'], l: ['#f3f6f9', '#ffffff', '#0d1a2e', '#56677a', NAVY, MINT],
      fl: 'Space Grotesk', fa: 'IBM Plex Sans Arabic', fd: 'Armstrong', h: 'full', nav: 'pill', sv: 'list', wk: 'stack', tm: 'cards', cl: 'marquee', pr: 'timeline', st: 'big', up: 'cards', rl: 'grid', ct: 'card', an: 'up', fx: 'stars', tf: 'split', lo: 'orbit', dw: 800, ls: '-.01em',
      css: `.hero[data-h=full] .w::before{content:"";position:absolute;width:min(70vw,820px);aspect-ratio:1;border-radius:50%;border:1px solid var(--ln);inset-inline-end:-12%;bottom:-30%;animation:spin 60s linear infinite;border-top-color:var(--ac)}` },

    { id: 'paper', en: 'Paper', ar: 'ورق', m: 'light', d: ['#141a22', '#1c242f', '#f1ece2', '#a7a198', MINT, '#e6c79c'], l: ['#f2ede3', '#fbf8f2', '#14233a', '#6d6a63', NAVY, '#4f9a83'],
      fl: 'Bricolage Grotesque', fa: 'Readex Pro', h: 'split', nav: 'bar', sv: 'grid', wk: 'masonry', tm: 'polaroid', cl: 'cloud', pr: 'cards', st: 'cards', up: 'feed', rl: 'phones', ct: 'split', an: 'clip', fx: 'none', tf: 'none', lo: 'curtain', r: 6, dw: 800, grain: true, order: O.people,
      css: `.card,.hero[data-h=split] .frame,.brw{box-shadow:0 1px 0 rgba(0,0,0,.04),0 8px 0 -4px color-mix(in srgb,var(--fg) 6%,transparent),0 16px 30px -18px rgba(0,0,0,.35)}.hero[data-h=split] .frame{transform:rotate(1.5deg)}.h2::after{content:"";display:block;width:64px;height:6px;margin-top:16px;background:var(--ac2);border-radius:3px}.sh.c .h2::after{margin-inline:auto}` },

    { id: 'neon', en: 'Neon Street', ar: 'شارع النيون', m: 'dark', d: ['#05080c', '#0b1118', '#e9fbf5', '#7f9a93', '#5cf2c6', '#4f7cff'], l: ['#eef6f3', '#ffffff', '#0a1714', '#5a6d68', '#0f8a6c', '#3550c8'],
      fl: 'Unbounded', fa: 'Alexandria', h: 'full', nav: 'bar', sv: 'grid', wk: 'rail', tm: 'mono', cl: 'wall', pr: 'numbers', st: 'big', up: 'tick', rl: 'rail', ct: 'big', an: 'blur', fx: 'rain', tf: 'scramble', lo: 'count', dw: 700, ls: '-.03em', cur: true, fr: 'mq',
      cssd: `.h1,.h2{text-shadow:0 0 30px color-mix(in srgb,var(--ac) 45%,transparent)}.card:hover,.svc-grid .card:hover{box-shadow:0 0 0 1px var(--ac),0 0 40px -6px color-mix(in srgb,var(--ac) 60%,transparent)}.btn{box-shadow:0 0 24px -4px var(--ac)}.eyb::before{box-shadow:0 0 12px var(--ac)}` },

    { id: 'glass', en: 'Glass', ar: 'زجاج', m: 'light', d: ['#08131f', '#102236', '#eaf3f7', '#8ea6b6', MINT, '#7aa8e8'], l: ['#e9f1f5', '#ffffff', '#0e2236', '#58707f', NAVY, '#5aa991'],
      fl: 'Plus Jakarta Sans', fa: 'Noto Kufi Arabic', h: 'center', nav: 'pill', sv: 'bento', wk: 'grid', tm: 'circles', cl: 'cloud', pr: 'cards', st: 'cards', up: 'cards', rl: 'grid', ct: 'card', an: 'scale', fx: 'aurora', tf: 'sweep', lo: 'pdraw', r: 28, dw: 700,
      css: `.card,.pil .it,.brw{background:color-mix(in srgb,var(--card) 55%,transparent)!important;backdrop-filter:blur(18px) saturate(1.5);-webkit-backdrop-filter:blur(18px) saturate(1.5);border-color:color-mix(in srgb,#fff 40%,transparent)}.pil{background:transparent;gap:14px;border:0}.pil .it{border:1px solid var(--ln);border-radius:var(--r)}.alt{background:transparent}` },

    { id: 'swiss', en: 'Swiss Grid', ar: 'الشبكة السويسرية', m: 'light', d: ['#0e1013', '#16191e', '#f3f3ef', '#9a9c9f', MINT, '#e8eef5'], l: ['#f4f4f0', '#ffffff', '#111111', '#666666', NAVY, MINT],
      fl: 'Inter Tight', fa: 'IBM Plex Sans Arabic', h: 'editorial', nav: 'bar', sv: 'list', wk: 'list', tm: 'list', cl: 'wall', pr: 'numbers', st: 'big', up: 'feed', rl: 'grid', ct: 'split', an: 'side', fx: 'none', tf: 'none', r: 0, dw: 700, ls: '-.045em', order: O.work,
      css: `main{background-image:repeating-linear-gradient(90deg,var(--ln) 0 1px,transparent 1px calc((min(var(--maxw),100vw - 2*var(--px)))/12));background-position:center top;background-size:min(var(--maxw),100vw - 2*var(--px)) 100%;background-repeat:repeat-y}.h2{font-size:clamp(40px,6.6vw,104px)}.eyb::before{border-radius:0}.btn{border-radius:0}` },

    { id: 'studio', en: 'Film Set', ar: 'موقع التصوير', m: 'dark', d: ['#0a0b0d', '#131518', '#f1efe9', '#9a978f', MINT, '#f0b35c'], l: ['#f1efe9', '#ffffff', '#121417', '#65625b', NAVY, '#c8862c'],
      fl: 'Archivo', fa: 'Cairo', h: 'full', nav: 'min', sv: 'tabs', wk: 'spot', tm: 'mono', cl: 'marquee', pr: 'timeline', st: 'inline', up: 'feed', rl: 'grid', ct: 'big', an: 'wipe', fx: 'none', tf: 'split', lo: 'count', dw: 800, tt: 'uppercase', ls: '-.02em', grain: true, order: O.film,
      css: `.hero::before,.hero::after{content:"";position:absolute;inset-inline:0;height:6vh;background:#000;z-index:3}.hero::before{top:0}.hero::after{bottom:0}.hero .w{padding-bottom:6vh}.eyb{font-family:var(--fm)}.eyb::after{content:"  ● REC";color:#ff4d4d;font-size:11px;letter-spacing:.1em}` },

    { id: 'blueprint', en: 'Blueprint', ar: 'المخطط', m: 'dark', d: ['#0c2747', '#113259', '#e6f1fb', '#9ab6d2', MINT, '#7fc4ff'], l: ['#eef4fa', '#ffffff', '#0c2747', '#4c6886', NAVY, '#2f8f78'],
      fl: 'Sora', fa: 'Readex Pro', fm: 'IBM Plex Mono', h: 'split', nav: 'bar', sv: 'grid', wk: 'grid', tm: 'cards', cl: 'wall', pr: 'timeline', st: 'ring', up: 'cards', rl: 'grid', ct: 'split', an: 'wipe', fx: 'grid', tf: 'type', lo: 'pdraw', r: 2, dw: 600, order: O.sys,
      css: `body{background-image:linear-gradient(var(--ln) 1px,transparent 1px),linear-gradient(90deg,var(--ln) 1px,transparent 1px);background-size:28px 28px}.card,.brw{border-style:dashed;background:color-mix(in srgb,var(--bg) 80%,transparent)}.eyb{font-family:var(--fm);font-size:12px}.eyb::before{border-radius:0;background:transparent;border:1.5px solid var(--ac)}.hero[data-h=split] .frame{border:1px dashed var(--ac);padding:10px;background:var(--bg)}.hero[data-h=split] .frame img,.hero[data-h=split] .frame video{border-radius:2px}` },

    { id: 'terminal', en: 'Terminal', ar: 'الطرفية', m: 'dark', d: ['#070b0a', '#0d1412', '#d9f7ea', '#6f8f84', '#7df9c1', '#5fb0ff'], l: ['#f2f5f3', '#ffffff', '#0b1512', '#5b6b65', '#0b7a58', '#2a5ec2'],
      fl: 'JetBrains Mono', fa: 'IBM Plex Sans Arabic', fd: 'JetBrains Mono', fm: 'JetBrains Mono', h: 'terminal', nav: 'bar', sv: 'list', wk: 'list', tm: 'list', cl: 'wall', pr: 'numbers', st: 'big', up: 'feed', rl: 'grid', ct: 'split', an: 'fade', fx: 'none', tf: 'type', lo: 'count', r: 6, dw: 700, ls: '-.04em', order: O.sys,
      css: `.h2::before{content:"> ";color:var(--ac)}html[lang=ar] .h2::before{content:"< "}.btn{border-radius:4px;font-family:var(--fm)}.svc-list .it h3{font-size:clamp(20px,2.4vw,36px)}` },

    { id: 'desert', en: 'Desert Night', ar: 'ليل الصحراء', m: 'dark', d: ['#15120e', '#1f1a14', '#f4ece0', '#a89b88', MINT, '#e0a96a'], l: ['#f5efe5', '#fffaf3', '#1f1a14', '#76695a', NAVY, '#b97b36'],
      fl: 'Syne', fa: 'Alexandria', h: 'diag', nav: 'bar', sv: 'accordion', wk: 'masonry', tm: 'cards', cl: 'cloud', pr: 'cards', st: 'big', up: 'cards', rl: 'phones', ct: 'card', an: 'fade', fx: 'none', tf: 'none', lo: 'curtain', r: 14, dw: 800, grain: true, order: O.lean,
      css: `.h1{max-width:12ch}.stats .st b{color:var(--ac2)}` },

    { id: 'nile', en: 'Nile Lights', ar: 'أضواء النيل', m: 'dark', d: ['#071320', '#0d1d30', '#ecf3f9', '#8ea2b6', MINT, '#e7c27a'], l: ['#eef3f8', '#ffffff', '#0b1b2c', '#56687b', NAVY, '#c08a2e'],
      fl: 'Outfit', fa: 'Cairo', h: 'full', nav: 'pill', sv: 'rail', wk: 'rail', tm: 'rail', cl: 'marquee', pr: 'timeline', st: 'cards', up: 'tick', rl: 'rail', ct: 'split', an: 'up', fx: 'dots', tf: 'split', lo: 'pdraw', r: 20, dw: 700, fr: 'mq', fxo: .4 },

    { id: 'clay', en: 'Clay', ar: 'صلصال', m: 'light', d: ['#0f1a1d', '#172629', '#eaf5f1', '#8fa8a2', MINT, '#86a9e0'], l: ['#eaf3ef', '#ffffff', '#123047', '#5b7280', NAVY, '#5fae95'],
      fl: 'Lexend', fa: 'Tajawal', h: 'split', nav: 'pill', sv: 'bento', wk: 'grid', tm: 'circles', cl: 'cloud', pr: 'cards', st: 'cards', up: 'cards', rl: 'phones', ct: 'card', an: 'scale', fx: 'none', tf: 'none', lo: 'pdraw', r: 32, dw: 700, ls: '-.03em',
      css: `.card{box-shadow:inset 0 -6px 0 color-mix(in srgb,var(--fg) 6%,transparent),0 18px 40px -24px rgba(20,54,89,.4);border:0}.btn{border-radius:99px;box-shadow:inset 0 -4px 0 rgba(0,0,0,.18)}.ico{border-radius:16px}` },

    { id: 'chrome', en: 'Chrome', ar: 'كروم', m: 'dark', d: ['#09090b', '#121215', '#f0f2f5', '#8d939b', '#c9d4df', MINT], l: ['#eceef1', '#ffffff', '#0e0f12', '#5c626a', '#1a2a3d', '#4f9a83'],
      fl: 'Red Hat Display', fa: 'Noto Kufi Arabic', h: 'mask', nav: 'bar', sv: 'list', wk: 'spot', tm: 'mono', cl: 'wall', pr: 'numbers', st: 'big', up: 'cards', rl: 'grid', ct: 'big', an: 'blur', fx: 'none', tf: 'chrome', lo: 'count', r: 10, dw: 900, ls: '-.04em', cur: true,
      cssd: `.h2,.stats .st b{background:linear-gradient(180deg,#fff,#9aa6b2 55%,#e8edf2);-webkit-background-clip:text;background-clip:text;color:transparent}.btn{background:linear-gradient(180deg,#f4f6f8,#aab4bf);color:#0b0c0f}` },

    { id: 'aurora', en: 'Aurora', ar: 'الشفق', m: 'dark', d: ['#050b14', '#0b1626', '#eaf5f6', '#8ba3b0', '#7fe0c0', '#8a7cff'], l: ['#eef5f7', '#ffffff', '#0b1626', '#56707c', NAVY, '#3fa587'],
      fl: 'Manrope', fa: 'Vazirmatn', h: 'center', nav: 'pill', sv: 'grid', wk: 'grid', tm: 'cards', cl: 'marquee', pr: 'timeline', st: 'ring', up: 'cards', rl: 'rail', ct: 'card', an: 'blur', fx: 'aurora', tf: 'sweep', lo: 'orbit', r: 24, dw: 800 },

    { id: 'brutal', en: 'Brutal', ar: 'خام', m: 'light', d: ['#111111', '#1b1b1b', '#f4f2ea', '#a9a69c', MINT, '#ffd84d'], l: ['#f1efe7', '#ffffff', '#0b0b0b', '#3d3d3d', MINT, NAVY],
      fl: 'Archivo', fa: 'Changa', h: 'stack', nav: 'bar', sv: 'grid', wk: 'grid', tm: 'cards', cl: 'wall', pr: 'cards', st: 'cards', up: 'cards', rl: 'grid', ct: 'card', an: 'side', fx: 'none', tf: 'none', r: 0, dw: 900, tt: 'uppercase', ls: '-.03em', order: O.work,
      css: `.card,.brw,.pp .ph,.wk .ph,.hero[data-h=stack] .mini,.ct-card,.reel{border:3px solid var(--fg)!important;box-shadow:8px 8px 0 var(--fg);border-radius:0!important}.btn{border:3px solid var(--fg);box-shadow:5px 5px 0 var(--fg);border-radius:0;color:var(--fg);background:var(--ac)}.btn:hover{transform:translate(-2px,-2px);box-shadow:7px 7px 0 var(--fg)}.btn.gh{background:var(--bg)}.hdr.sc{box-shadow:0 3px 0 var(--fg)}.tick{border-block:3px solid var(--fg);background:var(--ac);color:#0b0b0b}.tick span::after{background:#0b0b0b}`,
      cssd: `.tick{color:#0b0b0b}` },

    { id: 'bento', en: 'Bento', ar: 'بينتو', m: 'light', d: ['#0b0f14', '#141a22', '#eef2f6', '#8d99a6', MINT, '#9bb8e6'], l: ['#f3f4f1', '#ffffff', '#101820', '#66707a', NAVY, '#5aa991'],
      fl: 'DM Sans', fa: 'IBM Plex Sans Arabic', h: 'bento', nav: 'pill', sv: 'bento', wk: 'grid', tm: 'cards', cl: 'wall', pr: 'cards', st: 'cards', up: 'cards', rl: 'grid', ct: 'card', an: 'scale', fx: 'none', tf: 'none', lo: 'pdraw', r: 22, dw: 700, order: O.web },

    { id: 'magazine', en: 'Magazine', ar: 'مجلّة', m: 'light', d: ['#121212', '#1b1b1b', '#efebe4', '#a19b91', MINT, '#d77a5a'], l: ['#efebe4', '#f8f5ef', '#161616', '#5f5a53', NAVY, '#3f8f78'],
      fl: 'Bricolage Grotesque', fa: 'Noto Kufi Arabic', h: 'editorial', nav: 'bar', sv: 'list', wk: 'masonry', tm: 'polaroid', cl: 'wall', pr: 'numbers', st: 'big', up: 'feed', rl: 'grid', ct: 'big', an: 'clip', fx: 'none', tf: 'split', r: 4, dw: 800, ls: '-.04em', man: 'split', order: O.people,
      css: `.mani .wd:first-child{float:inline-start;font-size:3.2em;line-height:.8;margin-inline-end:.08em;color:var(--ac)}.sec+.sec{border-top:1px solid var(--fg)}.sh .eyb{border-bottom:2px solid var(--fg);padding-bottom:6px}` },

    { id: 'ocean', en: 'Deep Ocean', ar: 'أعماق المحيط', m: 'dark', d: ['#031621', '#072433', '#e3f5f7', '#86a8b3', '#7fd8d0', '#5b9bff'], l: ['#ecf6f8', '#ffffff', '#062433', '#4f6f7a', NAVY, '#2f9c8c'],
      fl: 'Sora', fa: 'Alexandria', h: 'circle', nav: 'bar', sv: 'rail', wk: 'stack', tm: 'circles', cl: 'cloud', pr: 'timeline', st: 'ring', up: 'cards', rl: 'phones', ct: 'split', an: 'up', fx: 'dots', tf: 'split', lo: 'orbit', r: 26, dw: 700, fxo: .5 },

    { id: 'botanic', en: 'Botanic', ar: 'نباتي', m: 'dark', d: ['#0b1613', '#12201c', '#eaf3ee', '#8fa79c', MINT, '#c8d98a'], l: ['#eff4f0', '#ffffff', '#11241e', '#5c7067', NAVY, '#4f9a6f'],
      fl: 'Figtree', fa: 'Readex Pro', h: 'split', nav: 'bar', sv: 'accordion', wk: 'masonry', tm: 'cards', cl: 'wall', pr: 'cards', st: 'big', up: 'feed', rl: 'grid', ct: 'card', an: 'fade', fx: 'none', tf: 'none', lo: 'curtain', r: 40, dw: 700, order: O.lean,
      css: `.hero[data-h=split] .frame{border-radius:999px 999px var(--r) var(--r)}.wk .ph{border-radius:180px 180px var(--r) var(--r)}.pp .ph{border-radius:120px 120px 18px 18px}` },

    { id: 'ink', en: 'Ink', ar: 'حبر', m: 'light', d: ['#0b0e14', '#121722', '#eef1f5', '#8f98a6', MINT, '#6b8fd6'], l: ['#fbfbfa', '#ffffff', '#0e1b2c', '#5d6673', NAVY, '#3f9a7e'],
      fl: 'Syne', fa: 'Zain', h: 'diag', nav: 'min', sv: 'list', wk: 'list', tm: 'mono', cl: 'wall', pr: 'numbers', st: 'inline', up: 'cards', rl: 'grid', ct: 'big', an: 'wipe', fx: 'none', tf: 'split', lo: 'pdraw', r: 0, dw: 800, ls: '-.04em', cur: true,
      css: `.eyb::before{width:22px;height:4px;border-radius:2px}.h2{font-size:clamp(40px,7vw,112px)}` },

    { id: 'isocity', en: 'Iso City', ar: 'المدينة', m: 'dark', d: ['#0a1426', '#111f37', '#eef3fb', '#8e9fbb', MINT, '#ffc46b'], l: ['#eef3f9', '#ffffff', '#0d1b33', '#56657d', NAVY, '#d08a24'],
      fl: 'Urbanist', fa: 'Cairo', h: 'split', nav: 'bar', sv: 'grid', wk: 'stack', tm: 'cards', cl: 'marquee', pr: 'cards', st: 'cards', up: 'tick', rl: 'rail', ct: 'card', an: 'skew', fx: 'none', tf: 'split', lo: 'count', r: 16, dw: 800, order: O.sys },

    { id: 'gallery', en: 'White Gallery', ar: 'المعرض الأبيض', m: 'light', d: ['#0d0d0e', '#151516', '#f2f2f0', '#9a9a96', MINT, '#e5e5e0'], l: ['#f7f7f5', '#ffffff', '#141414', '#707070', NAVY, MINT],
      fl: 'Albert Sans', fa: 'IBM Plex Sans Arabic', h: 'minimal', nav: 'min', sv: 'list', wk: 'spot', tm: 'mono', cl: 'wall', pr: 'numbers', st: 'big', up: 'feed', rl: 'grid', ct: 'big', an: 'fade', fx: 'none', tf: 'none', lo: 'curtain', r: 2, dw: 600, ls: '-.03em', order: O.work,
      css: `.sec{padding-block:clamp(100px,14vw,220px)}.wk .ph{border-radius:2px}.wk-spot .main .ph{aspect-ratio:16/10}` },

    { id: 'velvet', en: 'Velvet', ar: 'مخمل', m: 'dark', d: ['#090d18', '#10162a', '#ecf0f7', '#8c96ae', MINT, '#b8a3ff'], l: ['#f1f2f7', '#ffffff', '#10162a', '#5c647a', NAVY, '#5aa991'],
      fl: 'Onest', fa: 'Noto Kufi Arabic', fd: 'Armstrong', h: 'center', nav: 'pill', sv: 'list', wk: 'spot', tm: 'circles', cl: 'cloud', pr: 'timeline', st: 'ring', up: 'cards', rl: 'phones', ct: 'card', an: 'blur', fx: 'none', tf: 'sweep', lo: 'orbit', r: 22, dw: 800, ls: '0', grain: true,
      css: `.hero[data-h=center] .panel{border-radius:999px 999px var(--r) var(--r)}` },

    { id: 'metro', en: 'Metro', ar: 'المترو', m: 'light', d: ['#0c1116', '#141b22', '#eef2f5', '#8c99a5', MINT, '#f5c84c'], l: ['#eef1f3', '#ffffff', '#0f1720', '#5c6772', NAVY, '#e2b232'],
      fl: 'Rubik', fa: 'Rubik', h: 'split', nav: 'bar', sv: 'grid', wk: 'grid', tm: 'list', cl: 'wall', pr: 'timeline', st: 'cards', up: 'feed', rl: 'grid', ct: 'split', an: 'side', fx: 'none', tf: 'none', lo: 'count', r: 10, dw: 700, order: O.web,
      css: `.sec::before{content:"";position:absolute;top:0;inset-inline:0;height:6px;background:linear-gradient(90deg,var(--ac) 0 33%,var(--ac2) 33% 66%,#92C5B4 66%)}.svc-grid .card{border-top:6px solid var(--ac)}.svc-grid .card:nth-child(3n+2){border-top-color:var(--ac2)}.svc-grid .card:nth-child(3n){border-top-color:#92C5B4}.eyb,.hero .eyb{background:var(--fg);color:var(--bg)!important;opacity:1!important;padding:4px 10px;border-radius:6px}.eyb::before{background:var(--ac2)}` },

    { id: 'lab', en: 'Lab', ar: 'المختبر', m: 'dark', d: ['#061010', '#0c1a1a', '#e3f6f2', '#7f9c97', '#86f2d2', '#58a6ff'], l: ['#eef6f4', '#ffffff', '#0a1a18', '#56706a', '#0f7f62', '#2d63c8'],
      fl: 'Space Grotesk', fa: 'Alexandria', fm: 'IBM Plex Mono', h: 'split', nav: 'bar', sv: 'tabs', wk: 'grid', tm: 'mono', cl: 'wall', pr: 'numbers', st: 'big', up: 'tick', rl: 'grid', ct: 'split', an: 'blur', fx: 'net', tf: 'scramble', lo: 'count', r: 12, dw: 700, order: O.sys, fxo: .55 },

    { id: 'cinema', en: 'Cinema', ar: 'السينما', m: 'dark', d: ['#050505', '#0e0e0f', '#f3f1ec', '#99968f', MINT, '#e9c46a'], l: ['#f2f0eb', '#ffffff', '#0b0b0c', '#5e5b55', NAVY, '#b8892a'],
      fl: 'Archivo', fa: 'Changa', h: 'full', nav: 'min', sv: 'tabs', wk: 'rail', tm: 'mono', cl: 'marquee', pr: 'numbers', st: 'inline', up: 'feed', rl: 'grid', ct: 'big', an: 'fade', fx: 'none', tf: 'split', lo: 'curtain', r: 4, dw: 900, tt: 'uppercase', grain: true, order: O.film,
      css: `.hero::after{content:"";position:absolute;inset:0;z-index:1;box-shadow:inset 0 0 220px 60px #000;pointer-events:none}.showreel{border-radius:0;aspect-ratio:2.39/1}.reel{border-radius:4px}` },

    { id: 'rooftop', en: 'Rooftop', ar: 'السطح', m: 'dark', d: ['#0c0f17', '#151a25', '#f3efe7', '#a39c90', MINT, '#f0c27b'], l: ['#f5f1ea', '#fffdf9', '#151a25', '#6d675d', NAVY, '#c48a2c'],
      fl: 'Plus Jakarta Sans', fa: 'Tajawal', h: 'full', nav: 'pill', sv: 'grid', wk: 'masonry', tm: 'polaroid', cl: 'cloud', pr: 'cards', st: 'cards', up: 'cards', rl: 'phones', ct: 'card', an: 'up', fx: 'none', tf: 'none', lo: 'pdraw', r: 20, dw: 800, order: O.people,
      css: `.tick{background:var(--ac2);color:#151a25;border:0}.tick span::after{background:#151a25}` },

    { id: 'waves', en: 'Waves', ar: 'أمواج', m: 'dark', d: ['#041018', '#0a1b26', '#e6f3f6', '#88a3ae', MINT, '#5aa2ff'], l: ['#eef5f7', '#ffffff', '#082230', '#527080', NAVY, '#3d9f87'],
      fl: 'Outfit', fa: 'Vazirmatn', h: 'center', nav: 'bar', sv: 'accordion', wk: 'rail', tm: 'circles', cl: 'marquee', pr: 'timeline', st: 'big', up: 'cards', rl: 'rail', ct: 'big', an: 'up', fx: 'waves', tf: 'split', lo: 'orbit', r: 30, dw: 600, fr: 'mq' },

    { id: 'origami', en: 'Origami', ar: 'أوريغامي', m: 'light', d: ['#0e141b', '#161e28', '#eef2f6', '#8c98a5', MINT, '#90b4ea'], l: ['#f1f4f6', '#ffffff', '#122a44', '#5c6b7a', NAVY, '#4f9e86'],
      fl: 'Lexend', fa: 'Readex Pro', h: 'cards', nav: 'pill', sv: 'grid', wk: 'grid', tm: 'cards', cl: 'cloud', pr: 'cards', st: 'cards', up: 'cards', rl: 'phones', ct: 'card', an: 'flip', fx: 'none', tf: 'none', lo: 'pdraw', r: 4, dw: 700,
      css: `.card{clip-path:polygon(0 0,calc(100% - 28px) 0,100% 28px,100% 100%,0 100%)}.card::after{content:"";position:absolute;top:0;inset-inline-end:0;width:28px;height:28px;background:linear-gradient(225deg,transparent 50%,color-mix(in srgb,var(--ac) 35%,var(--bg)) 50%)}html[dir=rtl] .card{clip-path:polygon(0 28px,28px 0,100% 0,100% 100%,0 100%)}html[dir=rtl] .card::after{background:linear-gradient(135deg,transparent 50%,color-mix(in srgb,var(--ac) 35%,var(--bg)) 50%)}.svc-grid .card,.proc-cards .card,.upd .card{position:relative}` },

    { id: 'lens', en: 'Lens', ar: 'العدسة', m: 'dark', d: ['#000000', '#0b0b0d', '#f1f1f1', '#8f8f94', MINT, '#b2a4ff'], l: ['#f2f2f2', '#ffffff', '#0b0b0d', '#5f5f66', NAVY, '#5aa991'],
      fl: 'Inter Tight', fa: 'IBM Plex Sans Arabic', h: 'circle', nav: 'bar', sv: 'list', wk: 'spot', tm: 'mono', cl: 'wall', pr: 'numbers', st: 'big', up: 'feed', rl: 'grid', ct: 'big', an: 'scale', fx: 'none', tf: 'none', lo: 'orbit', r: 14, dw: 800, ls: '-.05em', cur: true, order: O.film },

    { id: 'marble', en: 'Marble', ar: 'رخام', m: 'light', d: ['#0e1116', '#171b21', '#f1efea', '#9a978f', MINT, '#c9b28a'], l: ['#f4f2ee', '#fbfaf8', '#141a24', '#6b6862', NAVY, '#9c8457'],
      fl: 'Manrope', fa: 'Noto Kufi Arabic', h: 'minimal', nav: 'bar', sv: 'accordion', wk: 'spot', tm: 'circles', cl: 'wall', pr: 'numbers', st: 'big', up: 'feed', rl: 'grid', ct: 'split', an: 'fade', fx: 'none', tf: 'none', lo: 'curtain', r: 6, dw: 500, ls: '-.03em', man: 'center',
      css: `.d{font-weight:500}.h2{font-weight:400}.eyb{letter-spacing:.3em}html[lang=ar] .eyb{letter-spacing:0}` },

    { id: 'holo', en: 'Holographic', ar: 'هولوغرام', m: 'light', d: ['#0a0b14', '#13152a', '#eef0fa', '#8f93ad', '#9ee6d3', '#b79cff'], l: ['#eef0f6', '#ffffff', '#141a33', '#5d6380', NAVY, '#7a5cff'],
      fl: 'Syne', fa: 'Alexandria', h: 'full', nav: 'pill', sv: 'bento', wk: 'grid', tm: 'circles', cl: 'cloud', pr: 'cards', st: 'cards', up: 'cards', rl: 'phones', ct: 'card', an: 'blur', fx: 'aurora', tf: 'sweep', lo: 'orbit', r: 26, dw: 800,
      css: `.btn{background:linear-gradient(110deg,#92C5B4,#a9c7ff,#d3b6ff,#92C5B4);background-size:200% 100%;animation:sw 6s linear infinite;color:#0b1626}.ct-card{background:linear-gradient(130deg,#92C5B4,#a9c7ff 50%,#d3b6ff);color:#0b1626}` },

    { id: 'stars', en: 'Starfield', ar: 'النجوم', m: 'dark', d: ['#02050b', '#0a101c', '#eaf1fb', '#8796ad', MINT, '#9fb6ff'], l: ['#eef2f8', '#ffffff', '#0a1324', '#56647b', NAVY, '#4f9a83'],
      fl: 'Sora', fa: 'IBM Plex Sans Arabic', h: 'center', nav: 'bar', sv: 'grid', wk: 'stack', tm: 'circles', cl: 'marquee', pr: 'timeline', st: 'ring', up: 'feed', rl: 'grid', ct: 'big', an: 'fade', fx: 'stars', tf: 'type', lo: 'orbit', r: 20, dw: 600 },

    { id: 'workshop', en: 'Workshop', ar: 'الورشة', m: 'light', d: ['#12100d', '#1b1814', '#f3eee6', '#a59c8f', MINT, '#e8a85d'], l: ['#f6f3ee', '#fffdfa', '#1d2733', '#6b665e', NAVY, '#c27a2c'],
      fl: 'Bricolage Grotesque', fa: 'Cairo', h: 'cards', nav: 'bar', sv: 'tabs', wk: 'masonry', tm: 'polaroid', cl: 'cloud', pr: 'cards', st: 'cards', up: 'feed', rl: 'phones', ct: 'split', an: 'rot', fx: 'none', tf: 'none', lo: 'pdraw', r: 12, dw: 800, grain: true, order: O.web,
      css: `.svc-tabs .tp .ph{transform:rotate(-1deg);box-shadow:0 20px 40px -24px rgba(0,0,0,.4)}.h2 .ac,.h2 em{font-style:normal;background:linear-gradient(transparent 60%,color-mix(in srgb,var(--ac2) 45%,transparent) 60%)}` },

    { id: 'monolith', en: 'Monolith', ar: 'المونوليث', m: 'dark', d: ['#0c1012', '#13191c', '#e9eef0', '#8a9599', MINT, '#c7d3d6'], l: ['#eef1f2', '#ffffff', '#0e1416', '#5a6568', NAVY, '#4f9a83'],
      fl: 'Unbounded', fa: 'Noto Kufi Arabic', h: 'full', nav: 'min', sv: 'list', wk: 'stack', tm: 'mono', cl: 'wall', pr: 'numbers', st: 'big', up: 'feed', rl: 'grid', ct: 'big', an: 'scale', fx: 'none', tf: 'none', lo: 'count', r: 0, dw: 600, tt: 'uppercase', ls: '-.02em', grain: true, hh: true,
      css: `[data-anim=scale]{--dur:1.4s}.hero[data-h=full] .h1{font-size:clamp(40px,7vw,120px)}` },

    { id: 'ribbon', en: 'Ribbon', ar: 'الشريط', m: 'light', d: ['#0b1220', '#121b2d', '#edf2f8', '#8b98ac', MINT, '#87a8e6'], l: ['#f3f6f5', '#ffffff', '#122842', '#5a6a7a', NAVY, '#4f9e86'],
      fl: 'Figtree', fa: 'Alexandria', h: 'split', nav: 'pill', sv: 'rail', wk: 'rail', tm: 'cards', cl: 'marquee', pr: 'timeline', st: 'big', up: 'tick', rl: 'rail', ct: 'card', an: 'up', fx: 'none', tf: 'split', lo: 'pdraw', r: 24, dw: 800, fr: 'mq',
      css: `.hero[data-h=split] .frame{border-radius:200px 24px 200px 24px}` },

    { id: 'datagrid', en: 'Data Grid', ar: 'شبكة البيانات', m: 'dark', d: ['#030b0e', '#08161b', '#d8f3ee', '#6e918b', '#6ff0c9', '#4aa3ff'], l: ['#f0f5f4', '#ffffff', '#081a1d', '#58706c', '#0c7458', '#2558b8'],
      fl: 'IBM Plex Mono', fa: 'IBM Plex Sans Arabic', fd: 'Space Grotesk', fm: 'IBM Plex Mono', h: 'terminal', nav: 'bar', sv: 'grid', wk: 'list', tm: 'list', cl: 'wall', pr: 'numbers', st: 'big', up: 'tick', rl: 'grid', ct: 'split', an: 'fade', fx: 'grid', tf: 'scramble', lo: 'count', r: 4, dw: 700, order: O.sys,
      css: `.stats .st b{font-family:var(--fm)}.card{background:color-mix(in srgb,var(--bg2) 70%,transparent)}` },

    { id: 'sunrise', en: 'Sunrise', ar: 'الشروق', m: 'light', d: ['#0d1218', '#151c25', '#f1ede8', '#9c958d', '#f2b9a0', MINT], l: ['#f5efe9', '#fffaf6', '#1a2433', '#6b6560', NAVY, '#e0896a'],
      fl: 'Albert Sans', fa: 'Readex Pro', h: 'center', nav: 'bar', sv: 'accordion', wk: 'grid', tm: 'circles', cl: 'cloud', pr: 'timeline', st: 'big', up: 'cards', rl: 'phones', ct: 'big', an: 'fade', fx: 'none', tf: 'none', lo: 'curtain', r: 18, dw: 600, man: 'center', order: O.lean,
      css: `body{background:linear-gradient(180deg,var(--bg) 0%,color-mix(in srgb,var(--ac2) 10%,var(--bg)) 100%)}` },

    { id: 'cubes', en: 'Blocks', ar: 'المكعّبات', m: 'light', d: ['#0d1117', '#151b23', '#eef2f6', '#8c98a5', MINT, '#7da2e8'], l: ['#f2f2ef', '#ffffff', '#132a45', '#5d6875', NAVY, '#5aa991'],
      fl: 'Lexend', fa: 'Tajawal', h: 'bento', nav: 'bar', sv: 'bento', wk: 'grid', tm: 'cards', cl: 'wall', pr: 'cards', st: 'cards', up: 'cards', rl: 'grid', ct: 'card', an: 'scale', fx: 'none', tf: 'none', lo: 'pdraw', r: 8, dw: 800, order: O.sys,
      css: `.hb>*:nth-child(odd){transform:translateY(0)}.card{box-shadow:6px 6px 0 color-mix(in srgb,var(--ac) 25%,transparent)}` },

    { id: 'analog', en: 'Contact Sheet', ar: 'الشريط الفوتوغرافي', m: 'dark', d: ['#121212', '#1b1b1b', '#f0ede6', '#9b978f', MINT, '#f2d06b'], l: ['#ecebe7', '#f8f7f3', '#151515', '#5f5c56', NAVY, '#c79a1d'],
      fl: 'DM Sans', fa: 'Cairo', fm: 'Space Mono', h: 'cards', nav: 'bar', sv: 'list', wk: 'grid', tm: 'mono', cl: 'wall', pr: 'numbers', st: 'inline', up: 'feed', rl: 'grid', ct: 'split', an: 'fade', fx: 'none', tf: 'none', lo: 'count', r: 2, dw: 700, grain: true, order: O.film,
      css: `.wk .ph,.fan figure,.reel{border:8px solid #0b0b0b!important;outline:1px solid #333;border-radius:2px}.wk h3::before{content:attr(data-n);}.wk p,.eyb{font-family:var(--fm)}.fan figure{border-bottom-width:28px!important}` },

    { id: 'zen', en: 'Zen Garden', ar: 'حديقة زِن', m: 'light', d: ['#0f1311', '#171d1a', '#eef0ea', '#949a92', MINT, '#c4b99a'], l: ['#f1efe9', '#faf9f5', '#1c2a26', '#6a6f68', NAVY, '#8a9a7a'],
      fl: 'Manrope', fa: 'IBM Plex Sans Arabic', h: 'minimal', nav: 'min', sv: 'accordion', wk: 'masonry', tm: 'circles', cl: 'cloud', pr: 'timeline', st: 'big', up: 'feed', rl: 'grid', ct: 'big', an: 'fade', fx: 'none', tf: 'none', lo: 'curtain', r: 999, dw: 400, ls: '-.02em', man: 'center', order: O.lean,
      css: `.card,.brw,.wk .ph,.svc-tabs .tp .ph,.showreel,.reel,.hwide .ph{border-radius:28px}.btn{border-radius:99px}.d{font-weight:400}.sec{padding-block:clamp(110px,15vw,240px)}` },

    { id: 'portal', en: 'Portal', ar: 'البوّابة', m: 'dark', d: ['#040a0c', '#0a1518', '#e4f4f1', '#80a09a', '#7ff0cc', '#4fb0ff'], l: ['#eef5f4', '#ffffff', '#081b1d', '#56706b', '#0d7a5d', '#2860c0'],
      fl: 'Syne', fa: 'Alexandria', h: 'circle', nav: 'pill', sv: 'grid', wk: 'stack', tm: 'circles', cl: 'cloud', pr: 'timeline', st: 'ring', up: 'cards', rl: 'phones', ct: 'big', an: 'scale', fx: 'rings', tf: 'scramble', lo: 'orbit', r: 22, dw: 800, cur: true, fxo: .5 },

    { id: 'billboard', en: 'Billboard', ar: 'اللوحات', m: 'dark', d: ['#0a1020', '#121a30', '#f1f4fa', '#8f9ab3', MINT, '#ffd166'], l: ['#f0f2f7', '#ffffff', '#0d1426', '#58627a', NAVY, '#d9a21b'],
      fl: 'Archivo', fa: 'Changa', h: 'marquee', nav: 'bar', sv: 'grid', wk: 'rail', tm: 'cards', cl: 'marquee', pr: 'cards', st: 'big', up: 'tick', rl: 'rail', ct: 'card', an: 'side', fx: 'none', tf: 'none', lo: 'count', r: 6, dw: 900, tt: 'uppercase', ls: '-.03em', fr: 'mq', order: O.work },

    { id: 'satellite', en: 'Satellite', ar: 'القمر الصناعي', m: 'dark', d: ['#01040a', '#080f1c', '#e8eff9', '#8594ab', MINT, '#6fa8ff'], l: ['#eef2f8', '#ffffff', '#081227', '#55637a', NAVY, '#4f9a83'],
      fl: 'Space Grotesk', fa: 'Noto Kufi Arabic', fm: 'IBM Plex Mono', h: 'full', nav: 'bar', sv: 'tabs', wk: 'spot', tm: 'cards', cl: 'wall', pr: 'timeline', st: 'ring', up: 'feed', rl: 'grid', ct: 'split', an: 'up', fx: 'stars', tf: 'scramble', lo: 'orbit', r: 14, dw: 700, order: O.sys,
      css: `.hero .eyb::after{content:"  LAT 30.03 · LON 31.47";font-family:var(--fm);opacity:.6}` },

    { id: 'arabesque', en: 'Arabesque', ar: 'أرابيسك', m: 'light', d: ['#0b1424', '#122035', '#eef2f8', '#8c9ab0', MINT, '#d8b46a'], l: ['#eef1f6', '#ffffff', '#122a4a', '#5a6a80', NAVY, '#4f9e86'],
      fl: 'Readex Pro', fa: 'Alexandria', h: 'split', nav: 'bar', sv: 'grid', wk: 'grid', tm: 'circles', cl: 'cloud', pr: 'cards', st: 'ring', up: 'cards', rl: 'phones', ct: 'card', an: 'scale', fx: 'none', tf: 'split', lo: 'pdraw', r: 18, dw: 700, order: O.people,
      css: `body{background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80' viewBox='0 0 80 80'%3E%3Cpath d='M40 4l10 26 26 10-26 10-10 26-10-26L4 40l26-10z' fill='none' stroke='%2392C5B4' stroke-opacity='.22'/%3E%3C/svg%3E");background-size:80px}.hero[data-h=split] .frame{clip-path:polygon(50% 0,100% 18%,100% 82%,50% 100%,0 82%,0 18%);border-radius:0}.ico{clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%);border-radius:0}` },

    { id: 'tower', en: 'Tower', ar: 'البرج', m: 'dark', d: ['#06101c', '#0c1a2b', '#ecf2f8', '#8a9cb0', MINT, '#9fc0e8'], l: ['#eef3f7', '#ffffff', '#0b1a2b', '#566779', NAVY, '#4f9a83'],
      fl: 'Urbanist', fa: 'Cairo', fd: 'Armstrong', h: 'full', nav: 'bar', sv: 'list', wk: 'stack', tm: 'cards', cl: 'wall', pr: 'timeline', st: 'big', up: 'cards', rl: 'grid', ct: 'card', an: 'up', fx: 'none', tf: 'split', lo: 'pdraw', r: 10, dw: 800, ls: '0', hh: true,
      css: `.hero[data-h=full] .media img,.hero[data-h=full] .media video{transform:scale(calc(1 + var(--p,0) * .15));transition:transform .1s linear}` }
  ]
  window.PTHEMES = T
})()
