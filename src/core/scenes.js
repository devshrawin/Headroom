// Backgrounds drawn on a plain 2D canvas: aurora, starfield, the desert (dusk, sandstorm, mono), gradient, rain, snow, a solid colour, your own image, and the one that
// follows how much of your limit is used. They ride on the weather sky exactly like the fluid does: weather-sky.js keeps clearing the page
// backdrops, deciding the text colour and cleaning up, and this module only draws the picture behind the page.
//
// Every picture is kept DARK on purpose (colours are pulled down to a ceiling, images are shaded), so the page's text is always white on it,
// whatever colour or photo the person picked. Every frame is a pure function of the time `t`, with no state kept between frames, so a still
// frame (reduced motion, a hidden tab) and the little live previews in Settings use the very same code.
(() => {
  const AM = (globalThis.Headroom = globalThis.Headroom || {});
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };

  // ---- colour helpers ----
  const hexRgb = (h) => {
    const m = /^#([0-9a-f]{6})$/i.exec(String(h || ''));
    return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : null;
  };
  const rgbHex = (c) => '#' + c.map((v) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  const luma = (c) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;
  // Pull a colour down until its brightness is at most `max` (hue kept). White text stays readable on anything this returns.
  const MAX_LUMA = 0.4;
  const darken = (c, max = MAX_LUMA) => { const l = luma(c); return l <= max ? c.slice() : c.map((v) => v * (max / l)); };
  const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
  const rgba = (c, a) => 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + clamp(a, 0, 1).toFixed(3) + ')';
  const DEFAULT_COLOURS = ['#3b2a8c', '#0e7490', '#9d2a6b'];
  const coloursOf = (env) => {
    const list = env && Array.isArray(env.colours) ? env.colours : DEFAULT_COLOURS;
    return [0, 1, 2].map((i) => hexRgb(list[i]) || hexRgb(DEFAULT_COLOURS[i]));
  };

  // a seeded random source, so a picture looks the same every time it is drawn at one size
  const rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash1 = (n) => rng(Math.floor(n) * 2654435761 + 1)(); // one number in 0..1 for a whole number
  const vgrad = (ctx, w, h, stops) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    for (const [at, col] of stops) g.addColorStop(at, col);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  };
  const vignette = (ctx, w, h, a) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,' + a + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  };

  // ---- the pictures: each is make() -> draw(ctx, w, h, t, env) ----
  const makeStars = (w, h, n, seed) => {
    const r = rng(seed);
    return Array.from({ length: n }, () => ({ x: r(), y: Math.pow(r(), 1.3) * 0.92, s: 0.4 + Math.pow(r(), 3) * 1.5, layer: r(), ph: r() * 6.28, sp: 0.5 + r() * 2.2 }));
  };
  const drawStarList = (ctx, w, h, t, list, k) => {
    const px = Math.max(1, h / 520);
    for (const s of list) {
      const x = (((s.x + t * (0.0016 + 0.004 * s.layer)) % 1) + 1) % 1 * w, y = s.y * h;
      const a = (0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * s.sp + s.ph))) * k;
      ctx.fillStyle = 'rgba(255,255,244,' + a.toFixed(3) + ')';
      const r = s.s * px;
      if (r < 1.1) ctx.fillRect(x, y, r * 1.4, r * 1.4); else { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill(); }
    }
  };

  const stars = () => {
    let list = null, key = '';
    return (ctx, w, h, t) => {
      if (key !== w + 'x' + h) { key = w + 'x' + h; list = makeStars(w, h, clamp(Math.round(w * h / 2200), 70, 300), 7); }
      vgrad(ctx, w, h, [[0, '#02030a'], [0.6, '#090e22'], [1, '#17142e']]);
      drawStarList(ctx, w, h, t, list, 1);
      // a shooting star now and then: in every 7 second slot one may cross the sky for about a second
      const slot = Math.floor(t / 7), local = t - slot * 7, r1 = hash1(slot);
      if (r1 < 0.65) {
        const start = (r1 / 0.65) * 5, p = (local - start) / 0.9;
        if (p > 0 && p < 1) {
          const x0 = w * (0.15 + 0.6 * hash1(slot + 99)), y0 = h * (0.06 + 0.3 * hash1(slot + 17)), len = w * 0.22;
          const hx = x0 + len * p, hy = y0 + len * 0.42 * p, tx = hx - len * 0.28, ty = hy - len * 0.28 * 0.42;
          const g = ctx.createLinearGradient(tx, ty, hx, hy);
          g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,' + (0.85 * Math.sin(p * Math.PI)).toFixed(3) + ')');
          ctx.strokeStyle = g; ctx.lineWidth = Math.max(1, h / 420); ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(hx, hy); ctx.stroke();
        }
      }
    };
  };

  const AURORA = [[70, 235, 150], [50, 190, 215], [150, 100, 235]];
  const aurora = () => {
    let strips = null, key = '', list = null;
    return (ctx, w, h, t) => {
      const sh = Math.max(8, Math.round(h * 0.5));
      if (key !== w + 'x' + h) {
        key = w + 'x' + h; list = makeStars(w, h, clamp(Math.round(w * h / 9000), 24, 120), 11);
        strips = AURORA.map((c) => {
          const cv = document.createElement('canvas'); cv.width = 1; cv.height = sh;
          const g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, sh), d = darken(c, 0.55);
          gr.addColorStop(0, rgba(d, 0)); gr.addColorStop(0.62, rgba(d, 0.5)); gr.addColorStop(0.78, rgba(d, 0.85)); gr.addColorStop(1, rgba(d, 0));
          g.fillStyle = gr; g.fillRect(0, 0, 1, sh);
          return cv;
        });
      }
      vgrad(ctx, w, h, [[0, '#02050e'], [0.55, '#07112a'], [1, '#0d1a2c']]);
      drawStarList(ctx, w, h, t, list, 0.55);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const sp = 1 + i * 0.28;
        for (let x = 0; x < w; x += 2) {
          const u = x / w;
          const y = h * (0.2 + 0.13 * i) + Math.sin(u * 5 + t * 0.3 * sp + i * 2.1) * h * 0.075 + Math.sin(u * 11.5 - t * 0.21 * sp + i) * h * 0.03;
          ctx.globalAlpha = clamp(0.62 + 0.38 * Math.sin(u * 7.5 + t * 0.45 * sp + i * 1.7), 0.08, 1) * 0.72;
          ctx.drawImage(strips[i], 0, 0, 1, sh, x, y, 2, sh);
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    };
  };

  const gradient = () => (ctx, w, h, t, env) => {
    const cols = coloursOf(env).map((c) => darken(c, 0.36));
    ctx.fillStyle = '#07060d'; ctx.fillRect(0, 0, w, h);
    const big = Math.max(w, h);
    for (let i = 0; i < 3; i++) {
      const cx = w * (0.5 + 0.4 * Math.sin(t * 0.11 * (1 + i * 0.27) + i * 2.1)), cy = h * (0.5 + 0.4 * Math.cos(t * 0.09 * (1 + i * 0.31) + i * 1.3));
      const r = big * (0.55 + 0.1 * i), g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, rgba(cols[i], 0.95)); g.addColorStop(1, rgba(cols[i], 0));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }
  };

  const rain = () => {
    let drops = null, key = '';
    return (ctx, w, h, t) => {
      if (key !== w + 'x' + h) {
        key = w + 'x' + h;
        const r = rng(3), n = clamp(Math.round(w * h / 5200), 50, 260), sc = h / 450;
        drops = Array.from({ length: n }, () => ({ x: r(), y: r(), len: (9 + r() * 18) * sc, v: h * (0.75 + r() * 0.7), a: 0.18 + r() * 0.3 }));
      }
      vgrad(ctx, w, h, [[0, '#080e18'], [0.65, '#101a28'], [1, '#1b2735']]);
      ctx.lineWidth = Math.max(1, h / 520);
      for (const d of drops) {
        const span = h + d.len, y = ((d.y * span + t * d.v) % span) - d.len, x = d.x * w - (y / h) * h * 0.1;
        ctx.strokeStyle = 'rgba(185,208,232,' + d.a.toFixed(3) + ')';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - d.len * 0.12, y + d.len); ctx.stroke();
      }
      vgrad(ctx, w, h, [[0.6, 'rgba(120,150,180,0)'], [1, 'rgba(120,150,180,0.13)']]);
    };
  };

  const snow = () => {
    let flakes = null, key = '';
    return (ctx, w, h, t) => {
      if (key !== w + 'x' + h) {
        key = w + 'x' + h;
        const r = rng(5), n = clamp(Math.round(w * h / 4800), 50, 280), sc = h / 450;
        flakes = Array.from({ length: n }, () => { const z = Math.pow(r(), 2); return { x: r(), y: r(), z, rad: (0.9 + z * 2.8) * sc, v: (14 + z * 40) * sc, amp: (8 + r() * 26) * sc, ph: r() * 6.28, f: 0.3 + r() * 0.6 }; });
      }
      vgrad(ctx, w, h, [[0, '#0b1424'], [0.7, '#172239'], [1, '#26324a']]);
      for (const f of flakes) {
        const span = h + f.rad * 4, y = ((f.y * span + t * f.v) % span) - f.rad * 2, x = f.x * w + Math.sin(t * f.f + f.ph) * f.amp;
        ctx.fillStyle = 'rgba(236,243,255,' + (0.4 + 0.55 * f.z).toFixed(3) + ')';
        ctx.beginPath(); ctx.arc(x, y, f.rad, 0, 6.2832); ctx.fill();
      }
    };
  };

  const solid = () => (ctx, w, h, t, env) => {
    const c = darken(coloursOf(env)[0], 0.38);
    ctx.fillStyle = rgba(c, 1); ctx.fillRect(0, 0, w, h);
    vignette(ctx, w, h, 0.4);
  };

  const image = () => (ctx, w, h, t, env) => {
    const im = env && env.image;
    ctx.fillStyle = '#0b0b12'; ctx.fillRect(0, 0, w, h);
    if (im && im.width && im.height) {
      const k = Math.max(w / im.width, h / im.height), dw = im.width * k, dh = im.height * k;
      ctx.drawImage(im, (w - dw) / 2, (h - dh) / 2, dw, dh);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.58)'; ctx.fillRect(0, 0, w, h); // shaded: white text stays readable on any photo
    vignette(ctx, w, h, 0.35);
  };

  // The one that follows your usage. level = the fullest meter, 0..1. Calm blue and teal while there is plenty left, amber as it gets close,
  // red at the limit, and it moves faster the closer you are. Never flashes: at the limit it only breathes slowly.
  const REACT_CALM = [[34, 120, 205], [24, 168, 160], [92, 72, 190]];
  const REACT_WARM = [[222, 150, 40], [204, 100, 58], [150, 62, 118]];
  const REACT_CRIT = [[214, 50, 52], [152, 30, 60], [92, 22, 44]];
  const reactiveColours = (L) => {
    const m = smooth((L - 0.5) / 0.4), c = smooth((L - 0.9) / 0.1);
    return REACT_CALM.map((a, i) => darken(mix3(mix3(a, REACT_WARM[i], m), REACT_CRIT[i], c), 0.36));
  };
  const reactive = () => {
    let cur = null, prevT = null, phase = 0;
    return (ctx, w, h, t, env) => {
      const target = env && env.autoLevel ? 0.5 + 0.5 * Math.sin(t * 0.3 - 1.4) : clamp(env && typeof env.level === 'number' ? env.level : 0, 0, 1), dt = prevT == null ? 0 : clamp(t - prevT, 0, 0.5);
      prevT = t;
      cur = cur == null || env.still ? target : cur + (target - cur) * (1 - Math.exp(-dt / 1.4));
      const L = cur;
      phase += dt * (1 + L * 2.4); // faster as it gets closer; the phase, not the time, so the speed change never jumps the picture
      if (env.still) phase = t;
      const cols = reactiveColours(L);
      ctx.fillStyle = '#06060c'; ctx.fillRect(0, 0, w, h);
      const big = Math.max(w, h), breathe = L >= 0.999 ? 0.88 + 0.12 * Math.sin(t * 0.9) : 1;
      for (let i = 0; i < 3; i++) {
        const cx = w * (0.5 + 0.42 * Math.sin(phase * 0.12 * (1 + i * 0.27) + i * 2.1)), cy = h * (0.5 + 0.4 * Math.cos(phase * 0.1 * (1 + i * 0.31) + i * 1.3));
        const r = big * (0.5 + 0.1 * i + 0.22 * L), g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, rgba(cols[i], 0.95 * breathe)); g.addColorStop(1, rgba(cols[i], 0));
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      }
      if (L > 0.55) { // a glow along the bottom that climbs with the usage
        const up = h * (0.12 + 0.5 * smooth((L - 0.55) / 0.45)), g = ctx.createLinearGradient(0, h, 0, h - up);
        g.addColorStop(0, rgba(cols[1], 0.55 * breathe)); g.addColorStop(1, rgba(cols[1], 0));
        ctx.fillStyle = g; ctx.fillRect(0, h - up, w, up);
      }
      if (L > 0.9) { // embers rising near the limit
        const r = rng(9), n = Math.round(clamp(w * h / 14000, 14, 60) * smooth((L - 0.9) / 0.1)), sc = h / 450;
        for (let i = 0; i < n; i++) {
          const x0 = r(), y0 = r(), v = (18 + r() * 34) * sc, rad = (0.8 + r() * 1.6) * sc, span = h * 0.7;
          const y = h - ((y0 * span + phase * v) % span), x = x0 * w + Math.sin(phase * 0.7 + i) * 12 * sc;
          ctx.fillStyle = rgba([255, 190, 120], 0.55 * (1 - (h - y) / span)); ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.2832); ctx.fill();
        }
      }
    };
  };

  // Settings previews only: the real "Time of day" background is the actual sky (weather-sky.js), this just shows a whole day in a few seconds.
  const TIME_KEYS = [
    [0, [5, 8, 24], [16, 24, 58]], [5.2, [14, 20, 56], [74, 62, 112]], [6.6, [58, 92, 168], [244, 148, 98]], [9, [62, 142, 226], [176, 214, 244]],
    [13, [48, 128, 224], [168, 214, 246]], [17, [62, 118, 206], [244, 190, 120]], [18.8, [58, 54, 124], [242, 112, 72]], [20.2, [18, 24, 64], [76, 60, 108]], [22, [5, 8, 24], [16, 24, 58]], [24, [5, 8, 24], [16, 24, 58]],
  ];
  const timeOfDay = () => {
    let list = null, key = '';
    return (ctx, w, h, t, env) => {
      if (key !== w + 'x' + h) { key = w + 'x' + h; list = makeStars(w, h, clamp(Math.round(w * h / 4000), 30, 140), 13); }
      const hour = env && typeof env.hour === 'number' ? env.hour : (t * 1.1) % 24;
      let i = 1; while (i < TIME_KEYS.length - 1 && TIME_KEYS[i][0] < hour) i++;
      const a = TIME_KEYS[i - 1], b = TIME_KEYS[i], k = smooth((hour - a[0]) / (b[0] - a[0]));
      vgrad(ctx, w, h, [[0, rgba(mix3(a[1], b[1], k), 1)], [1, rgba(mix3(a[2], b[2], k), 1)]]);
      const night = hour < 5.6 || hour > 19.6 ? 1 : hour < 7 ? 1 - (hour - 5.6) / 1.4 : hour > 18.2 ? (hour - 18.2) / 1.4 : 0;
      if (night > 0.02) drawStarList(ctx, w, h, t, list, night);
      const day = hour >= 6 && hour <= 18.4, p = day ? (hour - 6) / 12.4 : ((hour + (hour < 6 ? 24 : 0) - 18.4) / 11.6);
      const x = w * (0.12 + 0.76 * p), y = h * (0.78 - 0.62 * Math.sin(p * Math.PI)), r = Math.min(w, h) * (day ? 0.07 : 0.05);
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
      g.addColorStop(0, day ? 'rgba(255,238,170,0.9)' : 'rgba(225,230,255,0.5)'); g.addColorStop(1, 'rgba(255,238,170,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = day ? '#fff6cf' : '#eef0ff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
    };
  };

  // The desert: layered dune ridges under a huge dim sun, sand blowing off the crests. Three looks share one drawing: dusk (dark ochre and rust),
  // sandstorm (a haze that builds and fades, grit streaking across) and mono (black and white only: a black sun with a pale halo).
  // Every colour here is dark (the brightest are the sun and the crest lines, both thin or dim), so white text stays readable.
  const DESERT_LOOKS = {
    dusk: { sky: [[0, '#1b0e12'], [0.45, '#3d1c14'], [0.72, '#6b3414'], [1, '#7c4219']], layers: [[96, 52, 26], [74, 38, 20], [52, 26, 15], [34, 17, 12], [18, 9, 8]], crest: [210, 120, 52], sun: [150, 84, 34], glow: [255, 150, 70], sand: [230, 170, 110], haze: [120, 62, 26], storm: 0 },
    storm: { sky: [[0, '#241510'], [0.5, '#4a2c1a'], [1, '#65401f']], layers: [[88, 56, 32], [68, 42, 25], [48, 31, 20], [32, 21, 15], [18, 12, 10]], crest: [190, 130, 70], sun: [120, 80, 45], glow: [210, 150, 90], sand: [225, 175, 120], haze: [110, 72, 40], storm: 1 },
    mono: { sky: [[0, '#0c0c0d'], [0.5, '#222224'], [1, '#3a3a3c']], layers: [[78, 78, 80], [58, 58, 60], [40, 40, 42], [26, 26, 28], [12, 12, 13]], crest: [205, 205, 210], sun: [0, 0, 0], glow: [255, 255, 255], sand: [225, 225, 230], haze: [70, 70, 72], storm: 0, black: true },
  };
  // one row per ridge, far to near: where it sits (share of the height), how tall its waves are, how many there are, how fast it drifts
  const DUNE_ROWS = [
    { base: 0.58, amp: 0.035, f: 2.2, v: 0.012, ph: 0.4 }, { base: 0.64, amp: 0.05, f: 2.9, v: 0.02, ph: 2.1 }, { base: 0.72, amp: 0.07, f: 3.6, v: 0.032, ph: 4.0 },
    { base: 0.82, amp: 0.09, f: 2.1, v: 0.05, ph: 5.2 }, { base: 0.93, amp: 0.11, f: 1.5, v: 0.08, ph: 1.0 },
  ];
  // the height of one ridge at u (0..1 across): an asymmetric wave, so each dune has a steep side and a long slope
  const duneY = (row, u, t, h) => {
    const a = u * row.f * 6.2832 + row.ph + t * row.v * 6.2832, s = Math.sin(a + 0.55 * Math.sin(a + 0.7));
    return h * (row.base - row.amp * (0.62 * s + 0.28 * Math.sin(2.07 * a + 1.3) + 0.1 * Math.sin(4.1 * a + 0.4)));
  };
  const desert = (look) => {
    const P = DESERT_LOOKS[look];
    let key = '', crest = null, grit = null;
    return (ctx, w, h, t) => {
      if (key !== w + 'x' + h) {
        key = w + 'x' + h;
        const r = rng(look === 'storm' ? 21 : 17), sc = h / 450;
        crest = DUNE_ROWS.map((_, i) => Array.from({ length: i < 2 ? 6 : 14 }, () => ({ u: r(), v: 0.02 + r() * 0.05, len: (6 + r() * 16) * sc, lift: (1 + r() * 4) * sc, a: 0.1 + r() * 0.16 })));
        grit = Array.from({ length: look === 'storm' ? clamp(Math.round(w * h / 1500), 80, 340) : 0 }, () => ({ x: r(), y: r(), len: (14 + r() * 40) * sc, v: 0.35 + r() * 0.9, a: 0.07 + r() * 0.22 }));
      }
      const st = P.storm ? 0.55 + 0.35 * Math.sin(t * 0.22) : 0; // storm strength: builds and fades, slowly
      vgrad(ctx, w, h, P.sky);
      // the sun: huge, low and dim (a black disc with a pale halo and a thin corona in the mono look)
      const sx = w * 0.66, sy = h * 0.5, sr = Math.min(w, h) * 0.12, dim = 1 - 0.7 * st;
      let g = ctx.createRadialGradient(sx, sy, sr * 0.6, sx, sy, sr * 4.2);
      g.addColorStop(0, rgba(P.glow, (P.black ? 0.3 : 0.2) * dim)); g.addColorStop(1, rgba(P.glow, 0));
      ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = rgba(P.sun, (P.black ? 1 : 0.8) * dim); ctx.beginPath(); ctx.arc(sx, sy, sr, 0, 6.2832); ctx.fill();
      if (P.black) { ctx.strokeStyle = 'rgba(255,255,255,0.32)'; ctx.lineWidth = Math.max(1, h / 300); ctx.beginPath(); ctx.arc(sx, sy, sr * 1.04, 0, 6.2832); ctx.stroke(); }
      const step = Math.max(2, Math.round(w / 140));
      for (let i = 0; i < DUNE_ROWS.length; i++) {
        const row = DUNE_ROWS[i], c = P.layers[i], ys = [];
        for (let x = 0; x <= w + step; x += step) ys.push(duneY(row, Math.min(1, x / w), t, h));
        let top = h; for (const y of ys) if (y < top) top = y;
        const fill = ctx.createLinearGradient(0, top, 0, h);
        fill.addColorStop(0, rgba(c, 1)); fill.addColorStop(1, rgba(c.map((v) => v * 0.5), 1));
        ctx.beginPath(); ctx.moveTo(0, h); ys.forEach((y, k) => ctx.lineTo(k * step, y)); ctx.lineTo(w + step, h); ctx.closePath();
        ctx.fillStyle = fill; ctx.fill();
        ctx.beginPath(); ys.forEach((y, k) => (k ? ctx.lineTo(k * step, y) : ctx.moveTo(0, y)));
        ctx.strokeStyle = rgba(P.crest, 0.2 * (1 - i / 6)); ctx.lineWidth = Math.max(1, h / 380); ctx.stroke(); // the sunlit crest
        // sand lifted off the crest by the wind
        ctx.lineWidth = Math.max(1, h / 520);
        for (const s of crest[i]) {
          const u = (s.u + t * s.v) % 1, x = u * w, y = duneY(row, u, t, h) - s.lift;
          ctx.strokeStyle = rgba(P.sand, s.a * (1 + st)); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s.len * (1 + st * 1.5), y - s.len * 0.12); ctx.stroke();
        }
        if (i === 1) { const hz = ctx.createLinearGradient(0, h * 0.42, 0, h * 0.9), ha = 0.2 + 0.25 * st; hz.addColorStop(0, rgba(P.haze, 0)); hz.addColorStop(0.5, rgba(P.haze, ha)); hz.addColorStop(1, rgba(P.haze, 0)); ctx.fillStyle = hz; ctx.fillRect(0, h * 0.42, w, h * 0.48); } // haze between the far dunes and the near ones
      }
      if (st > 0) { // the storm: a haze over everything, and grit streaking across
        ctx.fillStyle = rgba(P.haze, st * 0.42); ctx.fillRect(0, 0, w, h);
        ctx.lineWidth = Math.max(1, h / 480);
        for (const q of grit) {
          const x = ((q.x + t * q.v * 0.5 * (0.6 + st)) % 1) * (w + q.len) - q.len, y = q.y * h + Math.sin(t * 0.7 + q.x * 9) * h * 0.01;
          ctx.strokeStyle = rgba(P.sand, q.a * st); ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + q.len, y + q.len * 0.1); ctx.stroke();
        }
      }
      vignette(ctx, w, h, 0.35);
    };
  };
  const desertDusk = () => desert('dusk'), sandstorm = () => desert('storm'), desertMono = () => desert('mono');

  const MAKERS = { aurora, stars, gradient, rain, snow, solid, image, reactive, time: timeOfDay, desert: desertDusk, sandstorm, desertmono: desertMono };
  // internal resolution as a share of the window: soft pictures need little, crisp particles more
  const SCALE = { aurora: 0.3, gradient: 0.22, reactive: 0.25, solid: 0.12, image: 0.9, stars: 0.7, rain: 0.7, snow: 0.7, time: 0.4, desert: 0.5, sandstorm: 0.5, desertmono: 0.5 };
  const FPS = { aurora: 20, gradient: 20, reactive: 20, stars: 24, rain: 30, snow: 30, solid: 0, image: 0, time: 20, desert: 20, sandstorm: 24, desertmono: 20 };

  const canvasSize = (win, kind, cssW, cssH) => {
    const k = (SCALE[kind] || 0.5) * Math.min(1, win.devicePixelRatio || 1);
    return { w: Math.max(8, Math.round(cssW * k)), h: Math.max(8, Math.round(cssH * k)) };
  };

  // Mount on the page: a canvas behind everything, like the fluid's. opts: { kind, strength, colours, level, image, onLost }
  function mount(opts = {}) {
    const kind = MAKERS[opts.kind] ? opts.kind : 'gradient';
    const doc = document, win = window;
    const canvas = doc.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('data-headroom', kind);
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none', opacity: '1', background: 'black' });
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    const draw = MAKERS[kind]();
    const env = { colours: opts.colours, level: opts.level || 0, image: opts.image || null, still: false };
    let strength = clamp(+opts.strength || 1, 0.2, 1);
    let W = 0, H = 0, raf = 0, last = 0, t0 = performance.now(), destroyed = false, drawn = false;
    const reduceMq = win.matchMedia('(prefers-reduced-motion: reduce)');
    const still = () => reduceMq.matches || !FPS[kind];

    const resize = () => {
      const s = canvasSize(win, kind, win.innerWidth, win.innerHeight);
      if (s.w === W && s.h === H) return;
      W = s.w; H = s.h; canvas.width = W; canvas.height = H; // changing the size clears it: draw again at once
      if (AM.WeatherSky && AM.WeatherSky.fitCanvas) AM.WeatherSky.fitCanvas(canvas, win);
      render(performance.now());
    };
    function render(now) {
      if (destroyed || !W) return;
      env.still = still();
      try {
        draw(ctx, W, H, env.still ? 30 : (now - t0) / 1000, env);
        if (strength < 1) { ctx.fillStyle = 'rgba(0,0,0,' + ((1 - strength) * 0.88).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); } // Sky strength dims the picture
        drawn = true;
      } catch (e) {
        try { console.warn('[Headroom] background', e); } catch {}
        api.destroy(); if (opts.onLost) opts.onLost();
      }
    }
    function tick(now) {
      raf = 0;
      if (destroyed) return;
      if (now - last >= 1000 / FPS[kind]) { last = now; render(now); }
      raf = win.requestAnimationFrame(tick);
    }
    const start = () => { if (!raf && !destroyed && !doc.hidden && !still()) raf = win.requestAnimationFrame(tick); };
    const stop = () => { if (raf) { win.cancelAnimationFrame(raf); raf = 0; } last = 0; };
    const onVis = () => { if (doc.hidden) stop(); else { render(performance.now()); start(); } };
    const onMotion = () => { stop(); render(performance.now()); start(); };
    let resizeT = 0;
    const onWinResize = () => { win.clearTimeout(resizeT); resizeT = win.setTimeout(() => { resizeT = 0; if (!destroyed) resize(); }, 150); };
    const fitTimer = win.setInterval(() => { if (AM.WeatherSky && AM.WeatherSky.fitCanvas) AM.WeatherSky.fitCanvas(canvas, win); }, 2000); // a page that zooms its root

    const api = {
      canvas, kind,
      setStrength(v) { strength = clamp(+v || strength, 0.2, 1); render(performance.now()); },
      // new colours, usage level or image without starting over
      set(o = {}) {
        if (o.colours) env.colours = o.colours;
        if (typeof o.level === 'number') env.level = o.level;
        if ('image' in o) env.image = o.image || null;
        if (still() || !raf) render(performance.now());
      },
      destroy() {
        if (destroyed) return;
        destroyed = true; stop();
        win.clearInterval(fitTimer); win.clearTimeout(resizeT);
        win.removeEventListener('resize', onWinResize);
        doc.removeEventListener('visibilitychange', onVis);
        reduceMq.removeEventListener('change', onMotion);
        canvas.remove();
      },
    };
    win.addEventListener('resize', onWinResize);
    doc.addEventListener('visibilitychange', onVis);
    reduceMq.addEventListener('change', onMotion);
    doc.documentElement.appendChild(canvas); // after the sky canvas: above it, still behind the page
    resize();
    if (!drawn) render(performance.now());
    start();
    return api;
  }

  // A small live preview for Settings and the Welcome tour: draws into any canvas, about 20 times a second, only while it is on screen.
  // One still frame under reduced motion. Returns { set(env), destroy() }.
  function preview(canvas, kind, env0 = {}) {
    if (!MAKERS[kind] || !canvas || !canvas.getContext) return null;
    const win = window, doc = document, ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;
    const draw = MAKERS[kind](), env = { ...env0, still: false };
    let raf = 0, last = 0, visible = true, destroyed = false, W = 0, H = 0, io = null;
    const t0 = performance.now(), fps = Math.min(20, FPS[kind] || 20);
    const reduce = () => !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const size = () => {
      const r = canvas.getBoundingClientRect(), k = Math.min(1.5, win.devicePixelRatio || 1) * 0.6;
      const w = Math.max(40, Math.round((r.width || 240) * k)), h = Math.max(24, Math.round((r.height || 120) * k));
      if (w !== W || h !== H) { W = w; H = h; canvas.width = W; canvas.height = H; }
    };
    const render = (now) => {
      if (destroyed) return;
      size(); env.still = reduce();
      try { draw(ctx, W, H, env.still ? 30 : (now - t0) / 1000, env); } catch { destroyed = true; }
    };
    const tick = (now) => {
      raf = 0;
      if (destroyed || !visible || doc.hidden || reduce()) return;
      if (now - last >= 1000 / fps) { last = now; render(now); }
      raf = win.requestAnimationFrame(tick);
    };
    const kick = () => { if (!raf && !destroyed && visible && !doc.hidden && !reduce()) raf = win.requestAnimationFrame(tick); };
    if (win.IntersectionObserver) { io = new win.IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible) { render(performance.now()); kick(); } }); io.observe(canvas); }
    const onVis = () => { if (!doc.hidden) { render(performance.now()); kick(); } };
    doc.addEventListener('visibilitychange', onVis);
    render(performance.now()); kick();
    return {
      set(o) { Object.assign(env, o); render(performance.now()); },
      destroy() { destroyed = true; if (raf) win.cancelAnimationFrame(raf); if (io) io.disconnect(); doc.removeEventListener('visibilitychange', onVis); },
    };
  }

  // An image the person picked is kept as base64 JPEG in storage; decoding it by hand (not through an <img> with a data: address) means the
  // page's own content-security-policy can never block it.
  async function decodeImage(b64) {
    const bin = atob(String(b64 || '')), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return createImageBitmap(new Blob([bytes], { type: 'image/jpeg' }));
  }

  AM.Scenes = { mount, preview, decodeImage, kinds: Object.keys(MAKERS), helpers: { hexRgb, rgbHex, luma, darken, reactiveColours, MAX_LUMA, clamp } };
})();
