/* Planet Creative Marketing — one site, many faces.
   Every visit picks a different theme from window.PTHEMES; the content is the
   same for all of them (window.PC) and the live parts (team, clients, studio
   works, updates) come from Planet CRM, with a baked-in snapshot as fallback. */
(() => {
  'use strict'
  const C = window.PC, THEMES = window.PTHEMES, SNAP = window.PSNAP
  const FEEDS = ['https://crm.theplanetco.com', 'https://planet-crm1.vercel.app'].map(o => o + '/api/public/site-feed')
  const VIDS = new Set(['orbit', 'neon', 'studio', 'nile', 'chrome', 'aurora', 'ocean', 'botanic', 'isocity', 'lab', 'cinema', 'waves', 'lens', 'holo', 'monolith', 'ribbon', 'portal', 'satellite', 'datagrid'])
  const qs = new URLSearchParams(location.search)
  const ls = { get: k => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch {} } }
  let L = qs.get('lang') || ls.get('pc-lang') || 'ar'
  if (L !== 'ar' && L !== 'en') L = 'ar'
  let T = null, MODE = 'dark', FEED = loadCachedFeed() || SNAP
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const small = matchMedia('(max-width: 760px)').matches
  const saveData = navigator.connection && navigator.connection.saveData

  /* ---------- helpers ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const t = o => o == null ? '' : typeof o === 'string' ? o : (o[L] ?? o.en ?? o.ar ?? '')
  const lines = o => t(o).split('\n').map(s => s.trim()).filter(Boolean)
  const $ = (s, r = document) => r.querySelector(s)
  const $$ = (s, r = document) => [...r.querySelectorAll(s)]
  const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, '')
  const safeUrl = u => /^(https:\/\/|a\/)/.test(String(u || '')) ? String(u) : ''
  const stripEmoji = s => String(s || '').replace(/^[\p{Extended_Pictographic}\uFE0F\u200d\s]+/u, '').trim()
  const tr = (ar, en) => L === 'ar' ? ar : en

  const I = {
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="flip"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    ne: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="flip"><path d="M7 17 17 7M8 7h9v9"/></svg>',
    sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 8h16M4 16h16"/></svg>',
    close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>',
    sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>',
    wa: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.1-1.8-.9-2-1-.3-.1-.5-.1-.7.1-.2.3-.8 1-.9 1.2-.2.2-.3.2-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.4-.5c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.5l-.9-2.2c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2-1.4.3-.7.3-1.3.2-1.4-.1-.1-.3-.2-.6-.3M12 21.8a9.8 9.8 0 0 1-5-1.4l-.4-.2-3.7 1 1-3.6-.2-.4A9.8 9.8 0 1 1 12 21.8m8.4-18.2A11.8 11.8 0 0 0 1.8 17.7L.1 24l6.4-1.7A11.8 11.8 0 0 0 23.8 12a11.7 11.7 0 0 0-3.4-8.4"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 22s7-6.1 7-12a7 7 0 1 0-14 0c0 5.9 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
    ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
    li: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM3 9h4v12H3zM9 9h3.8v1.7h.1c.5-1 1.8-2 3.8-2 4 0 4.8 2.6 4.8 6V21h-4v-5.6c0-1.3 0-3-1.9-3s-2.1 1.4-2.1 2.9V21H9z"/></svg>',
    fb: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M14 8V6c0-.9.6-1 1-1h3V1h-4c-4 0-5 3-5 5v2H6v4h3v11h5V12h3.6l.4-4z"/></svg>',
    yt: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8zM9.8 15V9l5.8 3z"/></svg>'
  }
  const CAPI = {
    compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5z"/>',
    sparkles: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    social: '<rect x="3" y="4" width="18" height="14" rx="3"/><path d="M8 21h8M9 9h6M9 13h4"/>',
    film: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14M17 5v14M3 9h4M3 15h4M17 9h4M17 15h4"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    phone: '<rect x="7" y="2" width="10" height="20" rx="2.5"/><path d="M11 18h2"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    rocket: '<path d="M5 15c-1.5 1.5-2 5-2 5s3.5-.5 5-2M14 4c3-1.5 6-1 6-1s.5 3-1 6l-7 7-5-5z"/><circle cx="15" cy="9" r="1.5"/>'
  }
  const CAPMAP = { 'brand-strategy': 'compass', branding: 'sparkles', 'social-media': 'social', production: 'film', performance: 'chart', websites: 'globe', 'apps-software': 'phone', 'erp-systems': 'grid', 'ai-automation': 'cpu', campaigns: 'rocket' }
  const capIcon = s => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${CAPI[CAPMAP[s.slug] || s.icon] || CAPI.sparkles}</svg>`
  const logo = (cls = '') => `<span class="lg ${cls}" aria-hidden="true"><i class="p"></i><i class="dt"></i></span>`
  const img = (src, alt = '', eager = false, cls = '') => src ? `<img src="${esc(src)}" alt="${esc(alt)}" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async"${cls ? ` class="${cls}"` : ''}>` : ''
  const rv = (i = 0) => `rv" style="--i:${i}`

  const UI = {
    nav: [['services', 'الخدمات', 'Services'], ['work', 'أعمالنا', 'Work'], ['systems', 'الأنظمة', 'Systems'], ['team', 'الفريق', 'Team'], ['contact', 'تواصل', 'Contact']],
    cta: ['اطلب عرض سعر', 'Get a proposal'],
    see: ['شوف أعمالنا', 'See our work']
  }
  const GROUPS = { leadership: ['القيادة', 'Leadership'], production: ['الإنتاج والفيديو', 'Production'], creative: ['التصميم', 'Design'], growth: ['المحتوى والنمو', 'Content & growth'], operations: ['العمليات والمالية', 'Operations'], team: ['الفريق', 'Team'] }
  const DISC = { social: ['سوشيال', 'Social'], film: ['فيديو', 'Film'], web: ['ويب', 'Web'], systems: ['أنظمة', 'Systems'], branding: ['هوية', 'Branding'], ads: ['إعلانات', 'Ads'], photo: ['تصوير', 'Photo'], apps: ['تطبيقات', 'Apps'], strategy: ['استراتيجية', 'Strategy'], ai: ['ذكاء اصطناعي', 'AI'] }
  const disc = d => DISC[d] ? tr(DISC[d][0], DISC[d][1]) : d

  /* ---------- live data from Planet CRM ---------- */
  function loadCachedFeed() {
    try {
      const raw = JSON.parse(ls.get('pc-feed') || 'null')
      if (raw && raw.feed && Array.isArray(raw.feed.team) && raw.feed.team.length && Date.now() - raw.at < 864e5) return raw.feed
    } catch {}
    return null
  }
  async function refreshFeed() {
    for (const url of FEEDS) {
      try {
        const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 9000)
        const r = await fetch(url, { signal: ctl.signal, mode: 'cors' }); clearTimeout(tm)
        if (!r.ok) continue
        const f = await r.json()
        if (!f || f.ok === false || !Array.isArray(f.team) || !f.team.length) continue
        ls.set('pc-feed', JSON.stringify({ at: Date.now(), feed: f }))
        const before = JSON.stringify([FEED.team, FEED.clients, FEED.works, FEED.updates])
        FEED = f
        if (before !== JSON.stringify([f.team, f.clients, f.works, f.updates])) rerenderLive()
        return
      } catch {}
    }
  }

  /* people = who is in the CRM roster right now, enriched with the bilingual
     role and photo from the site content. Nobody who left is shown. */
  function people() {
    const meta = C.teamMeta || []
    const byEn = new Map(meta.map(m => [norm(m.name.en), m])), byAr = new Map(meta.map(m => [norm(m.name.ar), m]))
    const order = ['leadership', 'production', 'creative', 'growth', 'operations', 'team']
    const out = (FEED.team || []).map((p, i) => {
      const m = byEn.get(norm(p.nameEn)) || byAr.get(norm(p.name)) || null
      const live = p.photo && /^https:\/\//.test(String(p.photoUrl || '')) ? p.photoUrl : (typeof p.photo === 'string' && /^https:\/\//.test(p.photo) ? p.photo : '')
      return {
        key: p.id, i,
        name: L === 'ar' ? (p.name || (m && m.name.ar) || p.nameEn) : (p.nameEn || (m && m.name.en) || p.name),
        role: m ? t(m.role) : (p.title || ''),
        group: m ? m.group : 'team', lead: !!(m && m.lead),
        photo: live || (m && m.photo) || '', fb: (m && m.photo) || ''
      }
    })
    return out.sort((a, b) => (order.indexOf(a.group) - order.indexOf(b.group)) || (b.lead - a.lead) || a.i - b.i)
  }
  const initials = n => String(n || '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('')

  function currentClients() {
    const logos = C.logos || []
    return (FEED.clients || []).filter(c => c.current).map(c => {
      const n = norm(c.name)
      const lg = c.logo && /^https:\/\//.test(String(c.logoUrl || '')) ? c.logoUrl : typeof c.logo === 'string' && /^https:\/\//.test(c.logo) ? c.logo
        : (logos.find(l => norm(l.name) === n || (n.length > 3 && (norm(l.name).includes(n) || n.includes(norm(l.name))))) || {}).logo || ''
      return { name: c.name, industry: c.industry, logo: lg }
    })
  }
  function studioWorks() {
    const w = (FEED.works || []).filter(x => safeUrl(x.cover))
    if (w.length >= 6) return w.slice(0, 24).map(x => ({ cover: x.cover, video: safeUrl(x.video), client: x.client, award: !!x.award, date: x.date }))
    const out = []
    ;(C.projects || []).forEach(p => (p.gallery || []).slice(1, 4).forEach(g => out.push({ cover: g, client: p.client, award: false })))
    for (let i = out.length - 1; i > 0; i--) { const j = (i * 7919 + 13) % (i + 1); [out[i], out[j]] = [out[j], out[i]] }
    return w.map(x => ({ cover: x.cover, video: safeUrl(x.video), client: x.client, award: !!x.award })).concat(out).slice(0, 24)
  }

  /* ---------- theme selection ---------- */
  function pickTheme(exclude) {
    const forced = qs.get('t')
    if (forced && !exclude) { const f = THEMES.find(x => x.id === forced); if (f) return f }
    let recent = []; try { recent = JSON.parse(ls.get('pc-recent') || '[]') } catch {}
    if (exclude) recent.push(exclude)
    let pool = THEMES.filter(x => !recent.includes(x.id))
    if (!pool.length) pool = THEMES.filter(x => x.id !== exclude)
    const th = pool[Math.floor(Math.random() * pool.length)]
    recent = [...recent.filter(x => x !== th.id), th.id].slice(-Math.min(12, THEMES.length - 1))
    ls.set('pc-recent', JSON.stringify(recent))
    return th
  }

  const FONTW = {
    'IBM Plex Sans Arabic': 'wght@300;400;500;600;700', 'Tajawal': 'wght@300;400;500;700;800', 'Almarai': 'wght@300;400;700;800', 'Zain': 'wght@300;400;700;800',
    'IBM Plex Mono': 'wght@400;500;600', 'Space Mono': 'wght@400;700', 'Readex Pro': 'wght@200..700', 'Cairo': 'wght@200..900', 'Space Grotesk': 'wght@300..700', 'Syne': 'wght@400..800',
    'Bricolage Grotesque': 'wght@200..800', 'Manrope': 'wght@200..800', 'Plus Jakarta Sans': 'wght@200..800', 'Sora': 'wght@100..800', 'Changa': 'wght@200..800', 'JetBrains Mono': 'wght@100..800', 'Figtree': 'wght@300..900', 'Red Hat Display': 'wght@300..900', 'Rubik': 'wght@300..900'
  }
  function loadFonts(th) {
    const fams = [...new Set([th.fl, th.fa, th.fd, th.fm].filter(f => f && f !== 'Armstrong'))]
    const href = 'https://fonts.googleapis.com/css2?' + fams.map(f => 'family=' + f.replace(/ /g, '+') + ':' + (FONTW[f] || 'wght@100..900')).join('&') + '&display=swap'
    let el = $('#gf'); if (!el) { el = document.createElement('link'); el.id = 'gf'; el.rel = 'stylesheet'; document.head.appendChild(el) }
    el.href = href
  }
  const lum = hex => { const h = hex.replace('#', ''); const [r, g, b] = [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16) / 255).map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b }

  function applyTokens() {
    const th = T, pal = MODE === 'dark' ? th.d : th.l
    const [bg, bg2, fg, mut, ac, ac2] = pal
    const r = document.documentElement
    const q = (f, fb) => `"${f}", ${fb}`
    const ar = q(th.fa, 'system-ui, sans-serif'), lat = q(th.fl, 'system-ui, sans-serif')
    const disp = th.fd ? q(th.fd, 'system-ui') : lat
    const vars = {
      '--bg': bg, '--bg2': bg2, '--card': bg2, '--fg': fg, '--mut': mut, '--ac': ac, '--ac2': ac2,
      '--ln': `color-mix(in srgb, ${fg} ${MODE === 'dark' ? 14 : 13}%, transparent)`,
      '--onac': lum(ac) > .36 ? '#0b1626' : '#ffffff',
      '--fb': L === 'ar' ? `${ar}, ${lat}` : `${lat}, ${ar}`,
      '--fd': L === 'ar' ? `${ar}, ${disp}` : `${disp}, ${ar}`,
      '--fm': th.fm ? `"${th.fm}", ui-monospace, monospace` : 'ui-monospace, SFMono-Regular, Menlo, monospace',
      '--r': (th.r ?? 18) + 'px', '--dw': th.dw || 700, '--ls': th.ls || '-.02em', '--tt': th.tt || 'none',
      '--scheme': MODE, '--logof': MODE === 'dark' ? 'grayscale(1) brightness(0) invert(1)' : 'grayscale(1) brightness(.2)',
      '--fxo': th.fxo || .7, '--dir': L === 'ar' ? -1 : 1
    }
    for (const k in vars) r.style.setProperty(k, vars[k])
    r.lang = L; r.dir = L === 'ar' ? 'rtl' : 'ltr'
    r.dataset.mode = MODE; r.dataset.theme = th.id
    const meta = $('meta[name=theme-color]'); if (meta) meta.content = bg
    let st = $('#tcss'); if (!st) { st = document.createElement('style'); st.id = 'tcss'; document.head.appendChild(st) }
    st.textContent = (th.css || '') + (MODE === 'dark' ? (th.cssd || '') : (th.cssl || ''))
  }

  /* ---------- sections ---------- */
  const S = C.settings
  const heroImg = (m = false) => `a/hero/${T.id}${m ? '-m' : ''}.webp`
  function heroMedia(eager = true) {
    const poster = small ? heroImg(true) : heroImg()
    if (VIDS.has(T.id) && !saveData && !reduce && T.vid !== false)
      return `<video autoplay muted loop playsinline preload="auto" poster="${poster}" aria-hidden="true"><source src="a/vid/${T.id}.mp4" type="video/mp4"></video>`
    return `<img src="${poster}" alt="" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">`
  }
  const sh = (eyb, title, lead = '', c = '') => `<div class="sh ${c}"><span class="eyb ${rv(0)}">${esc(eyb)}</span><h2 class="d h2 ${rv(1)}">${title}</h2>${lead ? `<p class="lead ${rv(2)}">${esc(lead)}</p>` : ''}</div>`
  const ctas = () => `<div class="hcta"><a class="btn" href="#contact">${tr(...UI.cta)} ${I.arrow}</a><a class="btn gh" href="#work">${tr(...UI.see)}</a></div>`
  const hmeta = () => { const st = lines(S.stats).slice(0, 3).map(x => x.split('|')); return `<div class="hmeta">${st.map(([n, l]) => `<span><b>${esc(n)}</b> ${esc(l)}</span>`).join('')}</div>` }
  const words = () => `<span class="words">${lines(S.heroWords).map((w, i) => `<span class="${i ? '' : 'on'}">${esc(w)}</span>`).join('')}</span>`
  const h1 = () => `<h1 class="d h1" data-tfx="${T.tf || ''}">${esc(t(S.heroTitle))}</h1>`

  function hero() {
    const eyb = `<span class="eyb">${esc(t(S.heroEyebrow))}</span>`, lead = `<p class="lead">${esc(t(S.heroLead))}</p>`
    const v = T.h, cue = `<div class="scroll-cue"><i></i>${tr('انزل', 'Scroll')}</div>`
    let inner = ''
    switch (v) {
      case 'split': inner = `<div class="w"><div>${eyb}${h1()}${lead}${ctas()}${hmeta()}</div><div class="frame">${heroMedia()}<div class="tag">${logo()}<span>${esc(t(S.address))}</span></div></div></div>`; break
      case 'center': inner = `<div class="w">${eyb}${h1()}${lead}${ctas()}<div class="panel">${heroMedia()}</div></div>`; break
      case 'stack': { const ws = lines(S.heroWords).slice(0, 3); inner = `<div class="w"><div class="d big" aria-hidden="true">${ws.map(w => `<span>${esc(w)}</span>`).join('')}</div><div class="row"><div>${eyb}${h1().replace('d h1', 'd h1 sm')}${lead}${ctas()}</div><div class="mini">${heroMedia()}</div></div></div>`; break }
      case 'circle': inner = `<div class="media">${heroMedia()}</div><div class="w">${eyb}${h1()}${lead}${ctas()}</div>${cue}`; break
      case 'marquee': { const ws = lines(S.heroWords); const seq = ws.concat(ws).map(w => `<span>${esc(w)}</span>`).join(''); inner = `<div class="media">${heroMedia()}</div><div class="mq mqw" aria-hidden="true"><div class="mqt d t" style="--mqd:30s">${seq}${seq}</div></div><div class="w">${eyb}${h1()}${lead}${ctas()}</div>`; break }
      case 'editorial': inner = `<div class="w"><div class="top"><span>Planet Creative Marketing</span><span>${tr('العدد', 'Issue')} ${new Date().getFullYear()}</span><span>${esc(t(S.address))}</span></div>${h1()}<div class="side"><figure class="fig" style="margin:0">${heroMedia()}</figure><figcaption>${esc(t(S.heroEyebrow))}</figcaption></div><div class="bot">${lead}${ctas()}</div></div>`; break
      case 'terminal': inner = `<div class="w"><div>${eyb}${h1()}${lead}${ctas()}</div><div><div class="term"><div class="bar"><i></i><i></i><i></i></div><pre id="tty"></pre></div><div class="frame">${heroMedia()}</div></div></div>`; break
      case 'mask': inner = `<div class="w">${eyb}<p class="d clip" style="--himg:url(${heroImg(small)})" aria-hidden="true">Planet</p><div class="row"><div>${h1()}${lead}${ctas()}</div><div class="mini">${heroMedia()}</div></div></div>`; break
      case 'diag': inner = `<div class="media">${heroMedia()}</div><div class="w"><div class="copy">${eyb}${h1()}${lead}${ctas()}${hmeta()}</div></div>`; break
      case 'cards': { const g = (C.projects || []).filter(p => p.cover).slice(0, 3); inner = `<div class="w"><div>${eyb}${h1()}${lead}${ctas()}</div><div class="fan">${g.map((p, i) => `<figure>${i === 1 ? heroMedia() : img(p.cover, p.client, true)}</figure>`).join('')}</div></div>`; break }
      case 'minimal': inner = `<div class="w">${eyb}${h1()}${lead}${ctas()}<div class="line"></div></div>`; break
      case 'bento': { const st = lines(S.stats).slice(0, 2).map(x => x.split('|')); inner = `<div class="w"><div class="hb"><div class="t">${eyb}${h1()}${lead}</div><div class="m">${heroMedia()}</div>${st.map(([n, l]) => `<div class="s"><b>${esc(n)}</b><span>${esc(l)}</span></div>`).join('')}<div class="k"><span>${esc(t(S.ctaTitle))}</span><a class="btn" href="#contact">${tr(...UI.cta)} ${I.arrow}</a></div><div class="s">${logo()}<span style="display:block;margin-top:10px">${esc(t(S.address))}</span></div></div></div>`; break }
      default: inner = `<div class="media">${heroMedia()}</div><div class="w">${eyb}${h1()}${lead}${ctas()}${hmeta()}</div>${cue}`
    }
    const after = v === 'minimal' ? `<div class="w hwide"><div class="ph">${heroMedia(false)}</div></div>` : ''
    return `<section class="hero ${MODE === 'light' ? 'lt' : ''}" data-h="${v}" id="top">${inner}</section>${after}`
  }

  function ticker() {
    const caps = (C.capabilities || []).map(c => `<span>${esc(t(c.title))}</span>`).join('')
    return `<div class="tick" aria-hidden="true"><div class="mqw"><div class="mqt d" style="--mqd:${T.mqd || 55}s">${caps}${caps}</div></div></div>`
  }
  function stats() {
    const st = lines(S.stats).map(x => x.split('|'))
    return `<section class="sec tight" data-st="${T.st || 'big'}"><div class="w"><div class="stats">${st.map(([n, l], i) => `<div class="st ${rv(i)}"><b data-count="${esc(n)}">${esc(n)}</b><span>${esc(l)}</span></div>`).join('')}</div></div></section>`
  }
  function manifesto() {
    const wds = t(S.manifesto).split(/\s+/).map(w => `<span class="wd">${esc(w)}</span>`).join(' ')
    const m = T.man || 'quote'
    return `<section class="sec" data-man="${m}"><div class="w mwrap">${m === 'split' ? `<div><span class="eyb">${tr('ليش بلانيت', 'Why Planet')}</span></div>` : `<span class="eyb" style="margin-bottom:22px">${tr('ليش بلانيت', 'Why Planet')}</span>`}<p class="mani">${wds}</p></div></section>`
  }

  function services() {
    const caps = C.capabilities || [], v = T.sv || 'grid'
    const head = sh(tr('الخدمات', 'Capabilities'), tr('كل اللي يحتاجه نموّك، تحت سقف واحد.', 'Everything growth needs, under one roof.'), tr('عشر خدمات يقدّمها فريق واحد، من أول القرار لحد النظام اللي بيشغّل البزنس.', 'Ten capabilities from one senior team, from the first decision to the system that runs the business.'))
    let body = ''
    if (v === 'list') body = `<div class="svc-list">${caps.map((c, i) => `<div class="it ${rv(i % 4)}"><span class="n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(t(c.title))}</h3><p>${esc(t(c.summary))}</p><span class="ar">${I.ne}</span></div>`).join('')}</div>`
    else if (v === 'tabs') body = `<div class="svc-tabs"><div class="tl" role="tablist">${caps.map((c, i) => `<button role="tab" class="${i ? '' : 'on'}" data-tab="${i}">${esc(t(c.title))}</button>`).join('')}</div><div>${caps.map((c, i) => `<div class="tp ${i ? '' : 'on'}" data-tp="${i}"><div class="ph">${img(c.image, t(c.title))}</div><span class="eyb">${esc(t(c.kicker))}</span><h3>${esc(t(c.title))}</h3><p class="mut" style="margin:0">${esc(t(c.body))}</p><ul class="dl">${lines(c.deliverables).map(d => `<li>${esc(d)}</li>`).join('')}</ul></div>`).join('')}</div></div>`
    else if (v === 'accordion') body = `<div class="acc">${caps.map((c, i) => `<div class="it ${i ? '' : 'on'} ${rv(i % 3)}"><button aria-expanded="${!i}"><span>${esc(t(c.title))}</span><i></i></button><div class="bd"><div><div class="in"><p style="margin:0">${esc(t(c.body))}</p><ul class="dl">${lines(c.deliverables).map(d => `<li>${esc(d)}</li>`).join('')}</ul></div></div></div></div>`).join('')}</div>`
    else if (v === 'rail') body = `<div class="rail svc-rail">${caps.map((c, i) => `<article class="card hv"><div class="ph">${img(c.image, t(c.title))}</div><div class="bx"><span class="ico">${capIcon(c)}</span><h3>${esc(t(c.title))}</h3><p>${esc(t(c.summary))}</p></div></article>`).join('')}</div>`
    else if (v === 'bento') body = `<div class="svc-bento">${caps.map((c, i) => `<article class="card ${rv(i % 3)}"><div class="tx" style="display:grid;gap:12px"><span class="ico">${capIcon(c)}</span><h3>${esc(t(c.title))}</h3><p>${esc(t(c.summary))}</p></div><div class="ph">${img(c.image, '')}</div></article>`).join('')}</div>`
    else body = `<div class="svc-grid">${caps.map((c, i) => `<article class="card ${rv(i % 3)}"><span class="ico">${capIcon(c)}</span><span class="k">${esc(t(c.kicker))}</span><h3>${esc(t(c.title))}</h3><p>${esc(t(c.summary))}</p></article>`).join('')}</div>`
    return `<section class="sec ${T.svAlt ? 'alt' : ''}" id="services"><div class="w">${head}${body}</div></section>`
  }

  function workCard(p, i, v) {
    const meta = `<div class="wk-meta">${(p.disciplines || []).map(d => `<span>${esc(disc(d))}</span>`).join('')}</div>`
    const name = L === 'ar' ? (p.clientAr || p.client) : p.client
    const ph = `<div class="ph">${img(p.cover, name)}${p.logo && v !== 'list' ? `<span class="lgo">${img(p.logo, '')}</span>` : ''}</div>`
    if (v === 'stack') return `<a class="wk hv" href="#p/${esc(p.slug)}" style="--i:${i}">${ph}<div><span class="n">${String(i + 1).padStart(2, '0')} / ${esc(t(p.industry))}</span><h3 class="d">${esc(name)}</h3><p>${esc(t(p.summary))}</p>${meta}<span class="btn gh" style="margin-top:22px">${tr('شوف المشروع', 'View project')} ${I.arrow}</span></div></a>`
    if (v === 'list') return `<a class="wk hv" href="#p/${esc(p.slug)}" data-peek="${esc(p.cover)}">${ph}<h3 class="d">${esc(name)}</h3><p>${esc(t(p.industry))} · ${esc(t(p.location))}</p>${meta}</a>`
    return `<a class="wk hv ${rv(i % 3)}" href="#p/${esc(p.slug)}">${ph}<h3>${esc(name)}</h3><p>${esc(t(p.industry))} · ${esc(t(p.location))}</p>${meta}</a>`
  }
  function work() {
    const ps = (C.projects || []).filter(p => p.cover), v = T.wk || 'grid'
    const head = sh(tr('أعمال مختارة', 'Selected work'), tr('شغل بيتقاس بالنتيجة، مش باللايكات.', 'Work measured in outcomes, not likes.'), tr('علامات من مصر والخليج وأوروبا اشتغلنا معاها على الهوية والمحتوى والمواقع والأنظمة.', 'Brands across Egypt, the Gulf and Europe we partner with on identity, content, websites and systems.'))
    let body
    if (v === 'stack') body = `<div class="wk-stack">${ps.slice(0, 8).map((p, i) => workCard(p, i, v)).join('')}</div>`
    else if (v === 'rail') body = `<div class="rail wk-rail">${ps.map((p, i) => workCard(p, i, v)).join('')}</div>`
    else if (v === 'masonry') body = `<div class="wk-mas">${ps.map((p, i) => workCard(p, i, v)).join('')}</div>`
    else if (v === 'list') body = `<div class="wk-list">${ps.map((p, i) => workCard(p, i, v)).join('')}<div class="peek"><img alt=""></div></div>`
    else if (v === 'spot') body = `<div class="wk-spot"><div class="main">${workCard(ps[0], 0, v)}</div><div class="side">${ps.slice(1, 9).map((p, i) => workCard(p, i + 1, v)).join('')}</div></div><div class="wk-grid" style="margin-top:28px">${ps.slice(9).map((p, i) => workCard(p, i, v)).join('')}</div>`
    else body = `<div class="wk-grid">${ps.map((p, i) => workCard(p, i, v)).join('')}</div>`
    return `<section class="sec" id="work"><div class="w">${head}${body}</div></section>`
  }

  function fresh() {
    const ws = studioWorks(); if (!ws.length) return ''
    const live = (FEED.works || []).length >= 6
    const head = sh(tr('طازة من الاستوديو', 'Fresh from the studio'), tr('آخر الشغل اللي اعتمده عملاؤنا.', 'The latest work our clients approved.'), live ? tr('بتتحدّث تلقائياً من زُحل، مساحة الإبداع جوّا Planet CRM.', 'Updates on its own from Zuhal, the creative hub inside Planet CRM.') : '')
    const tile = (w, i) => `<figure class="f" style="margin:0">${img(w.cover, w.client)}${w.award ? `<span class="aw">${tr('أفضل عمل', 'Best work')}</span>` : ''}<figcaption class="cap">${esc(w.client || '')}</figcaption></figure>`
    if (T.fr === 'mq') {
      const a = ws.filter((_, i) => i % 2 === 0), b = ws.filter((_, i) => i % 2 === 1)
      const row = (arr, rev) => `<div class="mqw"><div class="mqt ${rev ? 'rev' : ''}" style="--mqd:${arr.length * 5}s">${arr.map(tile).join('')}${arr.map(tile).join('')}</div></div>`
      return `<section class="sec" id="studio"><div class="w">${head}</div><div class="fresh-mq">${row(a)}${row(b, 1)}</div></section>`
    }
    return `<section class="sec" id="studio"><div class="w">${head}<div class="fresh">${ws.slice(0, T.frn || 12).map(tile).join('')}</div></div></section>`
  }

  function systems() {
    const ss = C.systems || [], v = T.sy || 'cards'
    const head = sh(tr('الأنظمة', 'Systems'), tr('بنبني الأنظمة اللي البزنس بيشتغل عليها.', 'We build the systems businesses run on.'), tr('أنظمة ERP كاملة مبنية من الصفر، شغالة كل يوم عند شركات حقيقية، ومنها النظام اللي بلانيت نفسها شغالة عليه.', 'Full ERP platforms built from scratch and used every day by real companies, including the one Planet itself runs on.'))
    const card = (s, i) => {
      const fx = lines(s.facts).slice(0, 4).map(x => x.split('|'))
      return `<article class="card ${rv(i)}" style="--sa:${esc(s.accent || '')}"><div style="display:grid;gap:10px"><span class="tg">${esc(t(s.tagline))}</span><h3>${esc(s.name)}</h3><p>${esc(t(s.description))}</p><div class="mods">${lines(s.modules).slice(0, 9).map(m => `<span>${esc(m)}</span>`).join('')}</div></div><div style="display:grid;gap:14px"><div class="fx2">${fx.map(([n, l]) => `<div><b>${esc(n)}</b><span>${esc(l)}</span></div>`).join('')}</div>${safeUrl(s.url) ? `<a class="btn gh" href="${esc(s.url)}" target="_blank" rel="noopener">${tr('افتح النظام', 'Open the platform')} ${I.ne}</a>` : ''}</div></article>`
    }
    return `<section class="sec ${T.syAlt === false ? '' : 'alt'}" id="systems"><div class="w">${head}<div class="sys ${v === 'rows' ? 'sys-rows' : ''}" ${v === 'rows' ? 'style="display:block"' : ''}>${ss.map(card).join('')}</div></div></section>`
  }

  function sites() {
    const ws = C.websites || [], v = T.si || 'grid'
    const head = sh(tr('مواقع أطلقناها', 'Websites we launched'), tr('مواقع حيّة، بلغتين، وبتبيع.', 'Live, bilingual, and built to sell.'))
    const card = (w, i) => `<a class="brw ${v === 'rail' ? '' : rv(i % 3)}" href="${esc(safeUrl(w.url) || '#')}" target="_blank" rel="noopener"><div class="bar"><i></i><i></i><i></i><span>${esc(String(w.url || '').replace(/^https:\/\//, ''))}</span></div><div class="scr">${img(w.long || w.shot, w.name, false, w.long ? 'long' : '')}</div><div class="cap"><b>${esc(w.name)}</b><span>${esc(t(w.sector))}</span></div></a>`
    const list = v === 'rail' ? `<div class="rail" style="--cw:420px">${ws.map(card).join('')}</div>` : `<div class="sites-grid">${ws.slice(0, T.sin || 9).map(card).join('')}</div>`
    return `<section class="sec" id="sites"><div class="w">${head}${list}</div></section>`
  }

  function reels() {
    const cl = C.clips || [], v = T.rl || 'grid'
    const head = sh(tr('فيديو وإنتاج', 'Film & production'), tr('قصص بتتحكي في ثواني.', 'Stories told in seconds.'))
    const sr = S.showreel ? `<div class="showreel ${rv(0)}"><video muted loop playsinline preload="none" data-auto poster="${esc(String(S.showreelPoster || '').replace('/media/reel/', 'a/reel/'))}"><source src="${esc(String(S.showreel).replace('/media/reel/', 'a/reel/'))}" type="video/mp4"></video><button class="ib snd" data-snd aria-label="${tr('الصوت', 'Sound')}" style="background:rgba(0,0,0,.4);color:#fff">${I.sound}</button></div>` : ''
    const card = c => `<div class="reel" data-reel><video preload="none" playsinline poster="${esc(c.poster)}"><source src="${esc(c.video)}" type="video/mp4"></video><span class="pl">${I.play}</span><div class="cap"><b>${esc(t(c.title))}</b>${esc(c.client || '')}</div></div>`
    const body = v === 'phones' ? `<div class="phones">${cl.slice(0, 5).map(card).join('')}</div>` : v === 'rail' ? `<div class="rail reels-rail">${cl.map(card).join('')}</div>` : `<div class="reels">${cl.slice(0, 8).map(card).join('')}</div>`
    return `<section class="sec ${T.rlAlt ? 'alt' : ''}" id="film"><div class="w">${head}${T.sr === false ? '' : sr}${body}</div></section>`
  }

  function team() {
    const ps = people(), v = T.tm || 'cards'
    const gs = [...new Set(ps.map(p => p.group))]
    const lead = tr(`${ps.length} شخص في الفريق اليوم. القائمة بتتحدّث تلقائياً من نظامنا الداخلي.`, `${ps.length} people on the team today. This list updates itself from our internal system.`)
    const head = sh(tr('الفريق', 'The team'), tr('الناس اللي بتعمل الشغل.', 'The people who do the work.'), lead)
    const ph = p => p.photo ? img(p.photo, p.name).replace('<img ', `<img data-fb="${esc(p.fb)}" `) : `<div class="ini" aria-hidden="true">${esc(initials(p.name))}${logo()}</div>`
    const card = (p, i) => `<article class="pp ${v === 'rail' ? '' : rv(i % 4)}" data-g="${esc(p.group)}" style="--i:${i % 5}">${p.lead && v !== 'list' ? `<span class="ld2">${tr('قيادة', 'Lead')}</span>` : ''}<div class="ph">${ph(p)}</div><div><h3>${esc(p.name)}${p.lead && v === 'list' ? `<span class="ld2">${tr('قيادة', 'Lead')}</span>` : ''}</h3><p>${esc(p.role)}</p></div></article>`
    const tabs = T.tmTabs && gs.length > 2 ? `<div class="grp" role="tablist"><button class="on" data-grp="*">${tr('الكل', 'All')}</button>${gs.map(g => `<button data-grp="${g}">${esc(tr(...(GROUPS[g] || GROUPS.team)))}</button>`).join('')}</div>` : ''
    return `<section class="sec ${T.tmAlt ? 'alt' : ''}" id="team" data-tm="${v}"><div class="w">${head}<div style="margin:-30px 0 30px"><span class="live"><i></i>${tr('مباشر من Planet CRM', 'Live from Planet CRM')}</span></div>${tabs}<div class="team">${ps.map(card).join('')}</div></div></section>`
  }

  function clients() {
    const lg = C.logos || [], v = T.cl || 'wall', cur = currentClients()
    const head = sh(tr('العملاء', 'Clients'), tr('علامات وثقت فينا.', 'Brands that trust us.'), tr('من مطاعم وعيادات لشركات عقارات وأمن معلومات، في مصر والخليج وأوروبا.', 'From restaurants and clinics to real-estate and security firms, across Egypt, the Gulf and Europe.'))
    const tile = l => `<div class="c" title="${esc(l.name)}">${img(l.logo, l.name)}${v === 'wall' ? `<span class="nm">${esc(l.name)}</span>` : ''}</div>`
    let body
    if (v === 'marquee') { const a = lg.filter((_, i) => i % 2 === 0), b = lg.filter((_, i) => i % 2); const row = (arr, rev) => `<div class="mqw"><div class="mqt ${rev ? 'rev' : ''}" style="--mqd:${arr.length * 3}s">${arr.map(tile).join('')}${arr.map(tile).join('')}</div></div>`; body = `<div class="lgo-mq">${row(a)}${row(b, 1)}</div>` }
    else if (v === 'cloud') body = `<div class="lgo-cloud">${lg.map(tile).join('')}</div>`
    else body = `<div class="lgo-wall">${lg.map(tile).join('')}</div>`
    const now = cur.length ? `<div class="now"><span class="live"><i></i>${tr(`شغّالين معهم الآن (${cur.length})، مباشر من Planet CRM`, `Working with right now (${cur.length}), live from Planet CRM`)}</span><div class="chips">${cur.map(c => `<span class="chip">${c.logo ? img(c.logo, '') : '<i></i>'}<b>${esc(c.name)}</b>${c.industry ? ` · ${esc(c.industry)}` : ''}</span>`).join('')}</div></div>` : ''
    return `<section class="sec ${T.clAlt ? 'alt' : ''}" id="clients">${v === 'marquee' ? `<div class="w">${head}</div>${body}<div class="w">${now}</div>` : `<div class="w">${head}${body}${now}</div>`}</section>`
  }

  function process() {
    const st = C.steps || [], v = T.pr || 'timeline'
    const head = sh(tr('طريقة الشغل', 'How we work'), tr('خطة واضحة من أول أسبوع.', 'A clear plan from week one.'))
    let body
    if (v === 'cards') body = `<div class="proc-cards">${st.map((s, i) => `<article class="card ${rv(i)}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span class="du">${esc(t(s.duration))}</span><h3>${esc(t(s.title))}</h3><p>${esc(t(s.body))}</p></article>`).join('')}</div>`
    else if (v === 'numbers') body = `<div class="proc-num">${st.map((s, i) => `<div class="it ${rv(0)}"><span class="n">${String(i + 1).padStart(2, '0')}</span><div><h3>${esc(t(s.title))}</h3><span class="ac" style="font-size:13px">${esc(t(s.duration))}</span></div><p>${esc(t(s.body))}</p></div>`).join('')}</div>`
    else body = `<div class="proc-tl"><span class="fill"></span>${st.map((s, i) => `<div class="it ${rv(0)}"><span class="n">${String(i + 1).padStart(2, '0')}</span><div><span class="du">${esc(t(s.duration))}</span><h3>${esc(t(s.title))}</h3><p>${esc(t(s.body))}</p></div></div>`).join('')}</div>`
    return `<section class="sec ${T.prAlt ? 'alt' : ''}" id="process"><div class="w">${head}${body}</div></section>`
  }

  function pillars() {
    const ps = C.pillars || []
    return `<section class="sec" id="why"><div class="w">${sh(tr('ليش نحن', 'Why us'), tr('شريك واحد بدل خمس وكالات.', 'One partner instead of five agencies.'))}<div class="pil">${ps.map((p, i) => `<div class="it ${rv(i % 3)}"><span class="n">${String(i + 1).padStart(2, '0')}</span><h3>${esc(t(p.title))}</h3><p>${esc(t(p.body))}</p></div>`).join('')}</div></div></section>`
  }

  function updates() {
    const us = (FEED.updates || []).filter(u => u.title).slice(0, T.upn || 9); if (!us.length) return ''
    const v = T.up || 'cards'
    const fmt = d => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString(L === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) }
    const it = u => ({ title: stripEmoji(L === 'en' && u.titleEn ? u.titleEn : u.title), line: stripEmoji(L === 'en' && u.lineEn ? u.lineEn : u.line), at: fmt(u.at) })
    const head = sh(tr('جديدنا', "What's new"), tr('بنطوّر أدواتنا كل يوم.', 'We ship improvements every day.'), tr('آخر التحديثات على Planet CRM، النظام اللي بنشتغل عليه ونبني زيّه لعملائنا. القائمة بتتحدّث تلقائياً.', 'The latest improvements to Planet CRM, the platform we run on and build for our clients. This list updates itself.'))
    let body
    if (v === 'feed') body = `<div class="upd-split"><div>${head}</div><div class="upd-feed">${us.map(it).map((u, i) => `<div class="it ${rv(0)}"><time>${esc(u.at)}</time><h3>${esc(u.title)}</h3><p>${esc(u.line)}</p></div>`).join('')}</div></div>`
    else if (v === 'tick') { const cs = us.map(it).map(u => `<article class="card"><time>${esc(u.at)}</time><h3>${esc(u.title)}</h3><p>${esc(u.line)}</p></article>`).join(''); return `<section class="sec" id="updates"><div class="w">${head}</div><div class="upd-tick"><div class="mqw"><div class="mqt" style="--mqd:${us.length * 7}s">${cs}${cs}</div></div></div></section>` }
    else body = `${head}<div class="upd">${us.map(it).map((u, i) => `<article class="card ${rv(i % 3)}"><time>${esc(u.at)}</time><h3>${esc(u.title)}</h3><p>${esc(u.line)}</p></article>`).join('')}</div>`
    return `<section class="sec ${T.upAlt ? 'alt' : ''}" id="updates"><div class="w">${body}</div></section>`
  }

  function faq() {
    const fs = C.faqs || [], v = T.fq || 'two'
    const acc = `<div class="acc">${fs.map((f, i) => `<div class="it"><button aria-expanded="false"><span>${esc(t(f.q))}</span><i></i></button><div class="bd"><div><div class="in"><p style="margin:0">${esc(t(f.a))}</p></div></div></div></div>`).join('')}</div>`
    const head = sh(tr('أسئلة شائعة', 'FAQ'), tr('قبل ما تسأل.', 'Before you ask.'))
    return `<section class="sec faq" id="faq"><div class="w">${v === 'two' ? `<div class="faq-two">${head}${acc}</div>` : head + acc}</div></section>`
  }

  function contact() {
    const v = T.ct || 'split', caps = C.capabilities || []
    const info = `<div class="cinfo"><a href="https://wa.me/${esc(S.whatsapp)}" target="_blank" rel="noopener">${I.wa}<span class="ltr">${esc(S.phone)}</span></a><a href="mailto:${esc(S.email)}">${I.mail}<span class="ltr">${esc(S.email)}</span></a><div>${I.pin}<span>${esc(t(S.address))}</span></div><div>${I.clock}<span>${esc(t(S.hours))}</span></div></div>`
    const form = `<form class="form" id="lead" novalidate><div class="r2"><label>${tr('الاسم', 'Name')}<input name="n" required dir="auto" autocomplete="name"></label><label>${tr('الشركة', 'Company')}<input name="c" dir="auto" autocomplete="organization"></label></div><div class="r2"><label>${tr('واتساب أو موبايل', 'WhatsApp or phone')}<input name="p" required dir="ltr" inputmode="tel" autocomplete="tel"></label><label>${tr('الإيميل', 'Email')}<input name="e" type="email" dir="ltr" autocomplete="email"></label></div><div><span class="mut" style="font-size:13px;display:block;margin-bottom:8px">${tr('محتاج إيه؟', 'What do you need?')}</span><div class="svcs">${caps.map(c => `<label><input type="checkbox" name="s" value="${esc(t(c.title))}"><span>${esc(t(c.title))}</span></label>`).join('')}</div></div><label>${tr('احكيلنا عن البزنس', 'Tell us about the business')}<textarea name="m" dir="auto"></textarea></label><button class="btn" type="submit" style="justify-self:start">${tr('ابعت على واتساب', 'Send on WhatsApp')} ${I.wa}</button></form>`
    const title = esc(t(S.ctaTitle)), lead = esc(t(S.ctaLead))
    let body
    if (v === 'big') body = `<div class="cta-big"><span class="eyb">${tr('تواصل', 'Contact')}</span><h2 class="d h2">${title}</h2><p class="lead">${lead}</p><a class="mail" href="mailto:${esc(S.email)}">${esc(S.email)}</a><div class="hcta" style="justify-content:center"><a class="btn" href="https://wa.me/${esc(S.whatsapp)}" target="_blank" rel="noopener">${I.wa} ${tr('كلّمنا واتساب', 'WhatsApp us')}</a><a class="btn gh" href="tel:+${esc(S.whatsapp)}">${I.phone} <span class="ltr" style="direction:ltr">${esc(S.phone)}</span></a></div></div><div style="max-width:760px;margin:56px auto 0">${form}</div>`
    else if (v === 'card') body = `<div class="ct-card">${logo()}<span class="eyb" style="color:inherit">${tr('تواصل', 'Contact')}</span><h2 class="d h2" style="margin:16px 0">${title}</h2><p class="lead">${lead}</p><div class="hcta"><a class="btn" href="https://wa.me/${esc(S.whatsapp)}" target="_blank" rel="noopener">${I.wa} ${tr('كلّمنا واتساب', 'WhatsApp us')}</a><a class="btn gh" href="mailto:${esc(S.email)}">${I.mail} ${esc(S.email)}</a></div></div><div class="ct-split" style="margin-top:56px"><div>${sh(tr('بريف سريع', 'Quick brief'), tr('دقيقتين وبنرجعلك بخطة.', 'Two minutes, and we come back with a plan.'))}${info}</div>${form}</div>`
    else body = `<div class="ct-split"><div>${sh(tr('تواصل', 'Contact'), title, t(S.ctaLead))}${info}</div>${form}</div>`
    return `<section class="sec ${T.ctAlt ? 'alt' : ''}" id="contact"><div class="w">${body}</div></section>`
  }

  function footer() {
    const soc = [['instagram', 'ig'], ['linkedin', 'li'], ['facebook', 'fb'], ['youtube', 'yt']].filter(([k]) => safeUrl(S[k])).map(([k, i]) => `<a href="${esc(S[k])}" target="_blank" rel="noopener" aria-label="${k}">${I[i]}</a>`).join('')
    return `<footer class="ftr"><div class="w"><div class="g"><div><a class="brand" href="#top">${logo()}<span><b>Planet Creative Marketing</b><small>${tr('بلانيت كرييتيف ماركتينج', 'Brands · Platforms · Systems')}</small></span></a><p class="mut" style="max-width:360px;font-size:14.5px">${esc(t(S.seoDescription))}</p><div class="soc">${soc}</div></div><div><h4>${tr('الموقع', 'Site')}</h4>${UI.nav.map(([id, a, e]) => `<a href="#${id}">${tr(a, e)}</a>`).join('')}</div><div><h4>${tr('الخدمات', 'Services')}</h4>${(C.capabilities || []).slice(0, 6).map(c => `<a href="#services">${esc(t(c.title))}</a>`).join('')}</div><div><h4>${tr('تواصل', 'Contact')}</h4><a href="https://wa.me/${esc(S.whatsapp)}" style="direction:ltr;text-align:start">${esc(S.phone)}</a><a href="mailto:${esc(S.email)}">${esc(S.email)}</a><span class="mut" style="display:block;padding-block:4px">${esc(t(S.address))}</span></div></div><div class="huge" aria-hidden="true">Planet.</div><div class="bt"><span>© ${new Date().getFullYear()} Planet Creative Marketing</span><button class="tlink" data-sheet style="text-decoration:underline;text-underline-offset:4px">${tr(`الثيم الحالي: ${T.ar}. شوف كل الثيمات (${THEMES.length})`, `Current theme: ${T.en}. Browse all ${THEMES.length} themes`)}</button></div></div></footer>`
  }

  const SECTIONS = { hero, ticker, stats, manifesto, services, work, fresh, systems, sites, reels, team, clients, process, pillars, updates, faq, contact }
  const DEFAULT_ORDER = ['hero', 'ticker', 'stats', 'manifesto', 'services', 'work', 'fresh', 'systems', 'sites', 'reels', 'team', 'clients', 'process', 'pillars', 'updates', 'faq', 'contact']

  function header() {
    const nav = UI.nav.map(([id, a, e]) => `<a href="#${id}">${tr(a, e)}</a>`).join('')
    return `<header class="hdr"><div class="w"><a class="brand" href="#top" aria-label="Planet Creative Marketing">${logo()}<span><b>Planet</b><small>Creative Marketing</small></span></a><nav class="nav" aria-label="${tr('القائمة', 'Menu')}">${nav}</nav><div class="tools"><button class="ib" data-lang aria-label="${tr('English', 'العربية')}">${tr('EN', 'ع')}</button><button class="ib" data-mode aria-label="${tr('الوضع الليلي أو النهاري', 'Day or night mode')}">${MODE === 'dark' ? I.sun : I.moon}</button><a class="btn" href="#contact">${tr(...UI.cta)}</a><button class="ib mbtn" data-menu aria-label="${tr('القائمة', 'Menu')}">${I.menu}</button></div></div></header><div class="menu" id="menu" aria-hidden="true"><button class="ib x" data-menu aria-label="${tr('إغلاق', 'Close')}">${I.close}</button>${nav}<a href="#updates">${tr('جديدنا', "What's new")}</a></div>`
  }

  /* ---------- render ---------- */
  function render() {
    applyTokens()
    loadFonts(T)
    const body = document.body
    body.dataset.nav = T.nav || 'bar'; body.dataset.anim = reduce ? 'none' : (T.an || 'up')
    body.className = T.grain ? 'grain' : ''
    const order = T.order || DEFAULT_ORDER
    const fx = T.fx === 'aurora' ? `<div class="aur" aria-hidden="true"><i></i><i></i><i></i></div>` : T.fx && T.fx !== 'none' ? `<canvas class="fx" aria-hidden="true"></canvas>` : ''
    const loader = T.lo && !reduce && !window.__pcLoaded ? `<div class="ld" data-l="${T.lo}">${T.lo === 'count' ? '<span class="n">0</span>' : T.lo === 'orbit' ? `<div class="o">${logo()}</div>` : logo()}</div>` : ''
    body.innerHTML = `<a class="skip" href="#main">${tr('تخطَّ إلى المحتوى', 'Skip to content')}</a>${loader}<div class="prog"></div>${fx}${header()}<main id="main">${order.map(k => SECTIONS[k] ? `<div data-sec="${k}">${SECTIONS[k]()}</div>` : '').join('')}</main>${footer()}${chip()}<a class="wa" href="https://wa.me/${esc(S.whatsapp)}" target="_blank" rel="noopener" aria-label="WhatsApp">${I.wa}</a><div class="lb" id="lb" role="dialog" aria-modal="true"><button class="ib x" data-lbx aria-label="${tr('إغلاق', 'Close')}">${I.close}</button><div class="in"></div><div class="vw"><img alt=""></div></div><div class="tsheet" id="sheet"></div>${T.cur && !small ? '<div class="cur"></div>' : ''}`
    document.title = t(S.seoTitle)
    wire()
    if (location.hash.startsWith('#p/')) openProject(location.hash.slice(3))
  }
  function chip() {
    const n = THEMES.indexOf(T) + 1
    return `<div class="tchip"><span>${tr('ثيم', 'Theme')} ${n}/${THEMES.length}</span><b>${esc(tr(T.ar, T.en))}</b><button data-shuffle aria-label="${tr('ثيم تاني', 'Another theme')}" title="${tr('ثيم تاني', 'Another theme')}">${I.shuffle}</button></div>`
  }
  function rerenderLive() {
    if (!T) return
    for (const k of ['team', 'clients', 'fresh', 'updates']) {
      const box = $(`[data-sec="${k}"]`); if (!box) continue
      box.innerHTML = SECTIONS[k](); $$('.rv', box).forEach(e => e.classList.add('in'))
      if (k === 'team') wireTeam(box)
    }
  }

  /* ---------- interactions ---------- */
  let io, rafId, cleanup = []
  function wire() {
    cleanup.forEach(f => f()); cleanup = []
    // reveal
    io && io.disconnect()
    io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); if (e.target.dataset.count) countUp(e.target) } }), { rootMargin: '0px 0px -8% 0px', threshold: .08 })
    $$('.rv').forEach(e => io.observe(e))
    $$('[data-count]').forEach(e => io.observe(e))
    $$('.proc-tl .it').forEach(e => io.observe(e))
    // loader
    const ld = $('.ld')
    if (ld) {
      window.__pcLoaded = true
      const done = () => { ld.classList.add('out'); setTimeout(() => ld.remove(), 1200); heroIntro() }
      if (T.lo === 'count') { const n = $('.n', ld); let v = 0; const iv = setInterval(() => { v = Math.min(100, v + 4 + Math.random() * 9 | 0); n.textContent = v; if (v >= 100) { clearInterval(iv); setTimeout(done, 150) } }, 40) }
      else setTimeout(done, T.lo === 'curtain' ? 700 : 1100)
    } else heroIntro()
    // header buttons
    $('[data-lang]').onclick = () => { L = L === 'ar' ? 'en' : 'ar'; ls.set('pc-lang', L); const y = scrollY; render(); scrollTo(0, y) }
    $('[data-mode]').onclick = () => { MODE = MODE === 'dark' ? 'light' : 'dark'; ls.set('pc-mode', MODE); const y = scrollY; window.__pcLoaded = true; render(); scrollTo(0, y) }
    $$('[data-menu]').forEach(b => b.onclick = () => { const m = $('#menu'); m.classList.toggle('on'); m.setAttribute('aria-hidden', !m.classList.contains('on')) })
    $$('#menu a').forEach(a => a.onclick = () => $('#menu').classList.remove('on'))
    $('[data-shuffle]').onclick = () => { T = pickTheme(T.id); setMode(); history.replaceState(null, '', location.pathname + (L !== 'ar' ? '?lang=' + L : '')); window.__pcLoaded = false; render(); scrollTo(0, 0) }
    $$('[data-sheet]').forEach(b => b.onclick = openSheet)
    // tabs / accordion
    $$('.svc-tabs .tl button').forEach(b => b.onclick = () => { const i = b.dataset.tab; $$('.svc-tabs .tl button').forEach(x => x.classList.toggle('on', x === b)); $$('.svc-tabs .tp').forEach(p => p.classList.toggle('on', p.dataset.tp === i)) })
    $$('.acc .it>button').forEach(b => b.onclick = () => { const it = b.parentElement; const on = !it.classList.contains('on'); it.classList.toggle('on', on); b.setAttribute('aria-expanded', on) })
    wireTeam(document)
    // project lightbox
    addEventListener('hashchange', onHash); cleanup.push(() => removeEventListener('hashchange', onHash))
    $('[data-lbx]').onclick = closeProject
    $('#lb .vw').onclick = e => e.currentTarget.classList.remove('on')
    // reels
    $$('[data-reel]').forEach(r => r.onclick = () => { const v = $('video', r); $$('[data-reel] video').forEach(o => { if (o !== v) { o.pause() } }); if (v.paused) { v.muted = false; v.controls = true; v.play(); $('.pl', r).style.display = 'none' } else v.pause() })
    const srv = $('[data-auto]'); if (srv) { const o = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? srv.play().catch(() => {}) : srv.pause()), { threshold: .3 }); o.observe(srv); cleanup.push(() => o.disconnect()) }
    const snd = $('[data-snd]'); if (snd) snd.onclick = () => { srv.muted = !srv.muted; if (!srv.muted) srv.play() }
    // list peek
    const peek = $('.wk-list .peek')
    if (peek && !small) { const pi = $('img', peek); $$('.wk-list .wk').forEach(a => { a.onmouseenter = () => { pi.src = a.dataset.peek; peek.classList.add('on') }; a.onmouseleave = () => peek.classList.remove('on') }); const mm = e => { peek.style.left = e.clientX + 'px'; peek.style.top = e.clientY + 'px' }; addEventListener('mousemove', mm); cleanup.push(() => removeEventListener('mousemove', mm)) }
    // form -> WhatsApp
    const f = $('#lead'); if (f) f.onsubmit = e => { e.preventDefault(); const d = new FormData(f); if (!d.get('n') || !d.get('p')) { f.reportValidity && f.reportValidity(); return } const sv = d.getAll('s').join('، '); const msg = [tr('مرحباً بلانيت،', 'Hello Planet,'), `${tr('الاسم', 'Name')}: ${d.get('n')}`, d.get('c') ? `${tr('الشركة', 'Company')}: ${d.get('c')}` : '', `${tr('الموبايل', 'Phone')}: ${d.get('p')}`, d.get('e') ? `Email: ${d.get('e')}` : '', sv ? `${tr('الخدمات', 'Services')}: ${sv}` : '', d.get('m') || ''].filter(Boolean).join('\n'); window.open(`https://wa.me/${S.whatsapp}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener') }
    // rotating words
    const wd = $('.words'); if (wd) { let i = 0; const sp = $$('span', wd); const iv = setInterval(() => { sp[i].classList.remove('on'); i = (i + 1) % sp.length; sp[i].classList.add('on') }, 2200); cleanup.push(() => clearInterval(iv)) }
    // cursor
    const cur = $('.cur'); if (cur) { const mm = e => { cur.classList.add('on'); cur.style.left = e.clientX + 'px'; cur.style.top = e.clientY + 'px'; cur.classList.toggle('big', !!e.target.closest('a,button,.wk,.reel')) }; addEventListener('mousemove', mm); cleanup.push(() => removeEventListener('mousemove', mm)) }
    // scroll effects
    const hdr = $('.hdr'), prog = $('.prog'), heroEl = $('.hero'), procs = $('.proc-tl'), mani = $('.mani')
    const mw = mani ? $$('.wd', mani) : []
    let lastY = scrollY
    const onScroll = () => {
      const y = scrollY, h = document.documentElement.scrollHeight - innerHeight
      prog.style.setProperty('--sp', h > 0 ? (y / h).toFixed(4) : 0)
      hdr.classList.toggle('sc', y > 30)
      if (T.hh) hdr.classList.toggle('hide', y > lastY && y > 400)
      lastY = y
      if (heroEl) { const p = Math.min(1, Math.max(0, y / (heroEl.offsetHeight * .8))); heroEl.style.setProperty('--p', p.toFixed(3)) }
      if (procs) { const r = procs.getBoundingClientRect(); const p = Math.min(1, Math.max(0, (innerHeight * .6 - r.top) / r.height)); procs.style.setProperty('--pp', p.toFixed(3)) }
      if (mani) { const r = mani.getBoundingClientRect(); const p = Math.min(1, Math.max(0, (innerHeight * .85 - r.top) / (r.height + innerHeight * .35))); const n = Math.round(p * mw.length); mw.forEach((w, i) => w.classList.toggle('on', i < n)) }
    }
    const sc = () => { cancelAnimationFrame(rafId); rafId = requestAnimationFrame(onScroll) }
    addEventListener('scroll', sc, { passive: true }); cleanup.push(() => removeEventListener('scroll', sc))
    onScroll()
    startFx()
  }
  function wireTeam(root) {
    $$('[data-grp]', root).forEach(b => b.onclick = () => { $$('[data-grp]').forEach(x => x.classList.toggle('on', x === b)); const g = b.dataset.grp; $$('.pp').forEach(p => p.classList.toggle('hid', g !== '*' && p.dataset.g !== g)) })
  }
  function countUp(el) {
    if (reduce) return
    const raw = el.dataset.count, m = raw.match(/\d+/); if (!m) return
    const target = +m[0], pre = raw.slice(0, m.index), post = raw.slice(m.index + m[0].length), t0 = performance.now(), dur = 1600
    const step = now => { const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3); el.textContent = pre + Math.round(target * e) + post; if (k < 1) requestAnimationFrame(step) }
    requestAnimationFrame(step)
  }
  function heroIntro() {
    const h = $('.h1'); if (!h || reduce) return
    const fx = h.dataset.tfx, txt = h.textContent
    if (fx === 'split') {
      let c = 0
      h.innerHTML = txt.split(' ').map(w => `<span class="wd">${L === 'ar' ? `<span class="ch" style="--c:${c++ * 3}">${esc(w)}</span>` : [...w].map(ch => `<span class="ch" style="--c:${c++}">${esc(ch)}</span>`).join('')}</span>`).join(' ')
      h.classList.add('spl')
    } else if (fx === 'type') {
      h.style.minHeight = h.offsetHeight + 'px'; h.textContent = ''; let i = 0
      const iv = setInterval(() => { h.textContent = txt.slice(0, ++i); if (i >= txt.length) clearInterval(iv) }, L === 'ar' ? 45 : 38)
      cleanup.push(() => clearInterval(iv))
    } else if (fx === 'scramble') {
      const pool = L === 'ar' ? 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي' : 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
      let f = 0; const total = 28
      const iv = setInterval(() => { f++; h.textContent = [...txt].map((ch, i) => ch === ' ' || i < (f / total) * txt.length ? ch : pool[Math.random() * pool.length | 0]).join(''); if (f >= total) { clearInterval(iv); h.textContent = txt } }, 45)
      cleanup.push(() => clearInterval(iv))
    } else if (fx === 'sweep') h.classList.add('sweep')
    else if (fx === 'chrome') h.classList.add('chrome')
    const tty = $('#tty'); if (tty) typeTerm(tty)
  }
  function typeTerm(el) {
    const caps = (C.capabilities || []).slice(0, 5).map(c => t(c.title))
    const ppl = people().length, cur = currentClients().length
    const script = [['k', '$ planet --status'], ['', `team ........ ${ppl} ${tr('شخص', 'people')}`], ['', `clients ..... ${cur} ${tr('حالياً', 'active now')}`], ['', `brands ...... 370+`], ['k', '$ planet services --list'], ...caps.map(c => ['', '  ▸ ' + c]), ['c', '# ' + tr('مباشر من Planet CRM', 'live from Planet CRM')], ['k', '$ ']]
    let li = 0, ci = 0, out = ''
    const iv = setInterval(() => {
      if (li >= script.length) { clearInterval(iv); el.innerHTML = out + '<span class="cur"></span>'; return }
      const [cls, line] = script[li]; ci++
      const part = esc(line.slice(0, ci))
      el.innerHTML = out + (cls ? `<span class="${cls}">${part}</span>` : part) + '<span class="cur"></span>'
      if (ci >= line.length) { out += (cls ? `<span class="${cls}">${esc(line)}</span>` : esc(line)) + '\n'; li++; ci = 0 }
    }, 18)
    cleanup.push(() => clearInterval(iv))
  }

  /* project lightbox */
  function onHash() { if (location.hash.startsWith('#p/')) openProject(location.hash.slice(3)); else closeProject(true) }
  function openProject(slug) {
    const p = (C.projects || []).find(x => x.slug === slug); if (!p) return
    const lb = $('#lb'), name = L === 'ar' ? (p.clientAr || p.client) : p.client
    $('.in', lb).innerHTML = `<span class="eyb">${esc(t(p.industry))} · ${esc(t(p.location))}</span><h3 class="d">${esc(name)}</h3><p class="lead">${esc(t(p.summary))}</p><div class="wk-meta">${(p.disciplines || []).map(d => `<span>${esc(disc(d))}</span>`).join('')}</div>${safeUrl(p.website) ? `<a class="btn" style="margin-top:22px" href="${esc(p.website)}" target="_blank" rel="noopener">${tr('زور الموقع', 'Visit the website')} ${I.ne}</a>` : ''}<div class="gal">${(p.gallery || []).map(g => `<div class="ph">${img(g, name)}</div>`).join('')}</div>`
    lb.classList.add('on'); document.documentElement.style.overflow = 'hidden'; lb.scrollTop = 0
    $$('.gal img', lb).forEach(im => im.onclick = () => { const vw = $('.vw', lb); $('img', vw).src = im.src; vw.classList.add('on') })
  }
  function closeProject(fromHash) {
    const lb = $('#lb'); if (!lb || !lb.classList.contains('on')) return
    lb.classList.remove('on'); document.documentElement.style.overflow = ''
    if (fromHash !== true) history.replaceState(null, '', location.pathname + location.search + '#work')
  }
  addEventListener('keydown', e => { if (e.key === 'Escape') { closeProject(); $('#menu') && $('#menu').classList.remove('on'); $('#sheet') && $('#sheet').classList.remove('on') } })

  function openSheet() {
    const sh = $('#sheet')
    sh.innerHTML = `<div class="hd"><h3>${tr(`كل الثيمات (${THEMES.length})`, `All ${THEMES.length} themes`)}</h3><button class="ib" data-shx aria-label="${tr('إغلاق', 'Close')}">${I.close}</button></div><p class="mut" style="margin:6px 0 0;font-size:14px">${tr('نفس المحتوى، شكل مختلف كل زيارة. اختار ثيم تشوفه.', 'Same content, a new look every visit. Pick one to preview.')}</p><div class="tg2">${THEMES.map(x => `<a href="?t=${x.id}${L !== 'ar' ? '&lang=' + L : ''}" class="${x === T ? 'on' : ''}"><div class="ph">${img(`a/hero/${x.id}-m.webp`, '')}</div><span>${esc(tr(x.ar, x.en))}</span></a>`).join('')}</div>`
    sh.classList.add('on')
    $('[data-shx]', sh).onclick = () => sh.classList.remove('on')
  }

  /* ---------- background effects (canvas) ---------- */
  let fxStop = null
  function startFx() {
    fxStop && fxStop(); fxStop = null
    const cv = $('canvas.fx'); if (!cv || reduce) return
    const ctx = cv.getContext('2d'), dpr = Math.min(1.5, devicePixelRatio || 1)
    let W, H, parts = [], raf, mx = -999, my = -999, tt = 0
    const css = getComputedStyle(document.documentElement), AC = css.getPropertyValue('--ac').trim(), FG = css.getPropertyValue('--fg').trim(), AC2 = css.getPropertyValue('--ac2').trim()
    const kind = T.fx
    const resize = () => { W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px'; seed() }
    const N = { stars: small ? 140 : 280, net: small ? 40 : 80, dots: small ? 30 : 60, rain: small ? 60 : 130 }
    function seed() {
      parts = []
      const n = N[kind] || 0
      for (let i = 0; i < n; i++) parts.push({ x: Math.random() * W, y: Math.random() * H, z: Math.random(), vx: (Math.random() - .5) * .3 * dpr, vy: (Math.random() - .5) * .3 * dpr, p: Math.random() * 6.28 })
    }
    const mm = e => { mx = e.clientX * dpr; my = e.clientY * dpr }
    addEventListener('mousemove', mm)
    const draw = () => {
      tt += 1; ctx.clearRect(0, 0, W, H)
      if (kind === 'stars') {
        const sy = scrollY * .15 * dpr
        for (const s of parts) { const a = .3 + .7 * Math.abs(Math.sin(s.p + tt * .02 * (s.z + .2))); ctx.globalAlpha = a * (s.z * .8 + .2); ctx.fillStyle = s.z > .93 ? AC : FG; const y = ((s.y - sy * s.z) % H + H) % H; ctx.beginPath(); ctx.arc(s.x, y, (s.z * 1.4 + .3) * dpr, 0, 6.28); ctx.fill() }
      } else if (kind === 'net') {
        for (const p of parts) { p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H) p.vy *= -1 }
        ctx.lineWidth = dpr * .8
        for (let i = 0; i < parts.length; i++) { const a = parts[i]; ctx.globalAlpha = .7; ctx.fillStyle = AC; ctx.beginPath(); ctx.arc(a.x, a.y, 1.6 * dpr, 0, 6.28); ctx.fill(); for (let j = i + 1; j < parts.length; j++) { const b = parts[j], d = Math.hypot(a.x - b.x, a.y - b.y), lim = 150 * dpr; if (d < lim) { ctx.globalAlpha = (1 - d / lim) * .35; ctx.strokeStyle = AC; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke() } } const dm = Math.hypot(a.x - mx, a.y - my); if (dm < 200 * dpr) { ctx.globalAlpha = (1 - dm / (200 * dpr)) * .6; ctx.strokeStyle = AC2; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(mx, my); ctx.stroke() } }
      } else if (kind === 'grid') {
        const g = 56 * dpr, off = (tt * .3) % g; ctx.lineWidth = dpr
        for (let x = -off; x < W; x += g) for (let y = -off; y < H; y += g) { const d = Math.hypot(x - mx, y - my), k = Math.max(0, 1 - d / (260 * dpr)); ctx.globalAlpha = .08 + k * .6; ctx.fillStyle = k > .05 ? AC : FG; ctx.fillRect(x - dpr, y - dpr, 2 * dpr + k * 3 * dpr, 2 * dpr + k * 3 * dpr) }
      } else if (kind === 'dots') {
        for (const p of parts) { p.y -= (.3 + p.z * .8) * dpr; p.x += Math.sin(tt * .01 + p.p) * .3 * dpr; if (p.y < -10) { p.y = H + 10; p.x = Math.random() * W } ctx.globalAlpha = .15 + p.z * .35; ctx.strokeStyle = AC; ctx.lineWidth = dpr; ctx.beginPath(); ctx.arc(p.x, p.y, (2 + p.z * 5) * dpr, 0, 6.28); ctx.stroke() }
      } else if (kind === 'waves') {
        ctx.lineWidth = 1.2 * dpr
        for (let k = 0; k < 7; k++) { ctx.globalAlpha = .12 + k * .05; ctx.strokeStyle = k % 2 ? AC : AC2; ctx.beginPath(); for (let x = 0; x <= W; x += 8 * dpr) { const y = H * (.55 + k * .05) + Math.sin(x / (180 * dpr) + tt * .012 + k * .7) * 40 * dpr + Math.sin(x / (90 * dpr) - tt * .02) * 12 * dpr; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y) } ctx.stroke() }
      } else if (kind === 'rings') {
        const cx = W / 2, cy = H / 2, max = Math.hypot(W, H) / 2; ctx.lineWidth = dpr
        for (let k = 0; k < 9; k++) { const r = ((tt * .6 * dpr + k * max / 9) % max); ctx.globalAlpha = (1 - r / max) * .35; ctx.strokeStyle = AC; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.28); ctx.stroke() }
      } else if (kind === 'rain') {
        ctx.lineWidth = dpr
        for (const p of parts) { p.y += (6 + p.z * 10) * dpr; if (p.y > H) { p.y = -20; p.x = Math.random() * W } ctx.globalAlpha = .08 + p.z * .25; ctx.strokeStyle = p.z > .8 ? AC : FG; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - 1 * dpr, p.y + (10 + p.z * 18) * dpr); ctx.stroke() }
      }
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }
    resize(); addEventListener('resize', resize)
    const vis = () => { cancelAnimationFrame(raf); if (!document.hidden) raf = requestAnimationFrame(draw) }
    document.addEventListener('visibilitychange', vis)
    raf = requestAnimationFrame(draw)
    fxStop = () => { cancelAnimationFrame(raf); removeEventListener('resize', resize); removeEventListener('mousemove', mm); document.removeEventListener('visibilitychange', vis) }
  }

  function setMode() {
    const pref = ls.get('pc-mode'), forced = qs.get('mode')
    MODE = forced === 'light' || forced === 'dark' ? forced : (pref === 'light' || pref === 'dark' ? pref : (T.m || 'dark'))
  }

  document.addEventListener('error', e => { const el = e.target; if (el.tagName !== 'IMG') return; const fb = el.dataset.fb; if (fb && el.getAttribute('src') !== fb) el.src = fb; else { el.dataset.fb = ''; const box = el.closest('.c,.f'); if (box) box.remove(); else el.style.visibility = 'hidden' } }, true)
  T = pickTheme(); setMode(); render()
  refreshFeed()
})()
