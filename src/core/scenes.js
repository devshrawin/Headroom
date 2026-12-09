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

  // ---- night skies: aurora, snow ----
  // A soft round sprite (white, fading to nothing): stars' halos, snow, bokeh. Tinted by the picture it is drawn into, not by itself.
  let softSprite = null;
  const soft = () => softSprite || (softSprite = (() => {
    const cv = makeCanvas(64, 64), g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.6)'); gr.addColorStop(0.65, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return cv;
  })());
  // A ridge of dark hills along the bottom (a transparent canvas, drawn over the sky). `trees` adds pines along it.
  const bakeRidge = (w, h, frac, seed, col, trees) => {
    const rw = clamp(Math.round(w * 0.6), 160, 900), rh = Math.max(24, Math.round(rw * h / w * frac)), cv = makeCanvas(rw, rh), g = cv.getContext('2d');
    const r = rng(seed + 5);
    const top = (x) => rh * 0.6 + rh * 0.13 * (fbm(x * 0.01 + seed, 2.7, 4) - 0.5) * 2 + rh * 0.02 * (vnoise(x * 0.5 + seed, 1.1) - 0.5);
    g.fillStyle = rgba(col, 1);
    for (let x = 0; x < rw; x++) { const y = top(x); g.fillRect(x, y, 1, rh - y); }
    if (trees) {
      const s = rh / 44;
      for (let x = 0; x < rw; x += 2 + r() * 5 * s) {
        const y = top(x) + 2 * s, th = (5 + r() * 9) * s, wd = th * (0.26 + r() * 0.1);
        g.beginPath();
        for (let k = 0; k < 3; k++) { const y0 = y - th + k * th * 0.28, w2 = wd * (0.55 + k * 0.3); g.moveTo(x, y0 - th * 0.2); g.lineTo(x - w2, y0 + th * 0.38); g.lineTo(x + w2, y0 + th * 0.38); }
        g.closePath(); g.fill();
      }
    }
    return cv;
  };

  // Aurora: tall curtains made of thin vertical rays. Each ray is a column of light that is sharp and bright at its lower edge and fades out upward,
  // green low and violet high; the rays shimmer and sway on their own, and the curtain folds slowly. Over a starry sky and a black ridge.
  const AURORA = [[[60, 235, 140], [90, 120, 235]], [[50, 215, 190], [160, 90, 230]], [[120, 240, 170], [230, 100, 190]]];
  const bakeAuroraRay = (lo, hi, sh) => {
    const cv = makeCanvas(1, sh), g = cv.getContext('2d'), gr = g.createLinearGradient(0, 0, 0, sh);
    const a = darken(hi, 0.5), b = darken(lo, 0.55);
    gr.addColorStop(0, rgba(a, 0)); gr.addColorStop(0.5, rgba(mix3(a, b, 0.5), 0.14)); gr.addColorStop(0.82, rgba(b, 0.55)); gr.addColorStop(0.93, rgba(mix3(b, [200, 255, 220], 0.35), 0.95)); gr.addColorStop(1, rgba(b, 0));
    g.fillStyle = gr; g.fillRect(0, 0, 1, sh);
    return cv;
  };
  const aurora = () => {
    let rays = null, key = '', list = null, ridge = null;
    return (ctx, w, h, t) => {
      const sh = Math.max(16, Math.round(h * 0.62));
      if (key !== w + 'x' + h) {
        key = w + 'x' + h; list = makeStars(w, h, clamp(Math.round(w * h / 5000), 40, 200), 11);
        rays = AURORA.map(([lo, hi]) => bakeAuroraRay(lo, hi, sh)); ridge = bakeRidge(w, h, 0.3, 33, [3, 5, 9], true);
      }
      vgrad(ctx, w, h, [[0, '#01040c'], [0.55, '#06102a'], [1, '#0d1a2c']]);
      drawStarList(ctx, w, h, t, list, 0.7);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const sp = 1 + i * 0.28;
        for (let x = 0; x < w; x += 1) {
          const u = x / w;
          const fold = Math.sin(u * 4.2 + t * 0.12 * sp + i * 2.1) * h * 0.09 + Math.sin(u * 9.5 - t * 0.17 * sp + i) * h * 0.035;
          const ray = vnoise(x * (0.06 + i * 0.01) + i * 31, t * 0.5 * sp + i), shim = vnoise(x * 0.17 + i * 7, t * 1.6 + i * 3);
          const hgt = sh * (0.82 + 0.28 * ray), y = h * (0.24 + 0.12 * i) + fold - hgt * 0.68;
          ctx.globalAlpha = clamp(0.5 + 0.55 * Math.sin(u * 6.5 + t * 0.35 * sp + i * 1.7), 0.06, 1) * (0.34 + 0.5 * shim) * (0.4 + 0.75 * ray);
          ctx.drawImage(rays[i], 0, 0, 1, sh, x, y, 1, hgt);
        }
      }
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(ridge, 0, h - h * 0.3, w, h * 0.3);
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

  // Rain: a heavy, overcast evening. Slow cloud sheets under a hazy treeline and a wet dark ground; rain falls in three depths (fine and faint far
  // away, long and bright up close) in gusts that change its slant and weight, with rings on the ground. Clouds, land and mist are made once per size.
  const bakeRainClouds = () => {
    const cw = 192, ch = 80, cv = makeCanvas(cw, ch), g = cv.getContext('2d'), img = g.createImageData(cw, ch), d = img.data;
    for (let j = 0; j < ch; j++) {
      const v = j / ch;
      for (let i = 0; i < cw; i++) {
        const n = fbm((i / cw) * 5, v * 2.4, 5, 5), c = smooth((n - 0.32) / 0.5), o = (j * cw + i) * 4;
        const base = [lerp(12, 46, v), lerp(17, 56, v), lerp(25, 68, v)], k = 0.6 + 0.75 * c * (0.5 + 0.5 * v);
        d[o] = base[0] * k; d[o + 1] = base[1] * k; d[o + 2] = base[2] * k; d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return cv;
  };
  const bakeRainLand = (w, h) => {
    const rw = clamp(Math.round(w * 0.5), 120, 480), rh = Math.max(40, Math.round(rw * h / w)), cv = makeCanvas(rw, rh), g = cv.getContext('2d');
    const top = rh * 0.5; // the land fills the lower half
    const ridge = (x, base, amp, f, rough, seed) => base + amp * (fbm(x * f + seed, 3.3, 3) - 0.5) * 2 + rough * (vnoise(x * 0.9 + seed, 1.7) - 0.5);
    // distant hills in mist, then a nearer treeline, then wet ground
    const layers = [[0.1, 8, 0.014, 0.4, 5, [30, 39, 51]], [0.28, 11, 0.02, 1.6, 17, [20, 27, 36]], [0.46, 8, 0.03, 3.4, 29, [11, 15, 21]]];
    for (const [off, amp, f, rough, seed, c] of layers) {
      for (let x = 0; x < rw; x++) {
        const y = top + rh * off * 0.55 + ridge(x, 0, amp, f, rough, seed);
        const gr = g.createLinearGradient(0, y, 0, y + rh * 0.4);
        gr.addColorStop(0, rgba(c, 1)); gr.addColorStop(1, rgba(c.map((v) => v * 0.7), 1));
        g.fillStyle = gr; g.fillRect(x, y, 1, rh - y);
      }
      const mist = g.createLinearGradient(0, top + rh * off * 0.55 - 6, 0, top + rh * off * 0.55 + rh * 0.22);
      mist.addColorStop(0, 'rgba(90,108,126,0)'); mist.addColorStop(0.5, 'rgba(90,108,126,' + (0.42 - off * 0.5).toFixed(3) + ')'); mist.addColorStop(1, 'rgba(90,108,126,0)');
      g.fillStyle = mist; g.fillRect(0, top + rh * off * 0.55 - 6, rw, rh * 0.3);
    }
    const ground = g.createLinearGradient(0, rh * 0.84, 0, rh); // wet ground: a faint sheen of the sky near the horizon, dark in front
    ground.addColorStop(0, 'rgba(60,74,90,0.18)'); ground.addColorStop(1, 'rgba(6,8,12,0.85)');
    g.fillStyle = ground; g.fillRect(0, rh * 0.84, rw, rh * 0.16);
    return cv;
  };
  const bakeRainSheet = () => {
    const n = 256, cv = makeCanvas(n, n), g = cv.getContext('2d'), r = rng(9);
    g.lineCap = 'round';
    for (let i = 0; i < 260; i++) {
      const x = r() * n, y = r() * n, l = 10 + r() * 40; g.strokeStyle = 'rgba(200,215,235,' + (0.04 + r() * 0.1).toFixed(3) + ')'; g.lineWidth = 0.7 + r() * 0.8;
      for (const o of [-n, 0, n]) { g.beginPath(); g.moveTo(x, y + o); g.lineTo(x, y + o + l); g.stroke(); }
    }
    return cv;
  };
  const rain = () => {
    let key = '', clouds = null, land = null, drops = null, rings = null, sheet = null;
    return (ctx, w, h, t) => {
      if (!clouds) clouds = bakeRainClouds();
      if (key !== w + 'x' + h) {
        key = w + 'x' + h;
        land = bakeRainLand(w, h);
        const r = rng(3), sc = h / 450, n = clamp(Math.round(w * h / 1000), 140, 1000);
        drops = Array.from({ length: n }, () => { const z = Math.pow(r(), 1.5); return { x: r(), y: r(), z, len: (6 + z * 46) * sc * (0.7 + r() * 0.6), v: h * (0.9 + z * 1.7) * (0.85 + r() * 0.3), bin: Math.min(3, Math.floor(z * 4)) }; });
        rings = Array.from({ length: clamp(Math.round(w / 11), 18, 80) }, () => ({ x: r(), y: 0.8 + r() * 0.2, ph: r(), sp: 0.9 + r() * 0.9, rr: (2 + r() * 6) * sc }));
      }
      const sc = h / 450, gust = 0.09 + 0.05 * Math.sin(t * 0.21) + 0.02 * Math.sin(t * 0.93), weight = 0.78 + 0.22 * Math.sin(t * 0.13 + 1);
      // two cloud sheets drifting at different speeds
      const sky = h;
      ctx.imageSmoothingEnabled = true;
      for (let i = 0; i < 2; i++) {
        const off = (t * (i ? 9 : 4) * sc) % w; ctx.globalAlpha = i ? 0.55 : 1;
        ctx.drawImage(clouds, -off, 0, w, sky); ctx.drawImage(clouds, w - off, 0, w, sky);
      }
      ctx.globalAlpha = 1;
      // distant sheet lightning: now and then the cloud lights up from within for a moment
      const ls = Math.floor(t / 13), lr = hash1(ls * 3 + 1);
      if (lr < 0.55) {
        const lt = t - ls * 13 - (lr / 0.55) * 9;
        if (lt > 0 && lt < 1.2) {
          const e = Math.exp(-lt * 4.5) * (0.65 + 0.35 * Math.sin(lt * 40)), lx = w * (0.2 + 0.6 * hash1(ls + 7)), lg = ctx.createRadialGradient(lx, h * 0.25, 0, lx, h * 0.25, w * 0.6);
          lg.addColorStop(0, 'rgba(165,185,225,' + (0.3 * e).toFixed(3) + ')'); lg.addColorStop(1, 'rgba(165,185,225,0)');
          ctx.fillStyle = lg; ctx.fillRect(0, 0, w, h * 0.75);
        }
      }
      ctx.drawImage(land, 0, h * 0.34, w, h * 0.66); // the land begins low enough that the clouds reach down behind the hills
      // far rain as two drifting sheets of fine streaks (a haze of rain behind the single drops)
      if (!sheet) sheet = ctx.createPattern(bakeRainSheet(), 'repeat');
      for (const [k, sp, al] of [[1, 1.2, 0.55], [1.9, 2, 0.7]]) {
        ctx.save(); ctx.globalAlpha = al * weight; ctx.translate(0, (t * h * sp * 0.9) % (256 * k)); ctx.transform(1, 0, -gust, 1, 0, 0); ctx.scale(k, k);
        ctx.fillStyle = sheet; ctx.fillRect(-w * 2, -h * 2, w * 5, h * 5); ctx.restore();
      }
      // the rain, in four depth bins: one stroke per bin keeps it cheap
      const ALPHA = [0.07, 0.12, 0.2, 0.3], WIDTH = [1, 1, 1.3, 1.7];
      for (let bin = 0; bin < 4; bin++) {
        ctx.strokeStyle = 'rgba(190,206,226,' + (ALPHA[bin] * weight).toFixed(3) + ')'; ctx.lineWidth = Math.max(1, WIDTH[bin] * sc);
        ctx.beginPath();
        for (const d of drops) {
          if (d.bin !== bin) continue;
          const span = h + d.len, y = ((d.y * span + t * d.v) % span) - d.len, x = d.x * (w + h * gust) - y * gust;
          ctx.moveTo(x, y); ctx.lineTo(x - d.len * gust, y + d.len);
        }
        ctx.stroke();
      }
      // rings where the near rain lands
      ctx.lineWidth = Math.max(1, sc * 0.9);
      for (const q of rings) {
        const p = (t * q.sp + q.ph) % 1, rr = q.rr * (0.3 + p * 1.5) * (0.5 + (q.y - 0.8) * 5);
        ctx.strokeStyle = 'rgba(190,206,226,' + ((1 - p) * 0.2 * weight).toFixed(3) + ')';
        ctx.beginPath(); ctx.ellipse(q.x * w, q.y * h, rr, rr * 0.28, 0, 0, 6.2832); ctx.stroke();
      }
      // low mist drifting over the ground
      const mist = ctx.createLinearGradient(0, h * 0.6, 0, h);
      mist.addColorStop(0, 'rgba(110,130,150,0)'); mist.addColorStop(1, 'rgba(110,130,150,' + (0.1 + 0.04 * Math.sin(t * 0.17)).toFixed(3) + ')');
      ctx.fillStyle = mist; ctx.fillRect(0, h * 0.6, w, h * 0.4);
      vignette(ctx, w, h, 0.4);
    };
  };

  // Snow: a still, heavy winter night. Slow moonlit cloud under a ridge of pines and a pale snow field; the flakes fall in depth: far ones are tiny and
  // sharp, middle ones soft, and a few huge out-of-focus ones drift close to the lens. A gentle wind carries them sideways in gusts.
  const bakeSnowSky = () => {
    const cw = 160, ch = 70, cv = makeCanvas(cw, ch), g = cv.getContext('2d'), img = g.createImageData(cw, ch), d = img.data;
    for (let j = 0; j < ch; j++) {
      const v = j / ch;
      for (let i = 0; i < cw; i++) {
        const n = fbm((i / cw) * 4, v * 2.2, 5, 4), c = smooth((n - 0.3) / 0.5), o = (j * cw + i) * 4;
        const base = [lerp(10, 40, v), lerp(17, 54, v), lerp(33, 78, v)], k = 0.7 + 0.55 * c;
        d[o] = base[0] * k; d[o + 1] = base[1] * k; d[o + 2] = base[2] * k; d[o + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
    return cv;
  };
  const bakeSnowLand = (w, h) => {
    const rw = clamp(Math.round(w * 0.6), 160, 900), rh = Math.max(40, Math.round(rw * h / w)), cv = makeCanvas(rw, rh), g = cv.getContext('2d');
    const r = rng(41), top = rh * 0.56, s = rh / 100;
    const hill = (x, off, amp, f, seed) => top + rh * off + amp * (fbm(x * f + seed, 2.9, 3) - 0.5) * 2;
    // far hills in mist, then a pine ridge, then the snow field in front
    for (const [off, amp, f, seed, col, mist] of [[0.0, 7, 0.011, 3, [38, 52, 76], 0.3], [0.1, 9, 0.016, 12, [24, 34, 52], 0.22]]) {
      for (let x = 0; x < rw; x++) { const y = hill(x, off, amp * s, f, seed), gr = g.createLinearGradient(0, y, 0, y + rh * 0.3); gr.addColorStop(0, rgba(col, 1)); gr.addColorStop(1, rgba(col.map((v) => v * 0.75), 1)); g.fillStyle = gr; g.fillRect(x, y, 1, rh - y); }
      const m = g.createLinearGradient(0, top + rh * off - 6 * s, 0, top + rh * off + 16 * s);
      m.addColorStop(0, 'rgba(120,140,170,0)'); m.addColorStop(0.5, 'rgba(120,140,170,' + mist + ')'); m.addColorStop(1, 'rgba(120,140,170,0)');
      g.fillStyle = m; g.fillRect(0, top + rh * off - 6 * s, rw, 22 * s);
    }
    g.fillStyle = 'rgb(9,14,24)';
    for (let x = 0; x < rw; x += 1.5 + r() * 4 * s) {
      const y = hill(x, 0.19, 6 * s, 0.02, 20) + 2 * s, th = (7 + r() * 16) * s, wd = th * (0.27 + r() * 0.08);
      g.beginPath();
      for (let k = 0; k < 4; k++) { const y0 = y - th + k * th * 0.24, w2 = wd * (0.4 + k * 0.27); g.moveTo(x, y0 - th * 0.16); g.lineTo(x - w2, y0 + th * 0.3); g.lineTo(x + w2, y0 + th * 0.3); }
      g.closePath(); g.fill();
    }
    for (let x = 0; x < rw; x++) { // the field: pale blue-white snow, lit from above, drifts shaping its edge
      const y = hill(x, 0.3, 5 * s, 0.014, 40), gr = g.createLinearGradient(0, y, 0, rh);
      gr.addColorStop(0, 'rgb(78,96,126)'); gr.addColorStop(0.35, 'rgb(52,66,92)'); gr.addColorStop(1, 'rgb(20,28,44)');
      g.fillStyle = gr; g.fillRect(x, y, 1, rh - y);
    }
    return cv;
  };
  const snow = () => {
    let key = '', sky = null, land = null, flakes = null;
    return (ctx, w, h, t) => {
      if (!sky) sky = bakeSnowSky();
      if (key !== w + 'x' + h) {
        key = w + 'x' + h; land = bakeSnowLand(w, h);
        const r = rng(5), n = clamp(Math.round(w * h / 1700), 120, 640);
        flakes = Array.from({ length: n }, () => {
          const z = Math.pow(r(), 1.6), blur = z > 0.9;
          return { x: r(), y: r(), z, blur, d: blur ? 20 + r() * 26 : 2.6 + z * 10 * (0.7 + r() * 0.6), a: blur ? 0.07 + r() * 0.06 : 0.3 + 0.55 * (0.4 + z * 0.6), v: 16 + z * 80, amp: 6 + r() * 22, ph: r() * 6.28, f: 0.35 + r() * 0.8 };
        });
      }
      const sc = h / 450, spr = soft();
      ctx.imageSmoothingEnabled = true;
      for (let i = 0; i < 2; i++) { const off = (t * (i ? 6 : 2.5) * sc) % w; ctx.globalAlpha = i ? 0.5 : 1; ctx.drawImage(sky, -off, 0, w, h * 0.75); ctx.drawImage(sky, w - off, 0, w, h * 0.75); }
      ctx.globalAlpha = 1;
      const moon = ctx.createRadialGradient(w * 0.72, h * 0.2, 0, w * 0.72, h * 0.2, h * 0.5); // the moon behind the cloud
      moon.addColorStop(0, 'rgba(150,170,205,0.2)'); moon.addColorStop(1, 'rgba(150,170,205,0)');
      ctx.fillStyle = moon; ctx.fillRect(0, 0, w, h);
      ctx.drawImage(land, 0, h * 0.28, w, h * 0.72);
      // One wind, always blowing the same way (left to right), gusting between a breeze and a steady push. The distance a flake has blown is the
      // integral of that speed, so a gust changes how fast it drifts and never makes it jump.
      const m = 60 * sc, blown = 16 * t + 14 * (0.6 * (1 - Math.cos(t * 0.17)) / 0.17 + 0.25 * (1 - Math.cos(t * 0.53)) / 0.53);
      for (const f of flakes) {
        const d = f.d * sc, span = h + d * 2, y = ((f.y * span + t * f.v * sc) % span) - d, drift = blown * sc * (0.3 + f.z);
        let x = ((f.x * w + drift + Math.sin(t * f.f + f.ph) * f.amp * sc + m) % (w + 2 * m) + w + 2 * m) % (w + 2 * m) - m;
        ctx.globalAlpha = f.a * (f.blur ? 1 : 0.55 + 0.45 * Math.sin(t * 1.7 + f.ph * 3) * 0.3 + 0.35);
        ctx.drawImage(spr, x - d / 2, y - d / 2, d, d);
      }
      ctx.globalAlpha = 1;
      const mist = ctx.createLinearGradient(0, h * 0.7, 0, h); // low snow haze
      mist.addColorStop(0, 'rgba(150,170,200,0)'); mist.addColorStop(1, 'rgba(150,170,200,' + (0.1 + 0.03 * Math.sin(t * 0.2)).toFixed(3) + ')');
      ctx.fillStyle = mist; ctx.fillRect(0, h * 0.7, w, h * 0.3);
      vignette(ctx, w, h, 0.4);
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

  // ---- value noise, for the realistic pictures (the desert and the rain) ----
  // A fixed table of random numbers, smoothly interpolated. `px` makes it repeat every px cells across (so a cloud sheet can scroll without a seam).
  const NOISE = (() => { const r = rng(1234), a = new Float32Array(65536); for (let i = 0; i < a.length; i++) a[i] = r(); return a; })();
  const vnoise = (x, y, px) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const x0 = px ? ((xi % px) + px) % px : xi & 255, x1 = px ? (((xi + 1) % px) + px) % px : (xi + 1) & 255, y0 = yi & 255, y1 = (yi + 1) & 255;
    const a = NOISE[y0 * 256 + x0], b = NOISE[y0 * 256 + x1], c = NOISE[y1 * 256 + x0], d = NOISE[y1 * 256 + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
  const fbm = (x, y, oct, px) => {
    let s = 0, a = 0.5, n = 0;
    for (let i = 0; i < oct; i++) { s += a * vnoise(x, y, px); n += a; x *= 2; y = y * 2 + 7.3; a *= 0.5; if (px) px *= 2; }
    return s / n;
  };
  const makeCanvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; };

  // ---- the desert: a real height field of dunes, ray-marched once into a small picture and then slowly panned, with sand blowing over it ----
  // The ground is a sum of asymmetric waves (a gentle windward side and a steep lee side) bent by noise, so the crests are sinuous and uneven.
  // Each pixel is lit by a low sun with soft shadows, hazed by distance and given fine ripples. The picture is made once per size (a fraction of a
  // second), so a frame afterwards is just a scaled copy plus a few moving layers. Three looks share it: dusk, sandstorm and mono (a black sun).
  // Everything is kept dark (the brightest part is pulled down), so white text stays readable.
  const DESERT_LOOKS = {
    dusk: { albedo: [0.8, 0.55, 0.34], sun: [1.0, 0.62, 0.3], sunK: 2.1, amb: [0.26, 0.15, 0.14], haze: [0.5, 0.26, 0.12], zen: [0.04, 0.025, 0.06], fog: 0.012, glow: 1, dust: [150, 96, 52], dustK: 0.1, grit: 0, mono: false },
    storm: { albedo: [0.8, 0.55, 0.34], sun: [0.95, 0.66, 0.4], sunK: 0.7, amb: [0.36, 0.25, 0.18], haze: [0.43, 0.29, 0.17], zen: [0.2, 0.14, 0.1], fog: 0.05, glow: 0.35, dust: [150, 108, 70], dustK: 0.34, grit: 1, mono: false },
    mono: { albedo: [0.8, 0.55, 0.34], sun: [1.0, 0.62, 0.3], sunK: 2.1, amb: [0.26, 0.15, 0.14], haze: [0.5, 0.26, 0.12], zen: [0.04, 0.025, 0.06], fog: 0.012, glow: 1.15, dust: [140, 140, 142], dustK: 0.1, grit: 0, mono: true },
  };
  const SUN_DIR = (() => { const x = 0.6, y = 0.09, z = 0.8, l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; })();
  const LIGHT = (() => { const x = 0.82, y = 0.12, z = 0.56, l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; })(); // the light on the ground comes from further round the side than the sun's disc, so slopes catch it
  const asym = (s) => Math.sin(s + 0.85 * Math.sin(s + 0.6)); // a wave with a steep side and a long slope
  const terrain = (x, z) => {
    const wa = (fbm(x * 0.018 + 3.1, z * 0.018 + 7.7, 2) - 0.5) * 7;
    const s1 = (x * 0.8 + z * 0.6) * 0.34 + wa * 1.1, s2 = (x * -0.35 + z * 0.94) * 0.72 + wa * 1.5 + 2;
    const amp = 0.55 + 0.9 * fbm(x * 0.012 + 11, z * 0.012 + 5, 2);
    return amp * (1.5 * asym(s1) + 0.5 * asym(s2)) + 0.1 * vnoise(x * 1.3, z * 1.3);
  };
  const CAM_Y = 2.7;
  // The picture is made a few rows at a time (job.run(budget in ms)), so a big one never freezes the page: a small one shows first, the sharp one replaces it.
  const bakeDesert = (P, rw, rh) => {
    const cv = makeCanvas(rw, rh), g = cv.getContext('2d'), img = g.createImageData(rw, rh), d = img.data;
    const L = LIGHT, S = SUN_DIR, asp = rw / rh;
    const job = { cv, rw, rh, j: 0, done: false, run(budget) {
    const t0 = performance.now();
    while (job.j < rh) {
      const j = job.j++;
      const v = (0.5 - (j + 0.5) / rh) * 2;
      for (let i = 0; i < rw; i++) {
        const u = (((i + 0.5) / rw) - 0.5) * 2 * asp;
        let dx = u * 0.55, dy = v * 0.55 - 0.09, dz = 1;
        const il = 1 / Math.hypot(dx, dy, dz); dx *= il; dy *= il; dz *= il;
        const cs = dx * S[0] + dy * S[1] + dz * S[2];
        let r, gg, b, hit = false, t = 0, px = 0, py = 0, pz = 0;
        if (dy < 0.4) { // a ray that goes level, down or steeply up may meet the ground
          let prev = 0.5; t = 1;
          for (let n = 0; n < 140 && t < 300; n++) {
            py = CAM_Y + dy * t;
            if (dy > 0 && py > 4.2) break; // above every dune and still rising
            const gap = py - terrain(dx * t, dz * t);
            if (gap < 0) { // crossed the ground: settle between the last two steps
              let lo = prev, hi = t;
              for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (CAM_Y + dy * m - terrain(dx * m, dz * m) < 0) hi = m; else lo = m; }
              t = (lo + hi) / 2; px = dx * t; py = CAM_Y + dy * t; pz = dz * t; hit = true; break;
            }
            prev = t; t += Math.max(0.1 + t * 0.012, Math.min(8, gap * 0.5)); // far away a step is a share of the distance, so a grazing ray reaches the horizon instead of running out of steps
          }
        }
        if (hit) {
          const e = 0.1 + t * 0.003, h0 = terrain(px, pz);
          let hx = (terrain(px + e, pz) - h0) / e, hz = (terrain(px, pz + e) - h0) / e;
          const rp = (px * 0.55 + pz * 0.83) * 3.4 + fbm(px * 0.1, pz * 0.1, 2) * 9, ra = 0.05 * Math.exp(-t / 55) * Math.cos(rp); // fine ripples, fading with distance
          hx += ra * 0.55 * 3.4; hz += ra * 0.83 * 3.4;
          const nl = 1 / Math.hypot(hx, 1, hz), nx = -hx * nl, ny = nl, nz = -hz * nl;
          let sh = 1, mn = 1;
          for (let k = 0, s = 0.3; k < 12; k++, s += 0.3 + s * 0.28) {
            const qy = py + L[1] * s + 0.03, gap = qy - terrain(px + L[0] * s, pz + L[2] * s), m = gap / (0.14 * s + 0.06);
            if (m < mn) mn = m;
          }
          sh = 0.22 + 0.78 * Math.max(0, Math.min(1, mn)); // shadows keep a little light so the shape of the ground still shows
          const diff = Math.max(0, nx * L[0] + ny * L[1] + nz * L[2]) * sh, up = 0.5 + 0.5 * ny;
          const grain = 0.88 + 0.24 * vnoise(px * 2.6, pz * 2.6) * Math.exp(-t / 70); // grains of sand: fine texture, fading with distance
          r = P.albedo[0] * grain * (P.sun[0] * P.sunK * diff + P.amb[0] * up); gg = P.albedo[1] * grain * (P.sun[1] * P.sunK * diff + P.amb[1] * up); b = P.albedo[2] * grain * (P.sun[2] * P.sunK * diff + P.amb[2] * up);
          const fog = 1 - Math.exp(-t * P.fog), glow = P.glow * (0.5 * Math.exp(-(1 - cs) * 14) + 0.1);
          r += (P.haze[0] + glow * 0.9 - r) * fog; gg += (P.haze[1] + glow * 0.5 - gg) * fog; b += (P.haze[2] + glow * 0.22 - b) * fog;
        } else { // the sky: dark overhead, a warm haze at the horizon, a wide dim sun
          const k = Math.pow(Math.max(0, 1 - Math.max(dy, 0) * 3.2), 2.2), glow = P.glow * (1.0 * Math.exp(-(1 - cs) * 70) + 0.28 * Math.exp(-(1 - cs) * 9));
          r = P.zen[0] + (P.haze[0] - P.zen[0]) * k + glow * 1.0; gg = P.zen[1] + (P.haze[1] - P.zen[1]) * k + glow * 0.58; b = P.zen[2] + (P.haze[2] - P.zen[2]) * k + glow * 0.26;
          if (cs > 0.9984) { const e = Math.min(1, (cs - 0.9984) / 0.0004); if (P.mono) { r *= 1 - e; gg *= 1 - e; b *= 1 - e; } else { r += 0.35 * e; gg += 0.22 * e; b += 0.1 * e; } } // the sun's disc (black in the mono look)
        }
        // keep it dark: anything brighter than about .36 is folded down, so white text is always readable
        let lum = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
        if (lum > 0.34) { const f = (0.34 + (lum - 0.34) * 0.25) / lum; r *= f; gg *= f; b *= f; lum *= f; }
        if (P.mono) { r = gg = b = lum; }
        const o = (j * rw + i) * 4;
        d[o] = Math.max(0, Math.min(255, r * 255)); d[o + 1] = Math.max(0, Math.min(255, gg * 255)); d[o + 2] = Math.max(0, Math.min(255, b * 255)); d[o + 3] = 255;
      }
      if (performance.now() - t0 > budget) break;
    }
    if (job.j >= rh && !job.done) { g.putImageData(img, 0, 0); job.done = true; }
    } };
    return job;
  };
  // a soft, seamless dust sheet that scrolls across: dust blown over the dunes
  const bakeDust = (P) => {
    const cw = 160, ch = 64, cv = makeCanvas(cw, ch), g = cv.getContext('2d'), img = g.createImageData(cw, ch), d = img.data;
    for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
      const n = fbm((i / cw) * 4, (j / ch) * 1.6, 4, 4), a = Math.max(0, Math.min(1, (n - 0.38) / 0.4)), o = (j * cw + i) * 4;
      d[o] = P.dust[0]; d[o + 1] = P.dust[1]; d[o + 2] = P.dust[2]; d[o + 3] = Math.round(a * a * (3 - 2 * a) * Math.sin(Math.PI * (j + 0.5) / ch) * 255);
    }
    g.putImageData(img, 0, 0);
    return cv;
  };
  // ---- the desert on the graphics card: the same dunes, ray-marched per pixel at the screen's own resolution ----
  // The ground is drawn once per size into a texture (a fraction of a second on a GPU); every frame after that only pans it and lays the dust over.
  // Small canvases (the previews in Settings) and any machine without WebGL use the CPU picture above instead.
  const GL_VERT = 'attribute vec2 a; varying vec2 v; void main(){ v = a * 0.5 + 0.5; gl_Position = vec4(a, 0.0, 1.0); }';
  const GL_NOISE = `
    float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm2(vec2 p){ return (vnoise(p) * 0.5 + vnoise(p * 2.0 + 7.3) * 0.25) / 0.75; }
    float fbm4(vec2 p){ float s = 0.0, a = 0.5, n = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); n += a; p = p * 2.0 + 7.3; a *= 0.5; } return s / n; }`;
  const GL_GROUND = `
    precision highp float;
    varying vec2 v;
    uniform vec2 uRes;
    uniform vec3 uAlbedo, uSun, uAmb, uHaze, uZen;
    uniform float uSunK, uFog, uGlow, uMono;
    ${GL_NOISE}
    float asym(float s){ return sin(s + 0.85 * sin(s + 0.6)); }
    float terrain(vec2 p){
      float wa = (fbm2(p * 0.018 + vec2(3.1, 7.7)) - 0.5) * 7.0;
      float s1 = dot(p, vec2(0.8, 0.6)) * 0.34 + wa * 1.1, s2 = dot(p, vec2(-0.35, 0.94)) * 0.72 + wa * 1.5 + 2.0;
      float amp = 0.55 + 0.9 * fbm2(p * 0.012 + vec2(11.0, 5.0));
      return amp * (1.5 * asym(s1) + 0.5 * asym(s2)) + 0.1 * vnoise(p * 1.3);
    }
    const float CAM = 2.7;
    void main(){
      vec3 L = normalize(vec3(0.82, 0.12, 0.56)), S = normalize(vec3(0.6, 0.09, 0.8));
      float asp = uRes.x / uRes.y;
      vec3 d = normalize(vec3((v.x - 0.5) * 2.0 * asp * 0.55, (v.y - 0.5) * 2.0 * 0.55 - 0.09, 1.0));
      float cs = dot(d, S);
      vec3 col;
      bool hit = false; float t = 1.0, prev = 0.5; vec3 p = vec3(0.0);
      if (d.y < 0.4) {
        for (int n = 0; n < 150; n++) {
          if (t >= 300.0) break;
          float py = CAM + d.y * t;
          if (d.y > 0.0 && py > 4.2) break;
          float gap = py - terrain(d.xz * t);
          if (gap < 0.0) {
            float lo = prev, hi = t;
            for (int k = 0; k < 7; k++) { float m = (lo + hi) * 0.5; if (CAM + d.y * m - terrain(d.xz * m) < 0.0) hi = m; else lo = m; }
            t = (lo + hi) * 0.5; p = vec3(d.x * t, CAM + d.y * t, d.z * t); hit = true; break;
          }
          prev = t; t += max(0.1 + t * 0.012, min(8.0, gap * 0.5));
        }
      }
      if (hit) {
        float e = 0.08 + t * 0.002, h0 = terrain(p.xz);
        float hx = (terrain(p.xz + vec2(e, 0.0)) - h0) / e, hz = (terrain(p.xz + vec2(0.0, e)) - h0) / e;
        float rp = dot(p.xz, vec2(0.55, 0.83)) * 3.4 + fbm2(p.xz * 0.1) * 9.0, ra = 0.05 * exp(-t / 55.0) * cos(rp);
        hx += ra * 0.55 * 3.4; hz += ra * 0.83 * 3.4;
        vec3 n = normalize(vec3(-hx, 1.0, -hz));
        float mn = 1.0, s = 0.3;
        for (int k = 0; k < 14; k++) {
          float gap = (p.y + L.y * s + 0.03) - terrain(p.xz + L.xz * s);
          mn = min(mn, gap / (0.14 * s + 0.06)); s += 0.3 + s * 0.28;
        }
        float sh = 0.22 + 0.78 * clamp(mn, 0.0, 1.0);
        float diff = max(0.0, dot(n, L)) * sh, up = 0.5 + 0.5 * n.y;
        float grain = 0.88 + 0.24 * vnoise(p.xz * 2.6) * exp(-t / 70.0) + 0.1 * (vnoise(p.xz * 21.0) - 0.5) * exp(-t / 28.0); // grains of sand
        col = uAlbedo * grain * (uSun * uSunK * diff + uAmb * up);
        float fog = 1.0 - exp(-t * uFog), glow = uGlow * (0.5 * exp(-(1.0 - cs) * 14.0) + 0.1);
        col += (uHaze + glow * vec3(0.9, 0.5, 0.22) - col) * fog;
      } else {
        float k = pow(max(0.0, 1.0 - max(d.y, 0.0) * 3.2), 2.2), glow = uGlow * (1.0 * exp(-(1.0 - cs) * 70.0) + 0.28 * exp(-(1.0 - cs) * 9.0));
        col = uZen + (uHaze - uZen) * k + glow * vec3(1.0, 0.58, 0.26);
        float disc = 1.0 - smoothstep(0.058, 0.0605, length(d.xy / d.z - S.xy / S.z)); // a round disc on screen
        if (uMono > 0.5) col *= 1.0 - disc; else col += vec3(0.35, 0.22, 0.1) * disc;
      }
      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
      if (lum > 0.34) { float f = (0.34 + (lum - 0.34) * 0.25) / lum; col *= f; lum *= f; }
      if (uMono > 0.5) col = vec3(lum);
      col += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // dither: no banding in the slow gradients
      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }`;
  const GL_COMPOSE = `
    precision highp float;
    varying vec2 v;
    uniform sampler2D uTex;
    uniform float uT, uSt, uDustK;
    uniform vec3 uDust;
    ${GL_NOISE}
    void main(){
      float sc = 1.07 + 0.03 * sin(uT * 0.045);
      vec2 q = (v - 0.5) / sc + 0.5 + vec2(0.014 * sin(uT * 0.031), 0.008 * cos(uT * 0.037)) / sc;
      vec3 c = texture2D(uTex, q).rgb;
      for (int i = 0; i < 2; i++) { // two dust sheets drifting at different speeds
        float fi = float(i), sp = (0.035 + 0.035 * fi) * (1.0 + uSt);
        float cy = 0.37 - 0.1 * fi, hh = 0.26 + 0.02 * fi;
        float mask = sin(3.14159 * clamp((v.y - (cy - hh)) / (2.0 * hh), 0.0, 1.0));
        float n = fbm4(vec2(v.x * 4.0 * (1.0 + 0.3 * fi) + uT * sp * 4.0, v.y * 1.6 * (1.0 + fi * 0.5) + 3.0 * fi));
        float a = smoothstep(0.38, 0.78, n) * mask * clamp(uDustK * (0.6 + uSt * (0.9 + 0.4 * fi)), 0.0, 0.8) * (1.0 - 0.2 * fi);
        c = mix(c, uDust, a);
      }
      gl_FragColor = vec4(c, 1.0);
    }`;
  const makeDesertGL = (P) => {
    const cv = makeCanvas(2, 2);
    const gl = cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: 'low-power' });
    if (!gl) throw new Error('no webgl');
    const G = { cv, lost: false };
    cv.addEventListener('webglcontextlost', (e) => { G.lost = true; if (e.preventDefault) e.preventDefault(); });
    const compile = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error('shader: ' + gl.getShaderInfoLog(s)); return s; };
    const program = (fs) => {
      const pr = gl.createProgram(); gl.attachShader(pr, compile(gl.VERTEX_SHADER, GL_VERT)); gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, fs));
      gl.bindAttribLocation(pr, 0, 'a'); gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error('link');
      return pr;
    };
    const ground = program(GL_GROUND), compose = program(GL_COMPOSE);
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // one triangle that covers the screen
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const u = (pr, n) => gl.getUniformLocation(pr, n);
    let tex = null, fbo = null, W = 0, H = 0;
    G.render = (w, h, t, st) => {
      if (w !== W || h !== H) {
        W = w; H = h; cv.width = w; cv.height = h;
        if (tex) { gl.deleteTexture(tex); gl.deleteFramebuffer(fbo); }
        tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        for (const [k, val] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, val);
        fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
        gl.viewport(0, 0, w, h); gl.useProgram(ground);
        gl.uniform2f(u(ground, 'uRes'), w, h);
        gl.uniform3fv(u(ground, 'uAlbedo'), P.albedo); gl.uniform3fv(u(ground, 'uSun'), P.sun); gl.uniform3fv(u(ground, 'uAmb'), P.amb);
        gl.uniform3fv(u(ground, 'uHaze'), P.haze); gl.uniform3fv(u(ground, 'uZen'), P.zen);
        gl.uniform1f(u(ground, 'uSunK'), P.sunK); gl.uniform1f(u(ground, 'uFog'), P.fog); gl.uniform1f(u(ground, 'uGlow'), P.glow); gl.uniform1f(u(ground, 'uMono'), P.mono ? 1 : 0);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.useProgram(compose);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(u(compose, 'uTex'), 0);
      gl.uniform1f(u(compose, 'uT'), t); gl.uniform1f(u(compose, 'uSt'), st); gl.uniform1f(u(compose, 'uDustK'), P.dustK);
      gl.uniform3f(u(compose, 'uDust'), P.dust[0] / 255, P.dust[1] / 255, P.dust[2] / 255);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return cv;
    };
    G.destroy = () => { try { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } catch {} };
    return G;
  };
  const desert = (look) => {
    const P = DESERT_LOOKS[look];
    let key = '', lo = null, hi = null, dust = null, G = null, glOff = false;
    const fn = (ctx, w, h, t, env) => {
      if (!glOff && w * h >= 300000) { // a full-size background: draw it on the graphics card, at the screen's own resolution
        try {
          if (!G) G = makeDesertGL(P);
          if (G.lost) throw new Error('lost');
          const st0 = P.grit ? 0.55 + 0.35 * Math.sin(t * 0.22) : 0.12 + 0.05 * Math.sin(t * 0.3);
          ctx.drawImage(G.render(w, h, t, st0), 0, 0, w, h);
          vignette(ctx, w, h, 0.4);
          return;
        } catch (e) { glOff = true; try { console.warn('[Headroom] desert gl', e && e.message); } catch {} if (G) { G.destroy(); G = null; } } // no WebGL, or it failed: the picture below
      }
      const rw = clamp(Math.round(w * 0.58), 160, 840), rh = Math.max(54, Math.round(rw * h / w)), k = rw + 'x' + rh;
      if (key !== k) {
        key = k;
        const lw = clamp(Math.round(rw / 2), 96, rw), lh = Math.max(54, Math.round(lw * h / w));
        lo = bakeDesert(P, lw, lh); lo.run(Infinity);
        hi = lw * 1.3 < rw ? bakeDesert(P, rw, rh) : null;
      }
      if (hi && !hi.done) hi.run(env && env.still ? Infinity : 30); // about 30 ms of work a frame, for the second or two it takes; all at once when nothing is animating
      const bake = hi && hi.done ? hi.cv : lo.cv;
      if (!dust) dust = bakeDust(P);
      const st = P.grit ? 0.55 + 0.35 * Math.sin(t * 0.22) : 0.12 + 0.05 * Math.sin(t * 0.3); // how much dust is in the air: it comes and goes
      // a slow drift of the whole picture, so the dunes are never quite still
      const sc2 = 1.07 + 0.03 * Math.sin(t * 0.045), dw = w * sc2, dh = h * sc2;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(bake, (w - dw) / 2 + w * 0.014 * Math.sin(t * 0.031), (h - dh) / 2 + h * 0.008 * Math.cos(t * 0.037), dw, dh);
      // dust sheets
      for (let i = 0; i < 2; i++) {
        const sp = (i ? 0.07 : 0.035) * (1 + st), off = (t * sp * w) % w, y = h * (i ? 0.46 : 0.38), hh = h * (i ? 0.54 : 0.5);
        ctx.globalAlpha = clamp(P.dustK * (0.6 + st * (i ? 1.3 : 0.9)), 0, 0.8) * (i ? 0.8 : 1);
        ctx.drawImage(dust, -off, y, w, hh); ctx.drawImage(dust, w - off, y, w, hh);
      }
      ctx.globalAlpha = 1;
      vignette(ctx, w, h, 0.4);
    };
    fn.destroy = () => { if (G) { G.destroy(); G = null; } };
    return fn;
  };
  const desertDusk = () => desert('dusk'), sandstorm = () => desert('storm'), desertMono = () => desert('mono');

  const MAKERS = { aurora, stars, gradient, rain, snow, solid, image, reactive, time: timeOfDay, desert: desertDusk, sandstorm, desertmono: desertMono };
  // internal resolution as a share of the window: soft pictures need little, crisp particles more
  const SCALE = { aurora: 0.5, gradient: 0.22, reactive: 0.25, solid: 0.12, image: 0.9, stars: 0.7, rain: 0.7, snow: 0.7, time: 0.4, desert: 1, sandstorm: 1, desertmono: 1 };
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
    let speed = clamp(+opts.speed || 1, 0.25, 2); // Motion speed: the scene's clock runs at this multiple, so a change never makes the picture jump
    let W = 0, H = 0, raf = 0, last = 0, vt = 0, vLast = null, destroyed = false, drawn = false;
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
      vt += vLast == null ? 0 : clamp((now - vLast) / 1000, 0, 0.5) * speed; vLast = now; // a long pause (hidden tab) never jumps the scene
      try {
        draw(ctx, W, H, env.still ? 30 : vt, env);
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
        if (typeof o.speed === 'number' && isFinite(o.speed)) speed = clamp(o.speed, 0.25, 2);
        if (still() || !raf) render(performance.now());
      },
      destroy() {
        if (destroyed) return;
        destroyed = true; stop();
        if (draw.destroy) draw.destroy();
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
      destroy() { destroyed = true; if (draw.destroy) draw.destroy(); if (raf) win.cancelAnimationFrame(raf); if (io) io.disconnect(); doc.removeEventListener('visibilitychange', onVis); },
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
