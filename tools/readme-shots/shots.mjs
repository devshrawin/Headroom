// Makes the README screenshots with the REAL extension: it loads the unpacked extension into Playwright's Chromium, serves a neutral mock chat
// page in place of a supported host (so the real content script, bar, background and details panel run on it), seeds demo numbers, and
// captures the Settings pages with made-up demo history. No account, no real chat, no brand logo and none of your own data is ever on screen.
//   cd e2e && npm ci && cd .. && node tools/readme-shots/shots.mjs      (needs internet once, for the sample place's real sunset time)
// Output: docs/screenshots/*.jpg (the page shots) and *.png (Settings).
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../../e2e/package.json', import.meta.url));
const { chromium } = require('playwright');
const root = fileURLToPath(new URL('../../', import.meta.url)).replace(/[\\/]$/, '');
const OUT = join(root, 'docs/screenshots');
mkdirSync(OUT, { recursive: true });
const HOST = 'https://poe.com/'; // a host the extension already runs on; the document is replaced by the mock below
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const mock = (q) => {
  const dark = q.get('dark') === '1';
  const c = dark ? { bg: '#14151a', text: '#ececf1', me: '#3b3563', ai: '#26272e', box: '#26272e', mute: '#9a9aa8' } : { bg: '#ffffff', text: '#1f1d2b', me: '#ece9f7', ai: '#f4f4f6', box: '#ffffff', mute: '#6b6880' };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Assistant</title><style>
*{box-sizing:border-box}html,body{margin:0;height:100%}body{background:${c.bg};color:${c.text};font:16px/1.55 system-ui,"Segoe UI",sans-serif}
.top{height:52px;display:flex;align-items:center;padding:0 24px;font-weight:600;color:${c.mute}}
.col{max-width:720px;margin:0 auto;padding:12px 24px;display:flex;flex-direction:column;gap:14px}
.m{max-width:82%;padding:12px 16px;border-radius:18px}.me{align-self:flex-end;background:${c.me}}.ai{align-self:flex-start;background:${c.ai}}
.box{position:fixed;left:50%;transform:translateX(-50%);bottom:34px;width:min(720px,calc(100% - 48px));background:${c.box};border:1px solid ${dark ? '#3a3b44' : '#dcdae6'};border-radius:26px;padding:14px 20px;color:${c.mute};box-shadow:0 6px 24px rgba(0,0,0,.12)}
</style></head><body><div class="top">Assistant</div><div class="col">
  <div class="m me">Can you summarise the main risks in this contract?</div>
  <div class="m ai">Three things stand out: the auto-renewal clause, the liability cap, and the unusual termination notice period. Want me to go through each one?</div>
  <div class="m me">Yes, start with the liability cap.</div>
  <div class="m ai">The cap is set at the fees paid in the last twelve months, which is common, but it excludes data loss. That is the part worth negotiating.</div>
</div><div class="box">Message the assistant…</div></body></html>`;
};

// made-up usage history for the Settings > Stats for nerds shots: a working week with a lunch dip, two sites, a few models, a few limit crossings
const demoStats = () => {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pad = (n) => (n < 10 ? '0' : '') + n, now = Date.now(), days = {};
  const models = { claude: ['claude-sonnet-4-5-20250929', 'claude-opus-4-1-20250805', 'claude-3-5-haiku-20241022'], chatgpt: ['gpt-5', 'gpt-4o'], gemini: ['default'] };
  const weight = [0, 0, 0, 0, 0, 0, .1, .4, 1, 2.6, 3.2, 2.6, 1.4, 1.6, 3, 3.2, 2.8, 2, 1, .6, .8, 1.1, .7, .2];
  const pick = () => { const t = weight.reduce((a, b) => a + b, 0); let x = rnd() * t; for (let h = 0; h < 24; h++) { x -= weight[h]; if (x <= 0) return h; } return 10; };
  for (let i = 0; i < 100; i++) {
    const d = new Date(now - i * 86400e3), wd = d.getDay();
    if (rnd() < (wd === 0 || wd === 6 ? .5 : .06)) continue;
    const day = {};
    for (const [p, big] of [['claude', 34], ['chatgpt', 14], ['gemini', 5]]) {
      if (rnd() < (p === 'claude' ? .04 : p === 'chatgpt' ? .3 : .6)) continue;
      const n = Math.round(rnd() * big * (wd === 0 || wd === 6 ? .5 : 1)) + 2, h = new Array(24).fill(0), m = {};
      for (let j = 0; j < n; j++) { h[pick()]++; const list = models[p]; const mm = list[Math.floor(rnd() * rnd() * list.length)]; m[mm] = (m[mm] || 0) + 1; }
      day[p] = { n, h, m };
    }
    if (Object.keys(day).length) days[d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())] = day;
  }
  const hits = [];
  for (let i = 0; i < 12; i++) hits.push({ t: now - (i * 2.6 + .3) * 86400e3, p: i % 4 ? 'claude' : 'chatgpt', l: i % 2 ? 'Current session' : 'Weekly', v: [75, 90, 100][i % 3] });
  return { v: 1, since: now - 100 * 86400e3, seeded: true, days, hits, live: {}, imp: { claude: { t: now, n: 1 } } };
};

const profile = mkdtempSync(join(tmpdir(), 'hr-readme-'));
const ctx = await chromium.launchPersistentContext(profile, {
  headless: true, channel: 'chromium', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5,
  args: [`--disable-extensions-except=${root}`, `--load-extension=${root}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
try {
  await ctx.route('https://poe.com/**', (r) => {
    const u = new URL(r.request().url());
    if (r.request().resourceType() === 'document') return r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: mock(u.searchParams) });
    return r.fulfill({ status: 204, body: '' });
  });
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const extId = new URL(sw.url()).host;
  const place = { name: 'London, United Kingdom', lat: 51.51, lon: -0.13 };
  const setSettings = (force, extra = {}) => sw.evaluate(async (s) => chrome.storage.local.set({ settings: s }), { weather: true, weatherPlace: place, weatherStrength: 1, meterStyle: 'bar-top', weatherForce: force,
    quotas: { poe: [{ id: 'messages', label: 'Messages', pattern: '.*', limit: 100, windowHours: 24 }] }, ...extra });
  const seed = (n) => sw.evaluate(async (n) => chrome.storage.local.set({ 'events.poe': Array.from({ length: n }, (_, i) => ({ t: Date.now() - (i + 1) * 60000, m: 'chat' })) }), n);
  const jpg = async (page, name) => { writeFileSync(join(OUT, name + '.jpg'), await page.screenshot({ type: 'jpeg', quality: 90, timeout: 120000 })); console.log('wrote', name + '.jpg'); };
  const png = async (page, name, clip) => { writeFileSync(join(OUT, name + '.png'), await page.screenshot(clip ? { clip, timeout: 120000 } : { timeout: 120000 })); console.log('wrote', name + '.png'); };

  // the real sunset at the sample place, for the golden-hour shot (falls back to 17.5 offline)
  await setSettings(null);
  await sw.evaluate(async () => { try { return await chrome.runtime.sendMessage({ type: 'headroom:weatherNow' }); } catch (e) { return null; } });
  await sleep(1500);
  const sunset = await sw.evaluate(async () => { const r = await chrome.storage.local.get('weather.data'); return r['weather.data'] ? r['weather.data'].set : null; });
  const GOLD = typeof sunset === 'number' ? Math.round((sunset - 0.2) * 100) / 100 : 17.5;

  const look = async (name, { force, dark, n, panel, hover, fluid, extra }) => {
    await setSettings(force, { ...(fluid ? { weatherStyle: 'fluid' } : {}), ...(extra || {}) }); await seed(n);
    const page = await ctx.newPage();
    await page.goto(`${HOST}?dark=${dark ? 1 : 0}`);
    await sleep(7000);
    const where = await page.evaluate(() => { const h = document.querySelector('[data-headroom=""]'); const b = h && h.shadowRoot && h.shadowRoot.querySelector('.bar, .pill, [role=button]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    if (hover && where) { await page.mouse.move(where.x - 200, where.y + 40); await page.mouse.move(where.x - 200, where.y + 2, { steps: 4 }); await sleep(500); }
    if (panel && where) { await page.mouse.move(where.x, where.y); await page.mouse.click(where.x, where.y); await sleep(500); }
    if (fluid) {
      for (const [cx, cy, rx, ry, turns] of [[420, 430, 330, 190, 1.6], [900, 360, 260, 210, 1.2]]) {
        const steps = Math.round(turns * 60);
        for (let i = 0; i <= steps; i++) { const a = (i / 60) * Math.PI * 2; await page.mouse.move(Math.round(cx + Math.cos(a) * rx * (1 + i / (steps * 1.6))), Math.round(cy + Math.sin(a * 1.2) * ry)); await sleep(22); }
      }
      await sleep(250);
    }
    await page.evaluate(() => { const h = document.querySelector('[data-headroom=""]'); if (!h || !h.shadowRoot) return; const w = document.createTreeWalker(h.shadowRoot, 4); for (let n = w.nextNode(); n; n = w.nextNode()) n.nodeValue = n.nodeValue.replace(/Poe/g, 'Assistant'); });
    await sleep(300);
    await jpg(page, name);
    await page.close();
  };
  await look('hero', { force: { weather: 'clear', season: 'summer', tod: 13.5 }, n: 52, hover: true });
  await look('panel', { force: { weather: 'clear', season: 'autumn', tod: GOLD }, n: 70, panel: true });
  await look('fluid', { force: null, dark: true, n: 40, fluid: true });
  await look('rain', { force: { weather: 'rain', season: 'monsoon', tod: 15 }, n: 33, hover: true });
  await look('bar-rainbow', { force: { weather: 'clear', season: 'summer', tod: 11 }, n: 46, hover: true, extra: { barEffect: 'rainbow' } });
  // 2.2: the new backgrounds, one shot each, then a contact sheet (docs/screenshots/backgrounds.jpg) for the README
  const maker = await ctx.newPage();
  await maker.goto('about:blank');
  const picture = await maker.evaluate(() => { const c = document.createElement('canvas'); c.width = 1280; c.height = 800; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 800); gr.addColorStop(0, '#2b3a7a'); gr.addColorStop(0.55, '#e8845f'); gr.addColorStop(1, '#f6c07a'); g.fillStyle = gr; g.fillRect(0, 0, 1280, 800); g.fillStyle = '#1b1830'; g.beginPath(); g.moveTo(0, 800); for (let x = 0; x <= 1280; x += 20) g.lineTo(x, 560 - Math.abs(Math.sin(x / 190)) * 170 - Math.sin(x / 47) * 18); g.lineTo(1280, 800); g.fill(); return c.toDataURL('image/jpeg', 0.85).split(',')[1]; });
  await maker.close();
  await sw.evaluate((b) => chrome.storage.local.set({ 'bg.image': { v: 1, data: b, w: 1280, h: 800, t: 1 } }), picture);
  const NEWBG = [['time', 'Time of day', 40], ['aurora', 'Aurora', 40], ['stars', 'Starfield', 40], ['gradient', 'Gradient', 40], ['rain', 'Rain', 40], ['snow', 'Snow', 40], ['reactive', 'Usage-reactive', 86], ['solid', 'Solid colour', 40], ['image', 'Your image', 40]];
  for (const [id, , n] of NEWBG) await look('bg-' + id, { force: id === 'time' ? { weather: 'clear', season: 'summer', tod: 19.2 } : null, dark: true, n, extra: { weatherStyle: id } });
  {
    const sheet = await ctx.newPage();
    await sheet.setViewportSize({ width: 1500, height: 1030 });
    const cells = NEWBG.map(([id, name]) => `<figure><img src="data:image/jpeg;base64,${readFileSync(join(OUT, 'bg-' + id + '.jpg')).toString('base64')}"><figcaption>${name}</figcaption></figure>`).join('');
    await sheet.setContent(`<!doctype html><body style="margin:0;background:#16151d;font:600 20px system-ui,sans-serif;color:#eceaf5"><div style="display:grid;grid-template-columns:repeat(3,480px);gap:18px 18px;padding:20px">${cells}</div><style>figure{margin:0}img{width:480px;height:300px;object-fit:cover;border-radius:14px;display:block}figcaption{padding:8px 4px 0}</style></body>`);
    await sleep(400);
    await jpg(sheet, 'backgrounds');
    await sheet.close();
    for (const [id] of NEWBG) { try { rmSync(join(OUT, 'bg-' + id + '.jpg')); } catch {} }
  }

  // Settings pages, with made-up usage history
  await setSettings(null, { barEffect: 'rainbow', thresholds: [75, 90, 100] });
  await sw.evaluate(async (st) => chrome.storage.local.set({ 'stats.v1': st }), demoStats());
  const opts = await ctx.newPage();
  await opts.setViewportSize({ width: 1280, height: 800 });
  const card = async (page, name, sel, pad = 14) => { const el = page.locator(sel).first(); await el.scrollIntoViewIfNeeded(); const b = await el.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, width: r.width, height: r.height }; }); await page.screenshot({ fullPage: true, path: join(OUT, name + '.png'), clip: { x: Math.max(0, b.x - pad), y: Math.max(0, b.y - pad), width: b.width + pad * 2, height: b.height + pad * 2 } }); console.log('wrote', name + '.png'); };
  await opts.goto(`chrome-extension://${extId}/src/options/options.html#meter`); await sleep(1800);
  await opts.setViewportSize({ width: 1280, height: 2000 });
  await sleep(500);
  await card(opts, 'settings-bar-colours', '.card:has(.presets)');
  await card(opts, 'settings-bar-effects', '.card:has(.fx-grid)');
  await opts.setViewportSize({ width: 1280, height: 800 });
  await opts.goto(`chrome-extension://${extId}/src/options/options.html#stats`); await sleep(1800);
  await opts.setViewportSize({ width: 1280, height: 2200 }); await sleep(500);
  await opts.evaluate(() => scrollTo(0, 0));
  const top = await opts.evaluate(() => { const h = document.querySelector('.heat').closest('.card').getBoundingClientRect(); return { y: 0, height: h.bottom + scrollY + 16 }; });
  await opts.screenshot({ fullPage: true, path: join(OUT, 'stats.png'), clip: { x: 248, y: 0, width: 1032, height: top.height } }); console.log('wrote stats.png');
  await card(opts, 'stats-models', '.card:has(.mg)');
  // the snake, mid game: a long snake, a gift on the board, some busy hours already eaten
  await opts.locator('#snake-btn').click(); await sleep(300);
  await opts.evaluate(() => {
    const s = snakeGame.state();
    s.snake = [{ r: 2, c: 13 }, { r: 2, c: 12 }, { r: 2, c: 11 }, { r: 3, c: 11 }, { r: 4, c: 11 }, { r: 4, c: 12 }, { r: 4, c: 13 }, { r: 4, c: 14 }, { r: 5, c: 14 }, { r: 5, c: 15 }];
    s.dir = 'right'; s.lastDir = 'right'; s.score = 214; s.eaten = 12; s.gift = { r: 1, c: 18, kind: 'diamond', ttl: 26 }; s.spawnIn = 99;
    s.fx.x2 = 8;
    let n = 0; for (let r = 0; r < s.rows && n < 12; r++) for (let c = 0; c < s.cols && n < 12; c++) if (s.food[r][c] > 0 && (r + c) % 4 === 0) { s.food[r][c] = 0; n++; }
  });
  await sleep(230); await opts.keyboard.press('Space'); await sleep(200);
  await card(opts, 'snake', '.card:has(.heat)');
  await opts.keyboard.press('Escape');
  await opts.setViewportSize({ width: 1280, height: 900 });
  await opts.goto(`chrome-extension://${extId}/src/options/options.html#alerts`); await sleep(1500);
  await card(opts, 'settings-alerts', '.card:has(#thr-close)');
  await opts.goto(`chrome-extension://${extId}/src/options/options.html#weather`); await sleep(2500);
  await opts.setViewportSize({ width: 1280, height: 1700 }); await sleep(1200);
  await png(opts, 'settings-appearance');
  await opts.setViewportSize({ width: 1280, height: 900 });
  await sw.evaluate(async () => chrome.storage.local.set({ settings: { weather: true, weatherStyle: 'sky' } })); // a fresh install: the sky is on and has no place yet
  await opts.goto(`chrome-extension://${extId}/src/welcome/welcome.html`); await sleep(2000);
  await png(opts, 'welcome');
  await opts.locator('#step4').scrollIntoViewIfNeeded(); await sleep(400);
  const s4 = await opts.locator('#step4').evaluate((e) => { const r = e.getBoundingClientRect(); return { x: 0, y: r.top + scrollY, width: innerWidth, height: r.height }; });
  await opts.screenshot({ fullPage: true, path: join(OUT, 'welcome-location.png'), clip: s4 }); console.log('wrote welcome-location.png');
  await opts.close();
} catch (e) { console.error('ERROR', e); process.exitCode = 1; } finally { await ctx.close(); try { rmSync(profile, { recursive: true, force: true }); } catch {} }
