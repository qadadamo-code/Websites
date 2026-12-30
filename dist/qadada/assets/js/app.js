/* عائلة قدادة — site motion, hero olive tree, Gaza roots map, world presence map */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const NS = 'http://www.w3.org/2000/svg';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasGsap = typeof gsap !== 'undefined';
  if (reduced || !hasGsap) document.documentElement.classList.add('reduced');
  if (hasGsap && typeof ScrollTrigger !== 'undefined') gsap.registerPlugin(ScrollTrigger);

  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  };
  // deterministic random so the tree is the same on every visit
  let seed = 1175;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const rr = (a, b) => a + (b - a) * rnd();

  /* ---------- Smooth scroll ---------- */
  let lenis = null;
  if (!reduced && typeof Lenis !== 'undefined') {
    lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    if (hasGsap) {
      lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(t => lenis.raf(t * 1000));
      gsap.ticker.lagSmoothing(0);
    }
  }
  window.QLenis = lenis;
  const scrollToEl = target => {
    if (!target) return;
    if (lenis) lenis.scrollTo(target, { offset: -60, duration: 1.4 });
    else target.scrollIntoView({ behavior: 'smooth' });
  };
  $$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
    const id = a.getAttribute('href');
    if (id.length < 2) return;
    const t = $(id);
    if (!t) return;
    e.preventDefault();
    closeMenu();
    scrollToEl(t);
    if (a.hasAttribute('data-suggest')) setTimeout(() => window.QTree && window.QTree.suggest(), 900);
  }));

  /* ---------- Header & menu ---------- */
  const hdr = $('#hdr'), nav = $('#nav'), menuBtn = $('#menuBtn');
  const onScroll = () => hdr.classList.toggle('is-solid', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  function closeMenu() { nav.classList.remove('is-open'); menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', () => {
    const open = !nav.classList.contains('is-open');
    nav.classList.toggle('is-open', open);
    menuBtn.setAttribute('aria-expanded', String(open));
  });

  /* ---------- Hero olive tree (braided trunk like the family seal) ---------- */
  const tree = $('#heroTree');
  const groups = { trunk: [], branches: [], leaves: [], roots: [], gold: null };
  function buildHeroTree() {
    const defs = el('defs', {}, tree);
    const bark = el('linearGradient', { id: 'bark', x1: 0, x2: 1 }, defs);
    [['0', '#3b1d07'], ['.45', '#8b5a2b'], ['.7', '#6b3d16'], ['1', '#2e1604']].forEach(([o, c]) => el('stop', { offset: o, 'stop-color': c }, bark));
    const glow = el('radialGradient', { id: 'heroGlow' }, defs);
    el('stop', { offset: 0, 'stop-color': '#e8cd7a', 'stop-opacity': '.35' }, glow);
    el('stop', { offset: 1, 'stop-color': '#e8cd7a', 'stop-opacity': '0' }, glow);
    el('ellipse', { cx: 500, cy: 470, rx: 470, ry: 380, fill: 'url(#heroGlow)' }, tree);

    const GROUND = 820, TOP = 560, CX = 500;
    const rootsG = el('g', {}, tree);
    const canopy = el('g', { class: 'ht-canopy' }, tree);
    const branchG = el('g', {}, canopy);
    const leafG = el('g', {}, canopy);

    // roots
    function root(x, y, ang, len, w, d) {
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      const cx = x + Math.cos(ang + rr(-.5, .5)) * len * .5, cy = y + Math.sin(ang + rr(-.3, .3)) * len * .5;
      const p = el('path', { d: `M${x} ${y} Q${cx} ${cy} ${x2} ${y2}`, class: 'ht-root', 'stroke-width': w, pathLength: 1 }, rootsG);
      groups.roots.push(p);
      if (d > 0) for (let i = 0; i < 2; i++) root(x2, y2, ang + rr(-.7, .7), len * rr(.55, .75), w * .6, d - 1);
    }
    [Math.PI * .92, Math.PI * .75, Math.PI * .55, Math.PI * .38, Math.PI * .2, Math.PI * .08].forEach((a, i) => root(CX + (i - 2.5) * 6, GROUND - 4, a, rr(70, 120), 9 - Math.abs(i - 2.5), 2));
    // golden root reaching down to Gaza
    const gold = el('path', { d: `M${CX + 4} ${GROUND} C ${CX + 30} ${GROUND + 60}, ${CX + 90} ${GROUND + 70}, ${CX + 120} ${GROUND + 128}`, class: 'ht-root ht-root--gold', 'stroke-width': 3, pathLength: 1 }, rootsG);
    groups.gold = gold;
    const pin = el('g', { opacity: 0 }, rootsG);
    el('circle', { cx: CX + 120, cy: GROUND + 134, r: 6, fill: '#e8cd7a' }, pin);
    el('circle', { cx: CX + 120, cy: GROUND + 134, r: 6, class: 'gm-pulse' }, pin);
    const t1 = el('text', { x: CX + 140, y: GROUND + 142, class: 'ht-label', 'text-anchor': 'end' }, pin); t1.textContent = 'فلسطين';
    const t2 = el('text', { x: CX + 196, y: GROUND + 142, class: 'ht-label-s', 'text-anchor': 'end' }, pin); t2.textContent = '';
    groups.pin = pin;

    // braided trunk: three strands twisting around each other
    for (let s = 0; s < 3; s++) {
      let d = '';
      for (let i = 0; i <= 30; i++) {
        const t = i / 30, y = GROUND - (GROUND - TOP) * t;
        const w = 30 - 16 * t;
        const x = CX + Math.sin(t * Math.PI * 2.4 + s * 2.094) * w + (t > .85 ? (s - 1) * (t - .85) * 120 : 0);
        d += (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1);
      }
      const p = el('path', { d, class: 'ht-branch', stroke: 'url(#bark)', 'stroke-width': 26 - s * 2, pathLength: 1 }, branchG);
      groups.trunk.push(p);
    }
    const leafColors = ['#6e7b34', '#8a9a45', '#4c5a22', '#a3ad62', '#5d6b2a', '#7d8b3a'];
    function leafCluster(x, y, ang, n) {
      // leaves grow per cluster with a CSS animation (thousands of per-leaf tweens froze phones)
      const g = el('g', { class: 'ht-cl', style: `--d:${(1.9 + rnd() * 1.6).toFixed(2)}s` }, leafG);
      if (innerWidth < 760) n = Math.ceil(n * .55);
      for (let i = 0; i < n; i++) {
        const a = ang + rr(-1.6, 1.6), len = rr(16, 26);
        const lx = x + rr(-14, 14), ly = y + rr(-12, 12);
        const L = el('path', {
          d: `M0 0 C${len * .3} ${-len * .17} ${len * .75} ${-len * .17} ${len} 0 C${len * .75} ${len * .17} ${len * .3} ${len * .17} 0 0Z`,
          fill: leafColors[(rnd() * leafColors.length) | 0],
          transform: `translate(${lx.toFixed(1)} ${ly.toFixed(1)}) rotate(${(a * 180 / Math.PI).toFixed(0)})`,
          class: 'ht-leaf'
        }, g);
      }
      if (rnd() < .45) {
        const o = el('ellipse', { cx: x + rr(-8, 8), cy: y + rr(-4, 8), rx: 4.2, ry: 5.6, fill: rnd() < .5 ? '#8f9b38' : '#3f4a17' }, g);
        void o;
      }
    }
    function branch(x, y, ang, len, w, d) {
      const x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      const bend = rr(-.35, .35);
      const cx = x + Math.cos(ang + bend) * len * .55, cy = y + Math.sin(ang + bend) * len * .55;
      const p = el('path', { d: `M${x.toFixed(1)} ${y.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`, class: 'ht-branch', stroke: 'url(#bark)', 'stroke-width': Math.max(1.4, w).toFixed(1), pathLength: 1 }, branchG);
      (groups.branches[6 - d] = groups.branches[6 - d] || []).push(p);
      if (d <= 3) leafCluster(x2, y2, ang, d <= 1 ? 9 : 6);
      if (d <= 2) leafCluster((x + x2) / 2, (y + y2) / 2, ang, 4);
      if (d > 0) {
        const kids = d > 4 ? 2 : (rnd() < .6 ? 2 : 3);
        for (let i = 0; i < kids; i++) {
          const spread = kids === 2 ? (i ? 1 : -1) * rr(.32, .6) : (i - 1) * rr(.45, .62);
          let na = ang + spread;
          na = Math.max(-Math.PI + .12, Math.min(-.12, na + (na < -Math.PI / 2 ? .06 : -.06) * 0));
          branch(x2, y2, na, len * rr(.7, .8), w * .66, d - 1);
        }
      }
    }
    const mains = [-1.05, -.6, -.2, .2, .6, 1.05];
    mains.forEach((m, i) => branch(CX + (i - 2.5) * 5, TOP + 6, -Math.PI / 2 + m * 1.05, rr(120, 150) * (1 - Math.abs(m) * .12), 15, 5));
    groups.canopy = canopy;
  }

  function animateHero() {
    const title = $$('.hero__line');
    if (reduced || !hasGsap) {
      groups.pin.setAttribute('opacity', 1);
      tree.classList.add('is-static');
      return;
    }
    const all = [...groups.trunk, ...groups.branches.flat(), ...groups.roots, groups.gold];
    all.forEach(p => { p.style.strokeDasharray = 1; p.style.strokeDashoffset = 1; });
    gsap.set('.hero__eyebrow, .hero__motto, .hero__lead, .hero__actions, .hero__scroll', { opacity: 0, y: 24 });
    gsap.set(title, { yPercent: 110 });
    const tl = gsap.timeline({ delay: .2 });
    tl.to(groups.roots, { strokeDashoffset: 0, duration: 1.4, stagger: .01, ease: 'power2.out' }, 0)
      .to(groups.trunk, { strokeDashoffset: 0, duration: 1.3, stagger: .12, ease: 'power2.inOut' }, .2);
    groups.branches.forEach((lvl, i) => lvl && tl.to(lvl, { strokeDashoffset: 0, duration: .7, stagger: { amount: .25 }, ease: 'power1.out' }, 1.1 + i * .32));
    tree.classList.add('is-grow');
    tl.to(groups.gold, { strokeDashoffset: 0, duration: 1.2, ease: 'power2.inOut' }, 2.4)
      .to(groups.pin, { attr: { opacity: 1 }, duration: .6 }, 3.3)
      .to(title, { yPercent: 0, duration: 1.1, stagger: .14, ease: 'power4.out' }, .5)
      .to('.hero__eyebrow, .hero__motto, .hero__lead, .hero__actions, .hero__scroll', { opacity: 1, y: 0, duration: .9, stagger: .1, ease: 'power3.out' }, .9);
    // gentle breathing of the canopy
    if (innerWidth >= 1024) gsap.to(groups.canopy, { rotation: .9, svgOrigin: '500 820', duration: 4.5, yoyo: true, repeat: -1, ease: 'sine.inOut', delay: 4 });
    // scroll: tree rises, content drifts
    gsap.to('#heroTree', { yPercent: -8, scale: 1.06, ease: 'none', scrollTrigger: { trigger: '#hero', start: 'top top', end: 'bottom top', scrub: true } });
    gsap.to('.hero__content', { y: -80, opacity: .1, ease: 'none', scrollTrigger: { trigger: '#hero', start: 'center center', end: 'bottom top', scrub: true } });
  }

  /* ---------- Elders: show the title (الحاج / المرحوم) as a small line above the name ---------- */
  document.querySelectorAll('.elder__body h4').forEach(h => {
    const m = h.textContent.match(/^\s*((?:الحاج|المرحوم|الشهيد)(?:\s+(?:الحاج|المرحوم))*)\s+(.+)$/);
    if (!m) return;
    h.textContent = '';
    const t = document.createElement('span'); t.className = 'elder__title'; t.textContent = m[1];
    h.append(t, document.createTextNode(m[2]));
  });

  /* ---------- Loader ---------- */
  let booted = false;
  function hideLoader() {
    if (booted) return;
    booted = true;
    const l = $('#loader');
    l.classList.add('is-done');
    setTimeout(() => l.remove(), 900);
    animateHero();
    initScrollFx();
  }

  /* ---------- Scroll reveals & small drawings ---------- */
  function initScrollFx() {
    if (reduced || !hasGsap) {
      $$('[pathLength]').forEach(p => (p.style.strokeDashoffset = 0));
      $$('.tl__item').forEach(i => i.classList.add('is-on'));
      $$('.reveal').forEach(r => r.classList.add('is-in'));
      return;
    }
    const showBatch = batch => {
      batch = batch.filter(el => !el.classList.contains('is-in'));
      if (!batch.length) return;
      batch.forEach(el => el.classList.add('is-in'));
      gsap.to(batch, { opacity: 1, y: 0, scale: 1, duration: 1.1, ease: 'expo.out', stagger: .09, overwrite: true });
    };
    ScrollTrigger.batch('.reveal', { start: 'top 90%', end: 'bottom top', onEnter: showBatch, onEnterBack: showBatch, onLeave: showBatch, onLeaveBack: () => {} });
    gsap.to('#spinePath', { strokeDashoffset: 0, ease: 'none', scrollTrigger: { trigger: '#roots', start: 'top 70%', end: 'bottom 60%', scrub: true } });
    $$('[data-count]').forEach(b => {
      const end = +b.dataset.count, pre = b.dataset.prefix || '', o = { v: 0 };
      gsap.to(o, { v: end, duration: 2, ease: 'power2.out', scrollTrigger: { trigger: b, start: 'top 90%' }, onUpdate: () => (b.textContent = pre + Math.round(o.v)) });
    });
    // genealogy chain grows link by link
    const items = $$('.chain__list li');
    gsap.set(items, { opacity: 0, y: -14 });
    gsap.to(items, { opacity: 1, y: 0, duration: .55, stagger: .22, ease: 'power2.out', scrollTrigger: { trigger: '#chain', start: 'top 75%' } });
    gsap.to('.fork__lines path', { strokeDashoffset: 0, duration: 1.2, stagger: .2, ease: 'power2.inOut', scrollTrigger: { trigger: '.fork', start: 'top 75%' } });
    // timeline
    gsap.to('.tl__line i', { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '#timeline', start: 'top 60%', end: 'bottom 60%', scrub: true } });
    $$('.tl__item').forEach(it => {
      ScrollTrigger.create({ trigger: it, start: 'top 62%', onEnter: () => it.classList.add('is-on'), onLeaveBack: () => it.classList.remove('is-on') });
      gsap.from(it.children, { opacity: 0, x: (i) => (i ? -40 : 40), duration: .9, ease: 'power3.out', scrollTrigger: { trigger: it, start: 'top 82%' } });
    });
    gsap.from('.hyp__card', { rotateX: -18, transformPerspective: 900, transformOrigin: '50% 0%', duration: 1.1, stagger: .12, ease: 'power3.out', scrollTrigger: { trigger: '.hyp', start: 'top 80%' } });
    initMap();
  }

  /* ---------- Gaza & Jaffa mini map ---------- */
  function buildGazaMini() {
    const svg = $('#gazaMini');
    if (!svg || !window.QGEO) return;
    svg.setAttribute('viewBox', '0 0 300 360'); svg.setAttribute('direction', 'ltr');
    const B = { x0: 34.12, x1: 35.22, y0: 31.12, y1: 32.26 };
    const k = Math.cos(31.7 * Math.PI / 180);
    const sx = 300 / ((B.x1 - B.x0) * k), sy = 360 / (B.y1 - B.y0);
    const s = Math.min(sx, sy);
    const P = (lon, lat) => [((lon - B.x0) * k * s), (B.y1 - lat) * s];
    const ring = str => str.split(' ').map(p => { const [a, b] = p.split(',').map(Number); return P(a, b).map(v => v.toFixed(1)).join(','); }).join(' ');
    const defs = el('defs', {}, svg);
    const g = el('linearGradient', { id: 'gmFill', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el('stop', { offset: 0, 'stop-color': '#c8102e', 'stop-opacity': '.85' }, g);
    el('stop', { offset: 1, 'stop-color': '#7d0a1c', 'stop-opacity': '.85' }, g);
    (QGEO.countries.ps || []).forEach(r => el('polygon', { points: ring(r), class: 'gm-pal' }, svg));
    const coast = [[34.22, 31.32], [34.36, 31.45], [34.49, 31.6], [34.57, 31.69], [34.65, 31.82], [34.71, 31.95], [34.75, 32.05], [34.79, 32.15], [34.81, 32.26]];
    el('polyline', { points: coast.map(c => P(...c).map(v => v.toFixed(1)).join(',')).join(' '), class: 'gm-coast' }, svg);
    if (QGEO.gaza) el('polygon', { points: ring(QGEO.gaza), class: 'gm-strip' }, svg);
    const gz = P(34.4667, 31.5017), jf = P(34.7522, 32.0504);
    const arc = el('path', { d: `M${jf[0]} ${jf[1]} Q ${jf[0] + 60} ${(jf[1] + gz[1]) / 2} ${gz[0]} ${gz[1]}`, class: 'gm-arc' }, svg);
    const sea = el('text', { x: 18, y: 120, class: 'gm-txt', opacity: '.45', 'text-anchor': 'start' }, svg); sea.textContent = 'البحر المتوسط';
    [[gz, 'غزة', true], [jf, 'يافا', false]].forEach(([p, name, big]) => {
      el('circle', { cx: p[0], cy: p[1], r: big ? 5.5 : 4, class: 'gm-pin' }, svg);
      if (big) el('circle', { cx: p[0], cy: p[1], r: 6, class: 'gm-pulse' }, svg);
      const t = el('text', { x: p[0] + 14, y: p[1] + 6, class: 'gm-txt' + (big ? ' gm-txt--big' : ''), 'text-anchor': 'start' }, svg);
      t.textContent = name;
    });
    if (hasGsap && !reduced) gsap.fromTo(arc, { strokeDashoffset: 120 }, { strokeDashoffset: 0, duration: 6, repeat: -1, ease: 'none' });
  }

  /* ---------- World presence map (canvas, scroll story) ---------- */
  const CITIES = [
    { id: 'gaza', name: 'فلسطين', country: '', sub: 'وطن العائلة', code: 'PS', lon: 34.4667, lat: 31.5017, stage: 0, origin: true },
    { id: 'eg', name: 'مصر', country: '', sub: 'جمهورية مصر العربية', code: 'EG', lon: 31.2357, lat: 30.0444, stage: 1, hideAt: 2.3 },
    { id: 'jo', name: 'الأردن', country: '', sub: 'المملكة الأردنية الهاشمية', code: 'JO', lon: 35.9106, lat: 31.9539, stage: 1, hideAt: 2.3 },
    { id: 'sa', name: 'السعودية', country: '', sub: 'المملكة العربية السعودية', code: 'SA', lon: 46.7, lat: 24.7, stage: 1 },
    { id: 'tr', name: 'تركيا', country: '', sub: 'الجمهورية التركية', code: 'TR', lon: 32.85, lat: 39.93, stage: 2 },
    { id: 'bg', name: 'بلغاريا', country: '', sub: 'جمهورية بلغاريا', code: 'BG', lon: 25.48, lat: 42.73, stage: 2 },
    { id: 'ru', name: 'روسيا', country: '', sub: 'الاتحاد الروسي', code: 'RU', lon: 37.62, lat: 55.75, stage: 2 },
    { id: 'se', name: 'السويد', country: '', sub: 'مملكة السويد', code: 'SE', lon: 18.07, lat: 59.33, stage: 2 },
    { id: 'ie', name: 'إيرلندا', country: '', sub: 'جمهورية إيرلندا', code: 'IE', lon: -6.26, lat: 53.35, stage: 2 },
    { id: 'be', name: 'بلجيكا', country: '', sub: 'مملكة بلجيكا', code: 'BE', lon: 4.35, lat: 50.85, stage: 2 },
    { id: 'es', name: 'إسبانيا', country: '', sub: 'مملكة إسبانيا', code: 'ES', lon: -3.70, lat: 40.42, stage: 2 },
    { id: 'us', name: 'الولايات المتحدة', country: '', sub: 'الولايات المتحدة الأمريكية', code: 'US', lon: -88.0198, lat: 44.5192, stage: 3 },
    { id: 'ca', name: 'كندا', country: '', sub: 'كندا', code: 'CA', lon: -79.3832, lat: 43.6532, stage: 3 }
  ];
  function buildCityList() {
    const ul = $('#citiesList');
    CITIES.forEach(c => {
      const li = document.createElement('li');
      if (c.origin) li.className = 'is-origin';
      li.innerHTML = `<span class="flag">${c.code}</span><div><b>${c.name}</b><small>${c.sub || c.country || (c.code === 'TR' ? 'الجمهورية التركية' : 'جمهورية بلغاريا')}</small></div>`;
      ul.appendChild(li);
    });
  }

  function initMap() {
    const canvas = $('#mapCanvas');
    if (!canvas || !window.QGEO) return;
    const ctx = canvas.getContext('2d');
    const labelsBox = $('#mapLabels');
    const steps = $$('.mstep'), prog = $('#mapProg');
    let W = 0, H = 0, DPR = 1, progress = 0, visible = false, raf = 0;
    const toRad = d => d * Math.PI / 180;
    const merc = (lon, lat) => [toRad(lon), Math.log(Math.tan(Math.PI / 4 + toRad(lat) / 2))];
    // parse geometry once into mercator radians
    const parse = s => s.split(' ').map(p => { const [a, b] = p.split(',').map(Number); return merc(a, b); });
    const land = QGEO.land.map(parse);
    const countries = {};
    for (const k in QGEO.countries) countries[k] = QGEO.countries[k].map(parse);
    const gaza = QGEO.gaza ? parse(QGEO.gaza) : null;
    const cityM = CITIES.map(c => ({ ...c, m: merc(c.lon, c.lat) }));
    const origin = cityM[0];
    // camera keyframes: [lon, lat, visible longitude span]
    const CAMS = [[34.6, 31.75, 3.2], [38.5, 30.2, 30], [16, 47, 62], [-19, 40, 150]];
    const CAMS_M = [[34.6, 31.75, 2.6], [40, 29.5, 29], [17, 46, 54], [-19, 42, 150]];
    const labels = cityM.map(c => {
      const d = document.createElement('div');
      d.className = 'mlabel' + (c.origin ? ' mlabel--origin' : '');
      d.innerHTML = c.name + (c.country && !c.origin ? `<small>${c.country}</small>` : c.origin ? '<small>مستقرّ العائلة</small>' : '');
      labelsBox.appendChild(d);
      return d;
    });

    let dots = null;
    function makePattern() {
      const p = document.createElement('canvas');
      const s = Math.round(7 * DPR);
      p.width = p.height = s;
      const c = p.getContext('2d');
      c.fillStyle = 'rgba(120,92,30,.3)';
      c.beginPath(); c.arc(s / 2, s / 2, 1.05 * DPR, 0, Math.PI * 2); c.fill();
      dots = ctx.createPattern(p, 'repeat');
    }
    function resize() {
      labels.forEach(l => (l._w = l._h = 0));
      DPR = Math.min(2, devicePixelRatio || 1);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = W * DPR; canvas.height = H * DPR;
      makePattern();
      draw(performance.now());
    }
    const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    // camera: each stage frames the places shown so far, inside the free area
    // between the title (top) and the story card (bottom), so nothing is cut or covered
    const stepsBox = $('#mapSteps');
    const STAGE_SPAN = [3, 0, 0, 0]; // stage 0 = a close look at Palestine (degrees of longitude)
    function frame(stage) {
      const top = Math.min(H * .3, (innerWidth < 700 ? 120 : 150)) + 34;
      const cardH = stepsBox ? stepsBox.offsetHeight + 28 : 120;
      const bottom = H - cardH - 14;
      const left = 26, right = W - 26;
      const aw = Math.max(80, right - left), ah = Math.max(80, bottom - top);
      let scale, c;
      if (stage === 0) {
        scale = Math.min(aw, ah * 1.4) / toRad(STAGE_SPAN[0]);
        c = origin.m;
      } else {
        const pts = cityM.filter(q => q.stage <= stage).map(q => q.m);
        let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
        pts.forEach(m => { x0 = Math.min(x0, m[0]); x1 = Math.max(x1, m[0]); y0 = Math.min(y0, m[1]); y1 = Math.max(y1, m[1]); });
        const minSpan = toRad(stage === 1 ? 16 : 24);
        const bw = Math.max(x1 - x0, minSpan), bh = Math.max(y1 - y0, minSpan * .5);
        scale = Math.min(aw * .86 / bw, ah * .84 / bh);
        c = [(x0 + x1) / 2, (y0 + y1) / 2];
      }
      return { scale, c, cx: (left + right) / 2, cy: (top + bottom) / 2 };
    }
    function camera(s) {
      const i = Math.min(2, Math.floor(s)), t = ease(Math.min(1, Math.max(0, s - i)));
      const a = frame(i), b = frame(i + 1);
      const scale = Math.exp(Math.log(a.scale) + (Math.log(b.scale) - Math.log(a.scale)) * t);
      // move the point that sits at the frame centre smoothly
      const c = [a.c[0] + (b.c[0] - a.c[0]) * t, a.c[1] + (b.c[1] - a.c[1]) * t];
      return { scale, c, cx: a.cx + (b.cx - a.cx) * t, cy: a.cy + (b.cy - a.cy) * t };
    }
    function pathRings(rings, cam) {
      ctx.beginPath();
      for (const r of rings) {
        for (let i = 0; i < r.length; i++) {
          const x = cam.cx + (r[i][0] - cam.c[0]) * cam.scale, y = cam.cy - (r[i][1] - cam.c[1]) * cam.scale;
          i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
        }
        ctx.closePath();
      }
    }
    const proj = (m, cam) => [cam.cx + (m[0] - cam.c[0]) * cam.scale, cam.cy - (m[1] - cam.c[1]) * cam.scale];
    function arcPoint(a, b, t) {
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const dx = b[0] - a[0], dy = b[1] - a[1], dist = Math.hypot(dx, dy);
      const h = Math.min(dist * .32, 260);
      const cx = mx + (dy / (dist || 1)) * h * (dx < 0 ? 1 : -1), cy = my - Math.abs(dx / (dist || 1)) * h - h * .2;
      const u = 1 - t;
      return [u * u * a[0] + 2 * u * t * cx + t * t * b[0], u * u * a[1] + 2 * u * t * cy + t * t * b[1]];
    }
    function draw(now) {
      if (!W) return;
      const s = progress * 3;
      const cam = camera(s);
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      const bg = ctx.createRadialGradient(W * .35, H * .5, 0, W * .6, H * .5, Math.max(W, H) * .8);
      bg.addColorStop(0, '#f7f2e6'); bg.addColorStop(1, '#e7dec9');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      // land
      pathRings(land, cam);
      ctx.fillStyle = '#e3d8bf'; ctx.fill('evenodd');
      ctx.fillStyle = dots; ctx.fill('evenodd');
      ctx.strokeStyle = 'rgba(120,92,30,.28)'; ctx.lineWidth = 1; ctx.stroke();
      // family countries
      const litStage = { eg: 1, jo: 1, sa: 1, tr: 2, bg: 2, us: 3, ca: 3 };
      for (const k in litStage) {
        const a = Math.max(0, Math.min(1, (s - litStage[k] + .7) * 1.6));
        if (!a || !countries[k]) continue;
        pathRings(countries[k], cam);
        ctx.fillStyle = `rgba(164,124,37,${.26 * a})`; ctx.fill();
        ctx.strokeStyle = `rgba(140,104,28,${.7 * a})`; ctx.lineWidth = 1; ctx.stroke();
      }
      if (countries.ps) {
        pathRings(countries.ps, cam);
        ctx.fillStyle = 'rgba(29,68,48,.30)'; ctx.fill();
        ctx.strokeStyle = '#1d4430'; ctx.lineWidth = 1.4; ctx.stroke();
      }
      if (gaza) {
        pathRings([gaza], cam);
        ctx.fillStyle = 'rgba(200,16,46,.75)'; ctx.fill();
        ctx.strokeStyle = '#fff8e6'; ctx.lineWidth = 1.5; ctx.stroke();
      }
      const o = proj(origin.m, cam);
      // arcs
      cityM.forEach((c, i) => {
        if (c.origin) return;
        const start = c.stage === 0 ? 0 : c.stage - 1 + .35, len = c.stage === 0 ? .5 : .55;
        const t = Math.max(0, Math.min(1, (s - start) / len));
        c._t = t;
        const p = proj(c.m, cam);
        c._p = p;
        if (!t) return;
        ctx.beginPath();
        const N = 48;
        for (let j = 0; j <= N * t; j++) { const q = arcPoint(o, p, j / N); j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }
        const grad = ctx.createLinearGradient(o[0], o[1], p[0], p[1]);
        grad.addColorStop(0, 'rgba(29,68,48,.95)'); grad.addColorStop(1, 'rgba(164,124,37,.85)');
        ctx.strokeStyle = grad; ctx.lineWidth = 1.6; ctx.stroke();
        if (t >= 1) {
          // light travelling from Gaza
          const ph = ((now / 2600) + i * .17) % 1;
          const q = arcPoint(o, p, ph);
          ctx.fillStyle = '#a47c25';
          ctx.beginPath(); ctx.arc(q[0], q[1], 2.2, 0, Math.PI * 2); ctx.fill();
          const pr = (now / 1800 + i * .3) % 1;
          ctx.strokeStyle = `rgba(164,124,37,${1 - pr})`; ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(p[0], p[1], 4 + pr * 10, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = '#1d4430';
          ctx.beginPath(); ctx.arc(p[0], p[1], 4, 0, Math.PI * 2); ctx.fill();
        }
      });
      // origin
      for (let r = 0; r < 3; r++) {
        const pr = ((now / 2200) + r / 3) % 1;
        ctx.strokeStyle = `rgba(200,16,46,${.95 * (1 - pr)})`; ctx.lineWidth = 2.6;
        ctx.beginPath(); ctx.arc(o[0], o[1], 8 + pr * 54, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#fff8e6'; ctx.beginPath(); ctx.arc(o[0], o[1], 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.arc(o[0], o[1], 4.5, 0, Math.PI * 2); ctx.fill();
      // labels: keep them inside the map and never on top of each other
      const placed = [];
      const hit = r => placed.some(q => r.x < q.x + q.w + 4 && r.x + r.w + 4 > q.x && r.y < q.y + q.h + 3 && r.y + r.h + 3 > q.y);
      const order = cityM.map((c, i) => i).sort((a, b) => (cityM[b].origin ? 1 : 0) - (cityM[a].origin ? 1 : 0));
      order.forEach(i => {
        const c = cityM[i], el = labels[i];
        const p = c.origin ? o : c._p;
        const hideAt = W < 760 && c.hideM ? c.hideM : c.hideAt;
        let on = c.origin || (c._t >= 1 && !(hideAt && s > hideAt));
        const w = el._w || (el._w = el.offsetWidth), h = el._h || (el._h = el.offsetHeight);
        let pos = null;
        if (on) {
          const tries = [[-w / 2, -h - 12], [-w / 2, 12], [10, -h / 2], [-w - 10, -h / 2], [6, -h - 8], [-w - 6, -h - 8]];
          for (const [dx, dy] of tries) {
            let x = p[0] + dx, y = p[1] + dy;
            x = Math.max(8, Math.min(W - w - 8, x));
            if (y < 70 || y + h > H - 8) continue;
            const r = { x, y, w, h };
            if (c.origin || !hit(r)) { pos = r; break; }
          }
          if (!pos) on = false;
        }
        el.classList.toggle('is-on', !!on);
        if (pos) { placed.push(pos); el.style.transform = `translate(${pos.x}px,${pos.y}px)`; }
      });
      // steps
      const step = Math.min(3, Math.floor(s + .35));
      steps.forEach((st, i) => st.classList.toggle('is-on', i === step));
      if (prog) prog.style.transform = `scaleX(${progress})`;
    }
    function loop(now) { draw(now); raf = visible ? requestAnimationFrame(loop) : 0; }
    new IntersectionObserver(es => {
      visible = es[0].isIntersecting;
      if (visible && !raf) raf = requestAnimationFrame(loop);
    }).observe(canvas);
    addEventListener('resize', resize);
    resize();
    if (hasGsap && !reduced) {
      ScrollTrigger.create({ trigger: '#mapPin', pin: true, start: 'top top', end: '+=320%', scrub: true, onUpdate: self => (progress = self.progress) });
    } else {
      progress = 1;
    }
  }

  /* ---------- Boot ---------- */
  buildHeroTree();
  buildGazaMini();
  buildCityList();
  // show the page as soon as the HTML and scripts are ready; images and fonts keep loading behind it
  setTimeout(hideLoader, reduced ? 0 : 450);
})();

/* ---------------- Background music (oud theme) ----------------
   Browsers only allow sound after the visitor's first tap or key press, so the
   music starts with the first interaction unless the visitor turned it off. */
(() => {
  const btn = document.getElementById('music'), au = document.getElementById('bgm');
  if (!btn || !au) return;
  const KEY = 'qadada-music';
  let pref = null;
  try { pref = localStorage.getItem(KEY); } catch (e) {}
  let on = false, fadeT = 0;
  const TARGET = .55;
  // two oud pieces take turns: when one ends the other starts
  const TRACKS = ['assets/audio/olive-branch.mp3', 'assets/audio/mawtini-oud.mp3'];
  let ti = 0;
  au.addEventListener('ended', () => {
    ti = (ti + 1) % TRACKS.length;
    au.src = TRACKS[ti];
    if (on) au.play().catch(() => {});
  });
  function fade(to, ms, done) {
    cancelAnimationFrame(fadeT);
    const from = au.volume, t0 = performance.now();
    const step = now => {
      const k = Math.min(1, (now - t0) / ms);
      au.volume = Math.max(0, Math.min(1, from + (to - from) * k));
      if (k < 1) fadeT = requestAnimationFrame(step); else done && done();
    };
    fadeT = requestAnimationFrame(step);
  }
  function ui() {
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-pressed', on);
    btn.setAttribute('aria-label', on ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى');
    btn.querySelector('.music__txt').textContent = on ? 'إيقاف الموسيقى' : 'تشغيل الموسيقى';
  }
  function play(save) {
    au.volume = 0;
    const p = au.play();
    const ok = () => { on = true; ui(); fade(TARGET, 2200); };
    if (p && p.then) p.then(ok).catch(() => { on = false; ui(); }); else ok();
    if (save) try { localStorage.setItem(KEY, 'on'); } catch (e) {}
  }
  function stop(save) {
    on = false; ui();
    fade(0, 700, () => au.pause());
    if (save) try { localStorage.setItem(KEY, 'off'); } catch (e) {}
  }
  btn.addEventListener('click', e => { e.stopPropagation(); on ? stop(true) : play(true); });
  // try right away (works when the browser already trusts the site), otherwise on the first interaction
  const first = e => {
    if (e.target.closest && e.target.closest('#music')) return;
    off();
    if (pref !== 'off' && !on) play(false);
  };
  const evs = ['pointerdown', 'keydown', 'touchstart'];
  const off = () => evs.forEach(ev => removeEventListener(ev, first, true));
  if (pref !== 'off') {
    evs.forEach(ev => addEventListener(ev, first, true));
    setTimeout(() => { if (!on) { au.volume = 0; const p = au.play(); p && p.then && p.then(() => { off(); on = true; ui(); fade(TARGET, 2200); }).catch(() => {}); } }, 1600);
  }
  // pause when the tab is hidden, resume when back
  document.addEventListener('visibilitychange', () => { if (!on) return; document.hidden ? au.pause() : au.play().catch(() => {}); });
  setTimeout(() => btn.classList.add('is-ready'), 1800);
  ui();
})();
