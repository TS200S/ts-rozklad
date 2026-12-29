/* TS_Daily holidays: calendar + light canvas effects (loaded after the main app script).
 * Built for weak hardware (Celeron / 4 GB): ONE canvas, sprites drawn once, 30 fps cap, few particles,
 * paused when the tab is hidden, off for "reduce motion", fewer particles on weak devices / low battery.
 */
(function () {
  'use strict';
  const MS = 864e5;
  const R = (a, b) => a + Math.random() * (b - a);
  const day = (y, m, d) => new Date(y, m - 1, d);
  const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
  const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  const nthWeekday = (y, m, wd, n) => { const d = new Date(y, m - 1, 1); let c = 0; for (;;) { if (d.getDay() === wd && ++c === n) return new Date(d); d.setDate(d.getDate() + 1); } };
  /** Orthodox Easter (Julian computus + 13 days), valid 1900-2099 */
  function easter(y) {
    const a = y % 4, b = y % 7, c = y % 19, d = (19 * c + 15) % 30, e = (2 * a + 4 * b - d + 34) % 7;
    const m = Math.floor((d + e + 114) / 31), dd = ((d + e + 114) % 31) + 1;
    return addDays(new Date(y, m - 1, dd), 13);
  }
  const UA = ['#2f7bdc', '#ffd23f', '#5aa0f0', '#ffe27a'];

  /* ---------------- calendar ---------------- */
  // `ranges(y)` -> [[from,to], ...] (inclusive); more specific holidays come first and win.
  const LIST = [
    { id: 'easter', name: 'Великдень', fx: 'blossom', pal: ['#fff3c4', '#ffd9e8', '#ffffff', '#d9f2c2'], icon: '🥚',
      ranges: (y) => { const e = easter(y); return [[addDays(e, -1), addDays(e, 1)]]; },
      greet: (d, y) => (sameDay(d, easter(y)) ? 'Христос воскрес! Воістину воскрес!' : sameDay(d, addDays(easter(y), -1)) ? 'Світлої Великодньої суботи!' : 'Світлого Великодня!') },
    { id: 'christmas', name: 'Різдво', fx: 'stars', pal: ['#fff2b0', '#ffffff', '#cfe3ff'], icon: '⭐',
      ranges: (y) => [[day(y, 12, 24), day(y, 12, 26)], [day(y, 1, 6), day(y, 1, 8)]], greet: () => 'З Різдвом Христовим! Христос народився!' },
    { id: 'ny', name: 'Новорічні свята', fx: 'snow', garland: true, pal: ['#ffffff', '#d8ecff', '#bcdcff'], icon: '❄️',
      ranges: (y) => [[day(y, 12, 19), day(y + 1, 1, 14)]],
      greet: (d) => { const m = d.getMonth() + 1, dd = d.getDate(); return m === 12 && dd === 19 ? 'З Днем святого Миколая!' : m === 12 && dd === 31 ? 'Останній день року. Підсумуй його й відпочинь.' : m === 1 && dd === 1 ? 'З Новим роком! Усіх гараздів!' : 'Новорічні свята: відпочивай і набирайся сил.'; } },
    { id: 'tetiana', name: 'День студента (Тетянин день)', fx: 'confetti', pal: ['#ff6b6b', '#ffd23f', '#4dd4ac', '#5aa0f0', '#c792ea'], icon: '🎓',
      ranges: (y) => [[day(y, 1, 25), day(y, 1, 25)]], greet: () => 'З Днем студента! Ти молодець, що вчишся.' },
    { id: 'valentine', name: 'День Валентина', fx: 'hearts', pal: ['#ff5c8a', '#ff8fb1', '#ffc1d6', '#e8336d'], icon: '💝',
      ranges: (y) => [[day(y, 2, 14), day(y, 2, 14)]], greet: () => 'З Днем Валентина! Подбай про тих, хто поруч.' },
    { id: 'march8', name: '8 Березня', fx: 'petals', pal: ['#ff9fc0', '#ffd45e', '#ffb6d1', '#fff0a8'], icon: '🌷',
      ranges: (y) => [[day(y, 3, 8), day(y, 3, 8)]], greet: () => 'З 8 Березня! Весняного настрою!' },
    { id: 'vyshyvanka', name: 'День вишиванки', fx: 'sparkles', pal: UA, icon: '🪡',
      ranges: (y) => { const d = nthWeekday(y, 5, 4, 3); return [[d, d]]; }, greet: () => 'З Днем вишиванки!' },
    { id: 'constitution', name: 'День Конституції', fx: 'fireworks', pal: UA, icon: '📜',
      ranges: (y) => [[day(y, 6, 28), day(y, 6, 28)]], greet: () => 'З Днем Конституції України!' },
    { id: 'independence', name: 'День Незалежності', fx: 'fireworks', pal: UA, icon: '🇺🇦',
      ranges: (y) => [[day(y, 8, 23), day(y, 8, 24)]], greet: (d) => (d.getDate() === 23 ? 'З Днем Державного Прапора України!' : 'З Днем Незалежності України! Слава Україні!') },
    { id: 'knowledge', name: 'День знань', fx: 'leaves', pal: ['#f0a030', '#e2672a', '#c8452b', '#e9c24a'], icon: '📚',
      ranges: (y) => [[day(y, 9, 1), day(y, 9, 1)]], greet: () => 'З Днем знань! Вдалого навчального року!' },
    { id: 'sportday', name: 'День фізичної культури і спорту', fx: 'confetti', pal: ['#2f7bdc', '#ffd23f', '#ff6b6b', '#4dd4ac'], icon: '🏅',
      ranges: (y) => { const d = nthWeekday(y, 9, 6, 2); return [[d, d]]; }, greet: () => 'З Днем фізичної культури і спорту! Рух це життя.' },
    { id: 'teachers', name: 'День працівників освіти', fx: 'chalk', pal: ['#ffffff', '#e8f0ff', '#fff4c2'], icon: '🍎',
      ranges: (y) => { const d = nthWeekday(y, 10, 0, 1); return [[d, d]]; }, greet: () => 'З Днем працівників освіти! Дякуємо вчителям.' },
    { id: 'defenders', name: 'День захисників і захисниць', fx: 'embers', pal: UA, icon: '💙',
      ranges: (y) => [[day(y, 10, 1), day(y, 10, 1)]], greet: () => 'З Днем захисників і захисниць України! Дякуємо.' },
    { id: 'halloween', name: 'Хелловін', fx: 'bats', fog: true, pal: ['#ff8a2a', '#8a4fff', '#1b1226'], icon: '🎃',
      ranges: (y) => [[day(y, 10, 29), day(y, 10, 31)]], greet: () => 'Хелловін: страшенно гарного дня!' },
    { id: 'students', name: 'Міжнародний день студентів', fx: 'confetti', pal: ['#ff6b6b', '#ffd23f', '#4dd4ac', '#5aa0f0', '#c792ea'], icon: '🎒',
      ranges: (y) => [[day(y, 11, 17), day(y, 11, 17)]], greet: () => 'З Днем студентів! Вчитись це круто.' },
    { id: 'armyday', name: 'День Збройних Сил', fx: 'embers', pal: UA, icon: '💛',
      ranges: (y) => [[day(y, 12, 6), day(y, 12, 6)]], greet: () => 'З Днем Збройних Сил України! Дякуємо.' },
  ];
  function activeOn(date) {
    for (const h of LIST) for (const y of [date.getFullYear() - 1, date.getFullYear(), date.getFullYear() + 1]) {
      for (const [a, b] of h.ranges(y)) {
        const d0 = new Date(date.getFullYear(), date.getMonth(), date.getDate());
        if (d0 >= a && d0 <= b) return { h, y };
      }
    }
    return null;
  }
  function upcoming(from) {
    const t0 = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    let best = null;
    for (const h of LIST) for (let y = t0.getFullYear(); y <= t0.getFullYear() + 1; y++) for (const [a] of h.ranges(y)) {
      const n = Math.round((a - t0) / MS);
      if (n > 0 && (!best || n < best.days)) best = { h, days: n };
    }
    return best;
  }

  /* ---------------- sprites (drawn once) ---------------- */
  const cache = {};
  function sprite(key, w, h, draw) {
    if (cache[key]) return cache[key];
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return (cache[key] = c);
  }
  const SP = {
    dot: (col, s = 16) => sprite('dot' + col + s, s, s, (g) => { const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); r.addColorStop(0, col); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, s, s); }),
    flake: (col) => sprite('flake' + col, 24, 24, (g) => { g.strokeStyle = col; g.lineWidth = 1.6; g.lineCap = 'round'; g.translate(12, 12); for (let i = 0; i < 6; i++) { g.rotate(Math.PI / 3); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -10); g.moveTo(0, -6); g.lineTo(3, -9); g.moveTo(0, -6); g.lineTo(-3, -9); g.stroke(); } }),
    heart: (col) => sprite('heart' + col, 24, 22, (g) => { g.fillStyle = col; g.beginPath(); g.moveTo(12, 21); g.bezierCurveTo(-4, 9, 4, -2, 12, 6); g.bezierCurveTo(20, -2, 28, 9, 12, 21); g.fill(); }),
    petal: (col) => sprite('petal' + col, 16, 24, (g) => { const r = g.createLinearGradient(0, 0, 0, 24); r.addColorStop(0, col); r.addColorStop(1, 'rgba(255,255,255,.55)'); g.fillStyle = r; g.beginPath(); g.moveTo(8, 1); g.bezierCurveTo(18, 6, 15, 20, 8, 23); g.bezierCurveTo(1, 20, -2, 6, 8, 1); g.fill(); }),
    leaf: (col) => sprite('leaf' + col, 22, 26, (g) => { g.fillStyle = col; g.beginPath(); g.moveTo(11, 1); g.bezierCurveTo(24, 8, 22, 22, 11, 25); g.bezierCurveTo(0, 22, -2, 8, 11, 1); g.fill(); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 1; g.beginPath(); g.moveTo(11, 3); g.lineTo(11, 26); g.stroke(); }),
    star: (col) => sprite('star' + col, 24, 24, (g) => { g.fillStyle = col; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4.6 : 11; g.lineTo(12 + Math.cos(a) * r, 12 + Math.sin(a) * r); } g.closePath(); g.fill(); }),
    bat: () => sprite('bat', 40, 22, (g) => { g.fillStyle = '#2b1646'; g.strokeStyle = '#a874ff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(20, 6); g.bezierCurveTo(16, 0, 8, 2, 0, 8); g.bezierCurveTo(6, 8, 7, 12, 11, 15); g.bezierCurveTo(13, 12, 16, 12, 18, 16); g.lineTo(20, 20); g.lineTo(22, 16); g.bezierCurveTo(24, 12, 27, 12, 29, 15); g.bezierCurveTo(33, 12, 34, 8, 40, 8); g.bezierCurveTo(32, 2, 24, 0, 20, 6); g.fill(); g.stroke(); }),
  };

  /* ---------------- engine ---------------- */
  let canvas = null, ctx = null, W = 0, H = 0, raf = 0, last = 0, parts = [], bursts = [], bats = [], fogEls = [], cur = null, timer = null, hidden = false, lowBattery = false, slow = 0, scale = 1;
  const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function level() {
    const l = (typeof cfg !== 'undefined' && cfg.holidayLevel) || 'auto';
    if (lowBattery) return 'low';
    if (l !== 'auto') return l;
    const weak = (navigator.hardwareConcurrency || 4) <= 4 || (navigator.deviceMemory || 4) <= 4 || innerWidth < 820;
    return weak ? 'low' : 'full';
  }
  try { if (navigator.getBattery) navigator.getBattery().then((b) => { const f = () => { lowBattery = !b.charging && b.level < 0.2; }; f(); b.addEventListener('levelchange', f); b.addEventListener('chargingchange', f); }); } catch (e) { /* optional */ }

  const CFG = { // count [low, full], vy/vx px per second, size scale
    snow: { n: [26, 80], vy: [28, 70], vx: [-14, 14], s: [0.35, 1.0], sway: 14, rot: 0 },
    hearts: { n: [14, 34], vy: [-60, -26], vx: [-12, 12], s: [0.7, 1.5], sway: 20, rot: 0.3 },
    petals: { n: [18, 46], vy: [26, 60], vx: [-20, 20], s: [0.6, 1.2], sway: 26, rot: 2 },
    blossom: { n: [16, 40], vy: [18, 46], vx: [-16, 16], s: [0.5, 1.0], sway: 24, rot: 1.6 },
    leaves: { n: [14, 34], vy: [30, 64], vx: [-26, 26], s: [0.8, 1.6], sway: 34, rot: 2.4 },
    confetti: { n: [28, 70], vy: [40, 95], vx: [-26, 26], s: [0.7, 1.3], sway: 22, rot: 5 },
    embers: { n: [18, 44], vy: [-52, -18], vx: [-10, 10], s: [0.6, 1.6], sway: 16, rot: 0, glow: true },
    chalk: { n: [22, 52], vy: [6, 22], vx: [-10, 10], s: [0.3, 0.9], sway: 12, rot: 0 },
    stars: { n: [18, 44], vy: [0, 0], vx: [0, 0], s: [0.5, 1.2], sway: 0, rot: 0, twinkle: true },
    sparkles: { n: [20, 50], vy: [0, 0], vx: [0, 0], s: [0.4, 1.1], sway: 0, rot: 0, twinkle: true },
  };
  function make(kind, fresh) {
    const c = CFG[kind], p = cur.pal, col = p[(Math.random() * p.length) | 0];
    const x = R(0, W), up = c.vy[1] < 0;
    const y = fresh ? R(0, H) : (up ? H + 20 : -20);
    const o = { x, y, vx: R(c.vx[0], c.vx[1]), vy: R(c.vy[0], c.vy[1]), s: R(c.s[0], c.s[1]), a: R(0.55, 1), ph: R(0, 6.28), r: R(0, 6.28), vr: R(-c.rot, c.rot), col, k: kind };
    if (kind === 'snow') o.img = Math.random() < 0.28 ? SP.flake(col) : SP.dot(col, 14);
    else if (kind === 'hearts') o.img = SP.heart(col);
    else if (kind === 'petals' || kind === 'blossom') o.img = SP.petal(col);
    else if (kind === 'leaves') o.img = SP.leaf(col);
    else if (kind === 'embers') o.img = SP.dot(col, 20);
    else if (kind === 'chalk') o.img = SP.dot('#ffffff', 10);
    else if (kind === 'stars') o.img = SP.star(col);
    else if (kind === 'sparkles') o.img = SP.star(col);
    else if (kind === 'confetti') { o.w = R(5, 9); o.h = R(8, 14); }
    return o;
  }
  function count(kind) { const c = CFG[kind]; return c.n[level() === 'full' ? 1 : 0] * (slow ? 0.6 : 1) | 0; }
  function spawnAll() {
    parts = []; bursts = []; bats = [];
    const kind = cur.fx;
    if (CFG[kind]) for (let i = 0; i < count(kind); i++) parts.push(make(kind, true));
    if (kind === 'bats') for (let i = 0; i < (level() === 'full' ? 5 : 3); i++) bats.push(newBat(true));
  }
  function newBat(fresh) { const l2r = Math.random() < 0.5; return { x: fresh ? R(0, W) : (l2r ? -50 : W + 50), y: R(H * 0.08, H * 0.5), vx: (l2r ? 1 : -1) * R(60, 120), amp: R(10, 36), ph: R(0, 6.28), s: R(0.8, 1.5), fl: R(7, 12) }; }
  let rockets = [];
  function launch() { rockets.push({ x: R(W * 0.15, W * 0.85), y: H + 6, ty: R(H * 0.12, H * 0.42), vy: -R(H * 0.55, H * 0.8), col: cur.pal[(Math.random() * cur.pal.length) | 0], trail: [] }); }
  function burst(x, y, col) {
    const n = level() === 'full' ? 56 : 30, pts = [];
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.283 + R(-0.1, 0.1), v = R(70, 150); pts.push({ x, y, px: x, py: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v }); }
    bursts.push({ pts, col, t: 0 });
  }
  let nextBurst = 0;

  function step(dt, t) {
    const kind = cur.fx, c = CFG[kind];
    if (c) for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.ph += dt * 1.4; p.r += p.vr * dt;
      p.x += (p.vx + Math.sin(p.ph) * c.sway) * dt; p.y += p.vy * dt;
      if (!c.twinkle && (p.y > H + 30 || p.y < -30 || p.x < -30 || p.x > W + 30)) parts[i] = make(kind, false);
    }
    if (kind === 'fireworks') {
      nextBurst -= dt; if (nextBurst <= 0) { launch(); nextBurst = R(0.9, 1.9); }
      for (const r of rockets) { r.y += r.vy * dt; r.trail.push([r.x, r.y]); if (r.trail.length > 10) r.trail.shift(); if (r.y <= r.ty) { r.done = 1; burst(r.x, r.y, r.col); } }
      rockets = rockets.filter((r) => !r.done);
      if (bursts.length > 4) bursts.shift();
      for (const b of bursts) { b.t += dt; for (const q of b.pts) { q.px = q.x; q.py = q.y; q.vy += 70 * dt; q.vx *= 0.985; q.x += q.vx * dt; q.y += q.vy * dt; } }
      bursts = bursts.filter((b) => b.t < 2.2);
    }
    if (kind === 'bats') for (let i = 0; i < bats.length; i++) { const b = bats[i]; b.x += b.vx * dt; b.ph += dt * b.fl; if (b.x < -80 || b.x > W + 80) bats[i] = newBat(false); }
  }
  function draw(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    const kind = cur.fx, c = CFG[kind];
    if (c) for (const p of parts) {
      let a = p.a;
      if (c.twinkle) a = 0.25 + 0.75 * Math.abs(Math.sin(p.ph * 1.3));
      else if (c.glow) a = p.a * (0.55 + 0.45 * Math.sin(p.ph * 3));
      ctx.globalAlpha = a;
      const cs = Math.cos(p.r), sn = Math.sin(p.r);
      if (kind === 'confetti') { ctx.setTransform(cs * p.s, sn * p.s, -sn * p.s, cs * p.s, p.x, p.y); ctx.fillStyle = p.col; ctx.fillRect(-p.w / 2, -p.h / 2 * Math.abs(Math.cos(p.ph * 2)), p.w, p.h * Math.abs(Math.cos(p.ph * 2)) + 1); }
      else { const w = p.img.width * p.s, h = p.img.height * p.s; ctx.setTransform(cs, sn, -sn, cs, p.x, p.y); ctx.drawImage(p.img, -w / 2, -h / 2, w, h); }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (kind === 'fireworks') { ctx.globalCompositeOperation = 'lighter'; for (const r of rockets) { ctx.fillStyle = r.col; r.trail.forEach((q, i) => { ctx.globalAlpha = (i + 1) / r.trail.length * 0.8; ctx.fillRect(q[0], q[1], 2, 2); }); } ctx.lineCap = 'round'; for (const b of bursts) { const k = Math.max(0, 1 - b.t / 2.2); ctx.strokeStyle = b.col; ctx.lineWidth = 2.2; ctx.globalAlpha = k; ctx.beginPath(); for (const q of b.pts) { ctx.moveTo(q.px, q.py); ctx.lineTo(q.x, q.y); } ctx.stroke(); if (b.t < 0.25) { ctx.fillStyle = '#fff'; ctx.globalAlpha = 1 - b.t * 4; ctx.beginPath(); ctx.arc(b.pts[0].x - b.pts[0].vx * b.t, b.pts[0].y - b.pts[0].vy * b.t, 6, 0, 6.283); ctx.fill(); } } ctx.globalCompositeOperation = 'source-over'; }
    if (kind === 'bats') for (const b of bats) { const y = b.y + Math.sin(b.ph * 0.35) * b.amp, f = 0.45 + 0.55 * Math.abs(Math.sin(b.ph)); ctx.globalAlpha = 0.9; ctx.setTransform(b.vx > 0 ? 1 : -1, 0, 0, 1, b.x, y); ctx.drawImage(SP.bat(), -20 * b.s, -11 * b.s * f, 40 * b.s, 22 * b.s * f); }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    document.body.classList.toggle('has-garland', !!(cur.garland && level() === 'full' && H > 400));
    if (cur.garland && level() === 'full' && H > 400) garland(t);
    ctx.globalAlpha = 1;
  }
  function garland(t) {
    const cols = ['#ff5c5c', '#ffd23f', '#4dd4ac', '#5aa0f0', '#c792ea'], n = Math.max(8, Math.floor(W / 120)), seg = W / n;
    const sag = (x) => { const k = (x % seg) / seg; return 1 + 6 * Math.sin(k * Math.PI); };
    const hd = document.querySelector('.header'), top = hd ? Math.max(0, hd.getBoundingClientRect().bottom) * scale : 0;
    ctx.save(); ctx.translate(0, top);
    ctx.globalAlpha = 0.85; ctx.strokeStyle = 'rgba(60,110,80,.9)'; ctx.lineWidth = 1.4; ctx.beginPath();
    for (let x = 0; x <= W; x += 6) { x ? ctx.lineTo(x, sag(x)) : ctx.moveTo(x, sag(x)); }
    ctx.stroke();
    for (let i = 0; i < n * 2; i++) {
      const x = (i + 0.5) * seg / 2, y = sag(x), col = cols[i % cols.length];
      const on = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t / 420 - i * 0.7), 2);
      const glow = ctx.createRadialGradient(x, y + 7, 0, x, y + 7, 13); glow.addColorStop(0, col); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = 0.45 * on; ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y + 7, 13, 0, 7); ctx.fill();
      ctx.globalAlpha = 1; ctx.fillStyle = '#3d5a48'; ctx.fillRect(x - 2, y, 4, 3);
      ctx.globalAlpha = 0.55 + 0.45 * on; ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + 7, 3, 4.6, 0, 0, 7); ctx.fill();
    }
    ctx.restore();
  }
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    if (hidden || !cur || document.body.classList.contains('ny-open')) return;
    if (ts - last < 33) return;                            // ~30 fps cap
    const dt = Math.min(0.1, (ts - last) / 1000 || 0.033); last = ts;
    const t0 = performance.now();
    step(dt, ts); draw(ts);
    const cost = performance.now() - t0;
    if (cost > 9) { if (++slowFrames > 45 && !slow) { slow = 1; spawnAll(); } } else if (slowFrames > 0) slowFrames--;
  }
  let slowFrames = 0;
  function resize() {
    if (!canvas) return;
    scale = level() === 'low' ? 0.75 : 1;
    W = Math.round(innerWidth * scale); H = Math.round(innerHeight * scale);
    canvas.width = W; canvas.height = H; canvas.style.width = '100vw'; canvas.style.height = '100vh';
  }
  function stop() {
    cancelAnimationFrame(raf); raf = 0; cur = null; parts = []; bursts = []; bats = [];
    if (canvas) { canvas.remove(); canvas = null; ctx = null; }
    fogEls.forEach((e) => e.remove()); fogEls = [];
    clearTimeout(timer); document.body.classList.remove('holiday-on');
  }
  function start(h, opts) {
    stop();
    if (reduced()) return;
    cur = { ...h, preview: !!(opts && opts.preview) };
    canvas = document.createElement('canvas'); canvas.id = 'holiday-fx';
    canvas.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:80;';
    document.body.appendChild(canvas); ctx = canvas.getContext('2d'); resize();
    if (h.fog) for (let i = 0; i < 2; i++) { const f = document.createElement('div'); f.className = 'hfx-fog f' + i; document.body.appendChild(f); fogEls.push(f); }
    slow = 0; slowFrames = 0; nextBurst = 0.1; rockets = []; spawnAll(); last = 0;
    raf = requestAnimationFrame(frame);
    document.body.classList.add('holiday-on');
    if (opts && opts.ms) timer = setTimeout(() => refresh(), opts.ms);
  }
  function refresh() {
    stop();
    if (typeof cfg === 'undefined' || cfg.holidayFx === false) return;
    const a = activeOn(new Date());
    if (a) start(a.h);
  }
  function preview(id) { const h = LIST.find((x) => x.id === id); if (h) start(h, { preview: true, ms: 12000 }); }
  function message() {
    const d = new Date(), a = activeOn(d);
    return a ? { icon: a.h.icon, title: a.h.name, text: a.h.greet(d, a.y) } : null;
  }

  /* ---------------- settings panel ---------------- */
  function panelHtml() {
    const up = upcoming(new Date()), act = activeOn(new Date()), lv = cfg.holidayLevel || 'auto';
    const pills = [['auto', 'Авто'], ['low', 'Легкі'], ['full', 'Повні']].map(([k, n]) => `<button class="vtbtn ${lv === k ? 'active' : ''}" style="flex:none" onclick="cfg.holidayLevel='${k}';saveCfg();TSHoliday.refresh();renderCfg()">${n}</button>`).join('');
    return `<div class="sec-row"><div class="sec-ico">${ico('sparkles')}</div><div class="sec-info"><div class="sec-label">Святкові ефекти</div>
      <div class="sec-sub">${act ? 'Зараз: ' + act.h.name + '.' : (up ? 'Найближче: ' + up.h.name + ' через ' + up.days + ' ' + pluralUk(up.days, 'день', 'дні', 'днів') + '.' : '')} Легкі ефекти на canvas, без навантаження на слабкі пристрої.</div>
      <div class="tog"><span class="tog-label">Увімкнути</span><label class="tog-sw"><input type="checkbox" ${cfg.holidayFx !== false ? 'checked' : ''} onchange="cfg.holidayFx=this.checked;saveCfg();TSHoliday.refresh()"><span class="tog-slider"></span></label></div>
      <div class="sec-sub" style="margin-top:10px">Кількість частинок</div><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">${pills}</div></div></div>
      <div class="sec-row"><div class="sec-ico">${ico('eye')}</div><div class="sec-info"><div class="sec-label">Переглянути ефекти</div><div class="sec-sub">Показ на 12 секунд, незалежно від дати.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:6px;margin-top:10px">${LIST.map((h) => `<button class="vtbtn" style="text-align:left;flex:none" onclick="TSHoliday.preview('${h.id}')">${h.icon} ${h.name}</button>`).join('')}</div></div></div>`;
  }

  document.addEventListener('visibilitychange', () => { hidden = document.hidden; if (!hidden) last = 0; });
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (cur) { resize(); spawnAll(); } }, 200); });
  setInterval(() => { if (cur && cur.preview) return; const a = activeOn(new Date()); if ((a && (!cur || cur.id !== a.h.id)) || (!a && cur)) refresh(); }, 10 * 60 * 1000);

  window.TSHoliday = { LIST, refresh, preview, message, panelHtml, activeOn, upcoming, easter };
  window.renderHolidayFx = refresh;
  refresh();
})();
