// Browser test for the Settings (options) and Welcome pages of the unpacked extension.
// Part 1, a matrix: every Settings page (plus Weather with the Fluid background) and the Welcome page, at widths 360, 768, 1280,
//   1440, 1920 and 2560, in the light and the dark colour scheme: no page error, no console error, no horizontal overflow, and an
//   axe-core scan (wcag2a, wcag2aa, wcag21aa; serious and critical fail, minor and moderate are warnings). axe's colour-contrast
//   rule is the contrast check (4.5:1).
// Part 2, functional checks on Settings: switches, radios, slider, background picker, sidebar summaries, search, thresholds, export
//   and import, restore defaults, clear usage data, quota rules, keyboard and focus ring, and that user-controlled text is escaped.
// Usage: node pages.mjs <extDir> [--json] [--quick]   (--quick: widths 360, 1280 and 2560 only; --functional-only / --matrix-only)
import { chromium } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const EXT = path.resolve(process.argv.slice(2).find((a) => !a.startsWith('--')) || path.join(here, '..'));
const json = process.argv.includes('--json');
const quick = process.argv.includes('--quick');
const onlyF = process.argv.includes('--functional-only');
const onlyM = process.argv.includes('--matrix-only');
const WIDTHS = quick ? [360, 1280, 2560] : [360, 768, 1280, 1440, 1920, 2560];
const SCHEMES = ['light', 'dark'];
const PAGES = ['weather', 'meter', 'stats', 'limits', 'alerts', 'sites', 'data', 'help', 'new'];
const AXE = path.join(here, 'node_modules', 'axe-core', 'axe.min.js');
const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21aa'];

const results = { matrix: { loads: 0, failures: [], warnings: [] }, functional: {}, _errors: [] };
const fail = (where, msg) => results.matrix.failures.push({ where, msg });

const PLACE = { name: 'Kochi, India', lat: 9.93, lon: 76.27 };
const TINY_JPEG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
// a real PNG for the picture upload test (an uncompressed-looking gradient, built here so no file has to be kept)
import zlib from 'node:zlib';
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const pngChunk = (type, data) => { const t = Buffer.from(type), len = Buffer.alloc(4), crc = Buffer.alloc(4); len.writeUInt32BE(data.length); crc.writeUInt32BE(crc32(Buffer.concat([t, data]))); return Buffer.concat([len, t, data, crc]); };
const makePng = (w, h) => { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1); raw[o] = 0; raw[o + 1 + x * 3] = (x * 255 / w) | 0; raw[o + 2 + x * 3] = (y * 255 / h) | 0; raw[o + 3 + x * 3] = 120; } const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), pngChunk('IHDR', ihdr), pngChunk('IDAT', zlib.deflateSync(raw)), pngChunk('IEND', Buffer.alloc(0))]); };
const XSS_PLACE = { name: '<img id="xss1" src=x onerror="window.__xss=1">Kochi', lat: 9.93, lon: 76.27 };

const user = fs.mkdtempSync(path.join(os.tmpdir(), 'hr-pages-'));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hr-pages-files-'));
let ctx;
try {
  ctx = await launch();
} catch (e) {
  try { ctx = await launch(); } catch (e2) { console.log(JSON.stringify({ _errors: ['launch: ' + (e2.stack || e2)] })); process.exit(1); }
}
async function launch() {
  return chromium.launchPersistentContext(user, {
    headless: true, channel: 'chromium', viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', colorScheme: 'light', acceptDownloads: true,
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
}

try {
  let [sw] = ctx.serviceWorkers();
  if (!sw) sw = await ctx.waitForEvent('serviceworker');
  const id = new URL(sw.url()).host;
  const base = `chrome-extension://${id}/src`;
  await ctx.route(/open-meteo\.com/, (r) => r.fulfill({ status: 503, body: '' }));
  try { await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `chrome-extension://${id}` }); } catch {}

  const setStore = (obj) => sw.evaluate((o) => chrome.storage.local.set(o), obj);
  const clearStore = () => sw.evaluate(() => chrome.storage.local.clear());
  // a location for the "Use my location" buttons: Chrome's geolocation is allowed for the extension pages and set to a fixed place
  const ctxGeo = async () => { await page.evaluate(() => { navigator.geolocation.getCurrentPosition = (ok) => ok({ coords: { latitude: 51.51, longitude: -0.13 } }); }); }; // this page only: Chrome's own location prompt is not available to a test
  const getStore = (keys) => sw.evaluate((k) => chrome.storage.local.get(k), keys ?? null);
  const settings = async () => (await getStore('settings')).settings || {};
  const waitFor = async (fn, ms = 3000) => { const t0 = Date.now(); for (;;) { let v; try { v = await fn(); } catch { v = false; } if (v) return v; if (Date.now() - t0 > ms) return false; await new Promise((r) => setTimeout(r, 80)); } };

  const page = await ctx.newPage();
  const errs = []; // page errors and console errors of the page under test
  page.on('pageerror', (e) => errs.push('pageerror: ' + (e.stack || e)));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const u = m.location() && m.location().url || '';
    if (/open-meteo/.test(u) || /Failed to load resource/.test(m.text()) && /503/.test(m.text())) return; // the weather service is stubbed to fail
    errs.push('console.error: ' + m.text());
  });
  await page.addInitScript({ path: AXE }); // an init script is not blocked by the extension's script CSP

  const open = async (rel, w = 1280, scheme = 'light') => {
    await page.setViewportSize({ width: w, height: 900 });
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    await page.goto('about:blank');
    await page.goto(`${base}/${rel}`, { waitUntil: 'load' });
    await page.waitForSelector(rel.startsWith('options') ? '#main .page-h, #main h1' : 'h1');
    await page.waitForTimeout(120);
  };

  // ---------------- Part 1: the matrix ----------------
  if (!onlyF) {
    await clearStore();
    await setStore({
      settings: { weatherPlace: PLACE, customSites: [{ host: 'chat.example.com', limit: 20, windowHours: 5 }] },
      'debug.log': [{ t: Date.now(), provider: 'claude', kind: 'usage', method: 'GET', status: 200, url: 'https://claude.ai/api/x', body: '{"a":1}' }],
      'weather.error': { error: 'offline', t: Date.now() },
      // a populated usage history, so the Stats page is scanned with its charts, heatmap and tables (not only its empty state)
      'stats.v1': (() => { const pad = (n) => (n < 10 ? '0' : '') + n, now = Date.now(), days = {}; for (let i = 0; i < 60; i++) { const d = new Date(now - i * 86400e3); if (i % 5 === 4) continue; days[d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())] = { claude: { n: 4, h: Object.assign(new Array(24).fill(0), { 9: 2, 15: 2 }), m: { opus: 3, sonnet: 1 } }, 'site:chat.example.com': { n: 1, h: Object.assign(new Array(24).fill(0), { 22: 1 }), m: { default: 1 } } }; } return { v: 1, since: now - 60 * 86400e3, seeded: true, days, hits: [{ t: now - 7200e3, p: 'claude', l: 'Weekly', v: 90 }, { t: now - 90000e3, p: 'claude', l: 'Weekly', v: 75 }] }; })(),
    });
    const targets = [...PAGES.map((p) => ({ name: p, rel: 'options/options.html#' + p })), { name: 'weather(fluid)', rel: 'options/options.html#weather', style: 'fluid' }, { name: 'weather(gradient)', rel: 'options/options.html#weather', style: 'gradient' }, { name: 'weather(image)', rel: 'options/options.html#weather', style: 'image' }, { name: 'weather(reactive)', rel: 'options/options.html#weather', style: 'reactive' }, { name: 'welcome', rel: 'welcome/welcome.html' }];
    const warnSeen = new Map();
    for (const scheme of SCHEMES) for (const w of WIDTHS) for (const t of targets) {
      const where = `${t.name} @${w} ${scheme}`;
      errs.length = 0;
      const cur = await settings();
      if ((t.style || 'sky') !== cur.weatherStyle) await setStore({ settings: { ...cur, weatherPlace: PLACE, customSites: cur.customSites, weatherStyle: t.style || 'sky' } });
      await setStore({ whatsnew: { v: 1, seen: {}, pending: ['backgrounds', 'whats-new', 'bar-colours', 'bar-effects', 'stats'], titles: ['Nine new backgrounds', "A What's new page"], panelDismissed: false }, 'bg.image': { v: 1, data: TINY_JPEG, w: 1, h: 1, t: 1 } }); // tags and the page get scanned too
      try {
        await open(t.rel, w, scheme);
        results.matrix.loads++;
        const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
        if (ov.sw > ov.iw + 1) fail(where, `horizontal overflow: scrollWidth ${ov.sw} > ${ov.iw}`);
        const res = await page.evaluate((tags) => axe.run(document, { runOnly: { type: 'tag', values: tags } }), AXE_TAGS);
        results.matrix.axeRulesPassed = res.passes.length; results.matrix.axeNodesChecked = (results.matrix.axeNodesChecked || 0) + res.passes.reduce((a, p) => a + p.nodes.length, 0);
        for (const v of res.violations) {
          const sel = v.nodes.slice(0, 4).map((n) => n.target.join(' ')).join(' | ');
          if (v.impact === 'serious' || v.impact === 'critical') fail(where, `axe ${v.impact} ${v.id} (${v.nodes.length}): ${sel} :: ${(v.nodes[0].any[0] || v.nodes[0].all[0] || v.nodes[0].none[0] || {}).message || v.help}`);
          else { const key = `${v.id}|${t.name}`; if (!warnSeen.has(key)) { warnSeen.set(key, 1); results.matrix.warnings.push(`${v.impact} ${v.id} on ${t.name} (first seen @${w} ${scheme}): ${sel}`); } }
        }
      } catch (e) { fail(where, 'harness: ' + (e.message || e)); }
      for (const e of errs) fail(where, e);
    }
    await setStore({ settings: { ...(await settings()), weatherStyle: 'sky' } });
  }

  // ---------------- Part 2: functional ----------------
  if (!onlyM) {
    const F = results.functional;
    const check = async (name, fn) => {
      errs.length = 0;
      try { await fn(); if (errs.length) F[name] = 'FAIL: ' + errs.join(' // '); else F[name] = 'ok'; } catch (e) { F[name] = 'FAIL: ' + String(e.message || e).split('\n')[0] + (errs.length ? ' // ' + errs.join(' // ') : ''); }
    };
    const eq = (a, b, what) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`); };
    const ok = (c, what) => { if (!c) throw new Error(what); };
    const reset = async (extra = {}) => { await clearStore(); await setStore({ settings: { weatherPlace: PLACE, ...extra } }); };
    const optionsAt = async (hash, w = 1280, scheme = 'light') => open('options/options.html#' + hash, w, scheme);
    const dialogs = [];
    page.on('dialog', (d) => { dialogs.push(d.message()); d.accept(); });
    const navText = (pageId) => page.locator(`#nav a[href="#${pageId}"] .nav-s`).innerText();

    await check('switches toggle and persist', async () => {
      const bySection = { weather: ['weather', 'frostedStrips'], meter: ['widget', 'panelAutoClose', 'chatStats'], alerts: ['notify'], help: ['debug'] };
      for (const [sec, keys] of Object.entries(bySection)) {
        await reset();
        await optionsAt(sec);
        for (const k of keys) {
          const loc = page.locator(`input[type=checkbox][data-k="${k}"]`);
          const lab = page.locator(`label.sw:has(input[data-k="${k}"])`);
          const DEF = { weather: true, frostedStrips: false, widget: true, panelAutoClose: true, chatStats: true, notify: true, debug: false };
          const before = (await settings())[k] ?? DEF[k];
          await lab.click();
          ok(await waitFor(async () => ((await settings())[k] ?? DEF[k]) === !before), `${k} did not persist after click (was ${before})`);
          eq(await loc.isChecked(), !before, `${k} checkbox state`);
          await lab.click();
          ok(await waitFor(async () => ((await settings())[k] ?? DEF[k]) === before), `${k} did not persist after second click`);
        }
      }
    });
    await check('meterStyle radios + summary + demo', async () => {
      await reset();
      await optionsAt('meter');
      for (const [v, text] of [['bar-bottom', 'Bottom edge'], ['bar-left', 'Left edge'], ['bar-right', 'Right edge'], ['bar-top', 'Top edge']]) {
        await page.locator(`label:has(input[data-k="meterStyle"][value="${v}"])`).click();
        ok(await waitFor(async () => (await settings()).meterStyle === v), `meterStyle ${v} not saved`);
        ok(await waitFor(async () => (await navText('meter')) === text), `Meter summary should say "${text}", says "${await navText('meter')}"`);
      }
      await page.locator('label.sw:has(input[data-k="widget"])').click();
      ok(await waitFor(async () => (await navText('meter')) === 'Off'), 'Meter summary should say Off when the meter is off');
    });
    await check('weatherUnits radios', async () => {
      await reset();
      await optionsAt('weather');
      await page.locator('label:has(input[data-k="weatherUnits"][value="f"])').click();
      ok(await waitFor(async () => (await settings()).weatherUnits === 'f'), 'weatherUnits f not saved');
      await page.locator('label:has(input[data-k="weatherUnits"][value="c"])').click();
      ok(await waitFor(async () => (await settings()).weatherUnits === 'c'), 'weatherUnits c not saved');
    });
    await check('Background picker (fluid/sky) hides + shows cards, summary', async () => {
      await reset();
      await optionsAt('weather');
      const skyCards = page.locator('[data-sky-only]');
      eq(await skyCards.count(), 3, 'sky-only card count');
      for (let i = 0; i < 3; i++) ok(await skyCards.nth(i).isVisible(), 'sky-only card should be visible with Sky');
      ok(!(await page.locator('[data-for~="fluid"]').isVisible()), 'the About-this-background note should be hidden with Sky');
      eq(await navText('weather'), 'Weather sky · Kochi', 'Weather summary (sky)');
      await page.locator('label.bgopt:has(input[value="fluid"])').click();
      ok(await waitFor(async () => (await settings()).weatherStyle === 'fluid'), 'weatherStyle fluid not saved');
      for (let i = 0; i < 3; i++) ok(!(await skyCards.nth(i).isVisible()), 'sky-only card should be hidden with Fluid');
      ok(await page.locator('[data-for~="fluid"]').isVisible(), 'the About-this-background note should show with Fluid');
      ok(await waitFor(async () => (await navText('weather')) === 'Fluid'), `Weather summary should say Fluid, says "${await navText('weather')}"`);
      eq(await page.locator('.wx').getAttribute('data-bg'), 'fluid', 'data-bg');
      await page.reload(); await page.waitForSelector('.wx');
      ok(await page.locator('input[data-k="weatherStyle"][value="fluid"]').isChecked(), 'fluid not checked after reload');
      await page.locator('label.bgopt:has(input[value="sky"])').click();
      ok(await waitFor(async () => (await settings()).weatherStyle === 'sky'), 'weatherStyle sky not saved');
      for (let i = 0; i < 3; i++) ok(await skyCards.nth(i).isVisible(), 'sky-only card should be visible again');
      await page.locator('label.sw:has(input[data-k="weather"])').click();
      ok(await waitFor(async () => (await navText('weather')) === 'Off'), 'Weather summary should say Off');
    });
    await check('Backgrounds gallery: every choice saves, shows its own cards, has a live preview; colours, picture and the usage demo work', async () => {
      await page.goto('about:blank'); // the page left open by the last check must not write over the reset
      await reset({ weatherStyle: 'sky' });
      await optionsAt('weather');
      const styles = await page.evaluate(() => [...globalThis.Headroom.BG_IDS]);
      const want = ['sky', 'time', 'aurora', 'stars', 'gradient', 'rain', 'snow', 'desert', 'sandstorm', 'desertmono', 'fluid', 'fluidlight', 'fluidmono', 'fluidlightmono', 'reactive', 'solid', 'image'];
      eq(styles, want, 'the background list');
      eq(await page.locator('label.bgopt').count(), want.length, 'tiles');
      // a live preview on every tile that is not a CSS picture
      eq(await page.locator('.th-live canvas[data-scene]').count(), want.length - 5, 'preview canvases');
      for (const id of want) {
        await page.locator(`label.bgopt:has(input[value="${id}"])`).click();
        ok(await waitFor(async () => (await settings()).weatherStyle === id), id + ' not saved');
        eq(await page.locator('.wx').getAttribute('data-bg'), id, 'data-bg ' + id);
        const shown = await page.locator('[data-for]:visible').count();
        const expect = { sky: 0, gradient: 2, solid: 2, image: 2, reactive: 2 }[id] ?? 1;
        eq(shown, expect, 'cards shown for ' + id);
        if (id !== 'sky') eq(await page.locator('[data-sky-only]:visible').count(), 0, 'sky-only cards hidden for ' + id);
        ok(await waitFor(async () => (await navText('weather')) === (id === 'sky' ? 'Weather sky · Kochi' : await page.locator(`label.bgopt:has(input[value="${id}"]) .bg-name`).innerText())), 'summary for ' + id + ', says ' + (await navText('weather')));
      }
      // the previews really paint
      await page.waitForTimeout(300);
      const blank = await page.evaluate(() => [...document.querySelectorAll('.th-live canvas[data-scene]')].filter((c) => { try { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 12) return false; return true; } catch { return true; } }).map((c) => c.dataset.scene));
      eq(blank, ['image'].filter((x) => blank.includes(x)), 'canvases that painted nothing (only the empty Your image may be dark)');
      // colours: a preset, then one colour by hand
      await page.locator('label.bgopt:has(input[value="gradient"])').click();
      await page.locator('[data-act="bgPreset"][data-preset="ember"]').click();
      ok(await waitFor(async () => JSON.stringify((await settings()).bgColours) === JSON.stringify(['#8c2a2a', '#b4531a', '#5b1f6b'])), 'preset colours not saved');
      await page.locator('#bgc-1').fill('#123456');
      ok(await waitFor(async () => (await settings()).bgColours[1] === '#123456'), 'a colour picked by hand is saved');
      // a picture: chosen from a file, kept, used, removed
      await page.locator('label.bgopt:has(input[value="image"])').click();
      const png = makePng(64, 40);
      await page.locator('#bg-file').setInputFiles({ name: 'p.png', mimeType: 'image/png', buffer: png });
      ok(await waitFor(async () => !!(await getStore('bg.image'))['bg.image']?.data), 'the picture is stored');
      ok(await waitFor(async () => (await settings()).weatherStyle === 'image'), 'and chosen');
      await page.waitForSelector('.bg-prev');
      await page.locator('[data-act="bgImageRemove"]').click();
      ok(await waitFor(async () => !(await getStore('bg.image'))['bg.image']), 'the picture is removed');
      ok(await waitFor(async () => (await settings()).weatherStyle === 'gradient'), 'and the background falls back to the gradient');
      // an image file that is not an image is refused
      await page.locator('label.bgopt:has(input[value="image"])').click();
      await page.locator('#bg-file').setInputFiles({ name: 'x.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
      ok(await waitFor(async () => /not a picture/i.test(await page.locator('#bg-msg').innerText())), 'a text file is refused');
      // the usage demo
      await page.locator('label.bgopt:has(input[value="reactive"])').click();
      await page.locator('#react-level').fill('88');
      eq(await page.locator('#react-v').innerText(), '88%', 'demo label');
    });
    await check("What's new: dot and tags show after an update, the page lists the releases, Open jumps and highlights, seen things clear", async () => {
      await page.goto('about:blank');
      await reset();
      await setStore({ whatsnew: { v: 1, seen: {}, pending: ['backgrounds', 'bar-colours', 'bar-effects'], titles: ['Nine new backgrounds'], panelDismissed: false } });
      await optionsAt('meter');
      ok(await page.locator('#nav .new-pill').count() > 0, 'a dot or pill in the sidebar');
      ok(await page.locator('#nav a[href="#new"]').count() === 1, "What's new is in the sidebar");
      ok(/[0-9] new/.test(await navText('new')), 'sidebar summary says how many are new, says ' + (await navText('new')));
      ok(await page.locator('#main .new-pill').count() >= 2, 'New tags on the Bar colours and Bar effect cards');
      // looking at Meter marks its things seen: the next visit has no tags there
      await page.waitForTimeout(400);
      eq((await getStore('whatsnew')).whatsnew.pending, ['backgrounds'], 'only the Appearance one is left');
      await optionsAt('new');
      ok(await page.locator('#main .card').count() >= 2, 'a card per release');
      const open = page.locator('[data-act="newGo"][data-id="backgrounds"]');
      ok(await open.count() === 1, 'an Open button for the backgrounds');
      await open.click();
      await page.waitForSelector('.wx');
      ok(await waitFor(async () => (await page.locator('.hl').count()) >= 1), 'the target is highlighted');
      ok(await waitFor(async () => (await getStore('whatsnew')).whatsnew.pending.length === 0), 'seen after Open');
      eq(await navText('new'), 'Everything seen', 'summary after');
      // mark all
      await setStore({ whatsnew: { v: 1, seen: {}, pending: ['stats', 'snake'], titles: ['x'], panelDismissed: false } });
      await optionsAt('new');
      await page.locator('[data-act="newAllSeen"]').click();
      ok(await waitFor(async () => (await getStore('whatsnew')).whatsnew.pending.length === 0), 'mark all as seen');
    });
    await check('Appearance: section name; Meter: bar colour presets, pickers, reset', async () => {
      await reset();
      await optionsAt('weather');
      eq(await page.locator('#main h1').innerText(), 'Appearance', 'section title');
      ok((await page.locator('#nav').innerText()).includes('Appearance'), 'the sidebar names the section Appearance');
      eq(await page.locator('[data-act="colourPreset"]').count(), 0, 'the bar colours moved to the Meter page');
      await optionsAt('meter');
      // a preset saves its four colours, marks itself pressed, and the pickers show them
      await page.locator('[data-act="colourPreset"][data-preset="neon"]').click();
      ok(await waitFor(async () => { const b = (await settings()).barColours; return b && b.ok === '#39ff14' && b.crit === '#ff7a00' && b.empty === '#ff0055'; }), 'the Neon green preset did not save');
      eq(await page.locator('[data-preset="neon"]').getAttribute('aria-pressed'), 'true', 'the chosen preset is marked pressed');
      eq(await page.locator('#col-ok').inputValue(), '#39ff14', 'the picker shows the preset colour');
      // one colour picked by hand (the picker's own events), kept next to the preset's others, then persisted across a reload
      await page.locator('#col-ok').evaluate((el) => { el.value = '#ff4fa3'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
      ok(await waitFor(async () => (await settings()).barColours && (await settings()).barColours.ok === '#ff4fa3'), 'a picked colour was not saved');
      eq((await settings()).barColours.crit, '#ff7a00', 'the other levels keep their colours');
      await page.reload(); await page.waitForSelector('#col-ok');
      eq(await page.locator('#col-ok').inputValue(), '#ff4fa3', 'the picked colour survives a reload');
      eq(await page.locator('[data-preset="neon"]').getAttribute('aria-pressed'), 'false', 'no preset is pressed once a colour was changed by hand');
      // the default preset and the reset button both clear them
      await page.locator('[data-act="colourPreset"][data-preset="pink"]').click();
      ok(await waitFor(async () => (await settings()).barColours && (await settings()).barColours.ok === '#ff4fa3'), 'the Pink preset did not save');
      await page.locator('[data-act="colourReset"]').click();
      ok(await waitFor(async () => { const b = (await settings()).barColours; return b && Object.keys(b).length === 0; }), '"Back to the default colours" did not clear the colours');
      // search finds it
      await page.fill('#nav-q', 'neon');
      await page.waitForTimeout(300);
      ok((await page.locator('#main').innerText()).toLowerCase().includes('bar colours'), 'search for "neon" should find the bar colours');
    });
    await check('Meter: bar effect tiles save, show in the sidebar summary, and animate in the preview', async () => {
      await reset();
      await optionsAt('meter');
      eq(await page.locator('input[name="barEffect"]').count(), 7, 'seven effect choices');
      eq(await page.locator('input[name="barEffect"][value="none"]').isChecked(), true, 'Off is the default');
      await page.locator('label.fx-tile:has(input[value="rainbow"])').click();
      ok(await waitFor(async () => (await settings()).barEffect === 'rainbow'), 'rainbow not saved');
      ok(await waitFor(async () => /Rainbow/.test(await navText('meter'))), 'the Meter summary should name the effect: ' + await navText('meter'));
      const still = await page.locator('.fxdemo[data-fx="rainbow"] .fill').evaluate((el) => getComputedStyle(el).animationName);
      eq(still, 'none', 'with reduced motion the preview stays still');
      await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
      await waitFor(async () => (await page.locator('.fxdemo[data-fx="rainbow"] .fill').evaluate((el) => getComputedStyle(el).animationName)) !== 'none');
      const anim = await page.locator('.fxdemo[data-fx="rainbow"] .fill').evaluate((el) => getComputedStyle(el).animationName);
      const frame = () => page.screenshot({ clip: { x: 0, y: 0, width: 2, height: 2 } }); // headless only advances an animation when a frame is painted
      await frame();
      const x1 = await page.locator('.fxdemo[data-fx="rainbow"] .fill').evaluate((el) => getComputedStyle(el).backgroundPositionX); await page.waitForTimeout(500); await frame();
      const x2 = await page.locator('.fxdemo[data-fx="rainbow"] .fill').evaluate((el) => getComputedStyle(el).backgroundPositionX);
      await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
      ok(x1 !== x2, 'the rainbow colours should keep running in the preview: ' + x1 + ' then ' + x2);
      ok(/hr-rainbow/.test(anim), 'the rainbow preview should animate: ' + anim);
      await page.locator('label.fx-tile:has(input[value="none"])').click();
      ok(await waitFor(async () => (await settings()).barEffect === 'none'), 'turning it off should save');
    });
    await check('slider saves', async () => {
      await reset();
      await optionsAt('weather');
      await page.locator('input[data-k="weatherStrength"]').evaluate((el) => { el.value = '50'; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
      ok(await waitFor(async () => (await settings()).weatherStrength === 0.5), 'weatherStrength 0.5 not saved');
      eq(await page.locator('#strv').innerText(), '50%', '#strv');
      await page.reload(); await page.waitForSelector('#strv');
      eq(await page.locator('#strv').innerText(), '50%', '#strv after reload');
    });
    await check('Try a look selects', async () => {
      await reset();
      await optionsAt('weather');
      await page.selectOption('#f-w', 'rain');
      await page.selectOption('#f-t', '23');
      ok(await waitFor(async () => { const f = (await settings()).weatherForce; return f && f.weather === 'rain' && f.tod === 23; }), 'weatherForce not saved');
      await page.locator('[data-act="live"]').click();
      ok(await waitFor(async () => (await settings()).weatherForce === null), '"Back to live" did not clear weatherForce');
    });
    await check('search finds weather and limit, grouped; nothing; clearing', async () => {
      await reset();
      await optionsAt('meter');
      await page.fill('#nav-q', 'weather');
      await page.waitForSelector('.lrow');
      ok((await page.locator('#main .card-t').count()) >= 1, 'no grouped cards for weather');
      ok((await page.locator('#main .lrow').count()) >= 5, 'too few weather results');
      ok(/Results for/.test(await page.locator('#main h1').innerText()), 'results heading missing');
      ok(!(await page.locator('#nav a[aria-current]').count()), 'no section should be current while searching');
      eq(await page.evaluate(() => document.activeElement && document.activeElement.id), 'nav-q', 'search box keeps focus');
      await page.fill('#nav-q', 'limit');
      await page.waitForFunction(() => /limit/i.test(document.querySelector('#main').innerText));
      ok((await page.locator('#main .card-t').allInnerTexts()).includes('Estimate limits') || (await page.locator('#main .card-t').allInnerTexts()).includes('Limits') || (await page.locator('#main .lrow[data-result="limits"]').count()) > 0, 'limit search should reach the Limits section');
      await page.locator('#main .lrow').first().click();
      ok(await waitFor(async () => !(await page.locator('#main .lrow').count())), 'clicking a result should open the page');
      eq(await page.locator('#nav-q').inputValue(), '', 'search box should clear after a result is opened');
      await page.fill('#nav-q', 'zzzzqq');
      await page.waitForFunction(() => /Nothing matches/.test(document.querySelector('#main').innerText));
      await page.fill('#nav-q', '');
      await page.waitForSelector('#main .page-h');
      ok(!/Results for/.test(await page.locator('#main h1').innerText()), 'clearing the search should show the page again');
    });
    await check('stats page: empty state, then charts from seeded history, range switch, CSV, clear', async () => {
      await reset();
      await optionsAt('stats');
      ok(/Nothing counted yet/.test(await page.locator('#main').innerText()), 'empty state should say nothing is counted yet');
      const days = {}, pad = (n) => (n < 10 ? '0' : '') + n, now = Date.now();
      for (let i = 0; i < 40; i++) { const d = new Date(now - i * 86400e3); days[d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())] = { claude: { n: 3, h: Object.assign(new Array(24).fill(0), { 10: 2, 15: 1 }), m: { opus: 2, sonnet: 1 } }, chatgpt: { n: 1, h: Object.assign(new Array(24).fill(0), { 21: 1 }), m: { 'gpt-5': 1 } } }; }
      await setStore({ 'stats.v1': { v: 1, since: now - 40 * 86400e3, seeded: true, days, hits: [{ t: now - 3600e3, p: 'claude', l: 'Weekly', v: 90 }] } });
      await optionsAt('stats');
      const txt = await page.locator('#main').innerText();
      ok(/Messages over time/.test(txt) && /When you use AI/.test(txt) && /Which AI/.test(txt) && /Which model/.test(txt) && /Limit pressure/.test(txt), 'stats cards missing: ' + txt.slice(0, 200));
      eq(await page.locator('svg.chart rect').count() > 20, true, 'the chart should draw bars');
      ok(/Reached 90%/.test(txt), 'limit pressure should list the 90% crossing');
      await page.locator('button[data-act="statsRange"][data-v="7"]').click();
      ok(await waitFor(async () => (await page.locator('button[data-act="statsRange"][data-v="7"]').getAttribute('aria-pressed')) === 'true'), '7 days not selected');
      ok(/\b28\b/.test(await page.locator('.stiles').innerText()), '7 days x 4 messages = 28 should show in the tiles');
      await page.locator('button[data-act="statsRange"][data-v="365"]').click();
      ok(await waitFor(async () => (await page.locator('svg.chart rect').count()) > 5), 'the year view should still draw');
      await page.locator('button[data-act="statsClear"]').click();
      ok(await waitFor(async () => { const s = (await getStore('stats.v1'))['stats.v1']; return !!s && Object.keys(s.days || {}).length === 0 && (s.hits || []).length === 0; }), 'clear should empty the stats');
      ok(await waitFor(async () => /Nothing counted yet/.test(await page.locator('#main').innerText())), 'cleared page should show the empty state');
    });
    await check('snake on the heatmap: play, moves, pauses, stops with Escape, live refresh does not end it', async () => {
      await reset();
      const days = {}, pad = (n) => (n < 10 ? '0' : '') + n, now = Date.now();
      for (let i = 0; i < 20; i++) { const d = new Date(now - i * 86400e3); days[d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate())] = { claude: { n: 3, h: Object.assign(new Array(24).fill(0), { 9: 2, 15: 1 }), m: { opus: 3 } } }; }
      await setStore({ 'stats.v1': { v: 1, since: now - 20 * 86400e3, seeded: true, days, hits: [], live: {}, imp: { claude: { t: now, n: 1 } } } });
      await optionsAt('stats');
      eq(await page.locator('[data-act="claudeImport"]').count(), 0, 'the import card is gone once Claude history was imported');
      await page.locator('#snake-btn').click();
      ok(await waitFor(async () => (await page.locator('.sn-h').count()) === 1), 'the snake head should appear');
      const a = await page.locator('.sn-h').boundingBox(); await page.waitForTimeout(700); const b = await page.locator('.sn-h').boundingBox();
      ok(a.x !== b.x || a.y !== b.y, 'the snake should move by itself');
      const y0 = await page.evaluate(() => scrollY); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(150);
      eq(await page.evaluate(() => scrollY), y0, 'arrow keys must not scroll the page while playing');
      await page.keyboard.press('Space'); ok(/Paused/.test(await page.locator('#snake-live').innerText()), 'Space should pause');
      await setStore({ 'stats.v1': { v: 1, since: now - 20 * 86400e3, seeded: true, days, hits: [], live: {}, imp: { claude: { t: now, n: 1 } } } }); await page.waitForTimeout(2200);
      eq(await page.locator('.sn-h').count(), 1, 'a stats refresh must not end a game in progress');
      await page.keyboard.press('Space'); // resume
      // death: force a collision, see the animation, the game-over screen, and Enter to start again
      await page.evaluate(() => { const s = snakeGame.state(); s.snake = [{ r: 3, c: 5 }, { r: 3, c: 4 }, { r: 4, c: 4 }, { r: 4, c: 5 }, { r: 4, c: 6 }, { r: 3, c: 6 }]; s.dir = 'down'; s.lastDir = 'right'; s.fx.ghost = 0; });
      ok(await waitFor(async () => (await page.locator('.heat.sn-shake').count()) === 1 || (await page.locator('.sn-over').count()) === 1), 'dying should shake the board or show the game-over screen');
      ok(await waitFor(async () => (await page.locator('.sn-over').count()) === 1), 'the game-over screen should appear after the animation');
      ok(/Game over/.test(await page.locator('.sn-over').innerText()), 'it should say game over');
      await page.keyboard.press('Enter');
      ok(await waitFor(async () => (await page.locator('.sn-over').count()) === 0 && (await page.locator('.sn-h').count()) === 1), 'Enter should start a new game');
      // a gift, picked up by the head
      await page.evaluate(() => { const s = snakeGame.state(), h = s.snake[0]; s.gift = { r: h.r, c: (h.c + 1) % s.cols, kind: 'diamond', ttl: 20 }; s.dir = 'right'; s.lastDir = 'right'; });
      ok(await waitFor(async () => /\u00D72/.test(await page.locator('#snake-fx').innerText())), 'picking up a diamond should show the x2 effect');
      await page.keyboard.press('Escape');
      ok(await waitFor(async () => (await page.locator('.sn-h').count()) === 0), 'Escape should stop the game');
      eq(await page.locator('#snake-btn').innerText(), 'Play snake', 'the button is back');
    });
    await check('location is asked for: Welcome step 4 and a banner at the top of Appearance', async () => {
      // no place yet, the sky on (the defaults)
      await clearStore(); await setStore({ settings: {} });
      await open('welcome/welcome.html', 1280, 'light');
      eq(await page.locator('[data-bg="sky"]').getAttribute('aria-pressed'), 'true', 'the sky is the default choice');
      ok(await page.locator('#place').isVisible(), 'the place form shows while the sky is chosen');
      ok(/No place yet/.test(await page.locator('#place-cur').innerText()), 'it says there is no place yet');
      ok(await page.locator('#done-warn').isVisible(), 'the last step warns that the sky has no place');
      await page.locator('[data-bg="fluid"]').click();
      ok(await waitFor(async () => (await settings()).weatherStyle === 'fluid'), 'choosing Fluid saves');
      ok(!(await page.locator('#place').isVisible()), 'Fluid needs no place: the form hides');
      await page.locator('[data-bg="off"]').click();
      ok(await waitFor(async () => (await settings()).weather === false), 'choosing no background saves');
      await page.locator('[data-bg="sky"]').click();
      ok(await waitFor(async () => (await settings()).weather === true && (await settings()).weatherStyle === 'sky'), 'choosing the sky saves');
      // a location from Chrome becomes the place
      await ctxGeo();
      await page.locator('[data-act="locate"]').click();
      ok(await waitFor(async () => { const p = (await settings()).weatherPlace; return p && p.lat === 51.51 && p.lon === -0.13; }), 'Use my location should save the place');
      ok(/Your location/.test(await page.locator('#place-cur').innerText()), 'the form shows the saved place');
      ok(!(await page.locator('#done-warn').isVisible()), 'the warning goes once there is a place');
      // Settings: the banner is there without a place, first on the page, and gone with one
      await clearStore(); await setStore({ settings: {} });
      await optionsAt('weather');
      ok(await page.locator('.place-cta').isVisible(), 'Appearance should ask for the place at the top');
      ok(/choose where you are/i.test(await page.locator('.place-cta').innerText()), 'the banner says what to do');
      const firstCard = await page.locator('#main .card').first().getAttribute('class');
      ok(/place-cta/.test(firstCard), 'the banner is the first card on the page');
      await page.locator('[data-act="focusCity"]').click();
      ok(await waitFor(async () => (await page.evaluate(() => document.activeElement && document.activeElement.id)) === 'city'), 'the cursor goes to the city box');
      await ctxGeo();
      await page.locator('.place-cta [data-act="locate"]').click();
      ok(await waitFor(async () => !!(await settings()).weatherPlace), 'locating from the banner saves the place');
      ok(await waitFor(async () => (await page.locator('.place-cta').count()) === 0), 'the banner goes once there is a place');
      // choosing the sky with no place shows the banner again
      await reset({ weatherPlace: null, weatherStyle: 'fluid' });
      await optionsAt('weather');
      eq(await page.locator('.place-cta').count(), 0, 'no banner with Fluid');
      await page.locator('label.bgopt:has(input[value="sky"])').click();
      ok(await waitFor(async () => (await page.locator('.place-cta').count()) === 1), 'picking the sky without a place shows the banner');
    });
    await check('reset time format persists', async () => {
      await reset();
      await optionsAt('meter');
      await page.locator('label:has(input[data-k="resetFormat"][value="left"])').click();
      ok(await waitFor(async () => (await settings()).resetFormat === 'left'), 'resetFormat left not saved');
      await page.locator('label:has(input[data-k="resetFormat"][value="clock"])').click();
      ok(await waitFor(async () => (await settings()).resetFormat === 'clock'), 'resetFormat clock not saved');
    });
    await check('bar colour ranges follow the notification thresholds', async () => {
      await reset({ thresholds: [50, 75, 100] });
      await optionsAt('meter');
      const txt = await page.locator('main, body').first().innerText();
      ok(/under 50%/.test(txt) && /50% to 74%/.test(txt) && /75% to 99%/.test(txt), 'colour ranges should read 50 / 75 for thresholds 50,75,100: ' + txt.slice(0, 0));
      await reset();
      await optionsAt('meter');
      const t2 = await page.locator('main, body').first().innerText();
      ok(/under 75%/.test(t2) && /75% to 89%/.test(t2) && /90% to 99%/.test(t2), 'colour ranges should read 75 / 90 by default');
    });
    await check('alert levels: two fixed number fields, live, validated', async () => {
      await reset();
      await optionsAt('alerts');
      const cl = page.locator('#thr-close'), cr = page.locator('#thr-crit');
      eq(await cl.inputValue(), '75', 'close default'); eq(await cr.inputValue(), '90', 'crit default');
      eq(await page.locator('input[data-k="thresholds"]').count(), 0, 'no free-text thresholds field any more');
      // typing a valid pair saves live
      await cl.fill('40'); await cr.fill('60');
      ok(await waitFor(async () => JSON.stringify((await settings()).thresholds) === '[40,60,100]'), 'thresholds [40,60,100] not saved live');
      ok(await waitFor(async () => (await navText('alerts')) === 'At 40%, 60%, 100%'), 'Notifications summary wrong: ' + await navText('alerts'));
      // the colour card ranges follow (the card is on the Meter page)
      await optionsAt('meter');
      const txt = await page.locator('main, body').first().innerText();
      ok(/under 40%/.test(txt) && /40% to 59%/.test(txt) && /60% to 99%/.test(txt), 'colour ranges did not follow 40 / 60');
      // junk is put back to the nearest valid value, never saved as extra levels
      await optionsAt('alerts');
      await cl.fill('90'); await cr.fill('50'); await cr.press('Tab'); // crit must stay above close
      ok(await waitFor(async () => { const t = (await settings()).thresholds; return t.length === 3 && t[2] === 100 && t[0] < t[1] && t[1] <= 99; }), 'crit must stay above close: ' + JSON.stringify((await settings()).thresholds));
      await cl.fill('500'); await cl.press('Tab');
      eq(await cl.inputValue(), '98', 'close clamps to 98');
      await cl.fill(''); await cl.press('Tab');
      ok(/^\d+$/.test(await cl.inputValue()), 'empty close goes back to a number');
      const t = (await settings()).thresholds;
      ok(t.length === 3 && t[2] === 100 && t[0] >= 1 && t[0] < t[1] && t[1] <= 99, 'always exactly three levels, the last 100: ' + JSON.stringify(t));
    });
    await check('export, import, bad import', async () => {
      await reset({ meterStyle: 'bar-left', thresholds: [60, 95] });
      await optionsAt('data');
      const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-act="export"]').click()]);
      const file = path.join(tmp, 'export.json');
      await dl.saveAs(file);
      const exp = JSON.parse(fs.readFileSync(file, 'utf8'));
      eq([exp.app, exp.settings.meterStyle, exp.settings.weatherPlace], ['headroom', 'bar-left', undefined], 'export content (place must not be exported)');
      ok(/^headroom-settings-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()), 'export filename ' + dl.suggestedFilename());
      await page.goto('about:blank');
      await setStore({ settings: { ...(await settings()), meterStyle: 'bar-right', thresholds: [10] } });
      await optionsAt('data');
      dialogs.length = 0;
      await page.setInputFiles('#importFile', file);
      ok(await waitFor(async () => { const s = await settings(); return s.meterStyle === 'bar-left' && JSON.stringify(s.thresholds) === '[60,95]'; }), 'import did not restore the exported settings');
      ok(dialogs.length === 1, 'import should ask for confirmation once');
      eq(Object.entries((await settings()).weatherPlace).sort(), Object.entries(PLACE).sort(), 'import must keep the place');
      // bad files
      const before = JSON.stringify(await settings());
      for (const [n, body] of [['not-json', 'hello {'], ['wrong-app', '{"app":"other","settings":{}}'], ['no-settings', '{"app":"headroom"}']]) {
        const f = path.join(tmp, n + '.json'); fs.writeFileSync(f, body);
        await page.setInputFiles('#importFile', f);
        ok(await waitFor(async () => /not a valid|not an Headroom|too large/.test(await page.locator('#saved').innerText())), `bad file ${n}: no error shown (status: ${await page.locator('#saved').innerText()})`);
        eq(JSON.stringify(await settings()), before, `bad file ${n} changed the settings`);
      }
    });
    await check('restore defaults', async () => {
      await reset({ meterStyle: 'bar-right', notify: false, weatherStyle: 'fluid', thresholds: [20], weatherStrength: 0.4 });
      await optionsAt('data');
      await page.locator('[data-act="defaults"]').click();
      ok(await waitFor(async () => { const s = await settings(); return s.meterStyle === 'bar-top' && s.notify === true && s.weatherStyle === 'sky' && s.weatherStrength === 1 && JSON.stringify(s.thresholds) === '[75,90,100]'; }), 'defaults not restored');
    });
    await check('clear usage data', async () => {
      await reset();
      await setStore({ 'usage.claude': { a: 1 }, 'events.claude': [1], notified: { x: 1 }, 'debug.log': [] });
      await optionsAt('data');
      await page.locator('[data-act="clearData"]').click();
      ok(await waitFor(async () => { const a = await getStore(); return !('usage.claude' in a) && !('events.claude' in a) && !('notified' in a) && a.settings; }), 'usage data not cleared, or settings were lost');
    });
    await check('quota rule add, edit, invalid, delete', async () => {
      await reset();
      await optionsAt('limits');
      const prov = page.locator('#quotas .prov').first();
      const pid = await prov.getAttribute('data-provider');
      const n0 = await prov.locator('tr[data-id]').count();
      await prov.locator('[data-add-rule]').click();
      ok(await waitFor(async () => ((await settings()).quotas[pid] || []).length === n0 + 1), 'added rule not saved');
      eq(await prov.locator('tr[data-id]').count(), n0 + 1, 'rows after add');
      const last = prov.locator('tr[data-id]').last();
      await last.locator('[data-f="label"]').fill('My rule');
      await last.locator('[data-f="limit"]').fill('12');
      ok(await waitFor(async () => ((await settings()).quotas[pid] || []).some((r) => r.label === 'My rule' && r.limit === 12)), 'edited rule not saved');
      ok(await waitFor(async () => /rules?$/.test(await navText('limits'))), 'Limits summary');
      await last.locator('[data-f="pattern"]').fill('(');
      ok(await waitFor(async () => /not a valid pattern/.test(await page.locator('#saved').innerText())), 'invalid regex should show an error');
      ok(!((await settings()).quotas[pid] || []).some((r) => r.pattern === '('), 'invalid pattern was saved');
      await last.locator('[data-f="pattern"]').fill('opus');
      await last.locator('[data-del-rule]').click();
      ok(await waitFor(async () => ((await settings()).quotas[pid] || []).length === n0), 'deleted rule still stored');
      eq(await prov.locator('tr[data-id]').count(), n0, 'rows after delete');
    });
    await check('hash routing', async () => {
      await reset();
      await optionsAt('meter');
      eq(await page.locator('#main h1').innerText(), 'Meter', 'h1 for #meter');
      await page.evaluate(() => { location.hash = '#alerts'; });
      await page.waitForFunction(() => document.querySelector('#main h1').textContent === 'Notifications');
      await page.locator('#nav a[href="#sites"]').click();
      await page.waitForFunction(() => document.querySelector('#main h1').textContent === 'Other AI sites');
      eq(await page.evaluate(() => location.hash), '#sites', 'hash after clicking the sidebar');
      await optionsAt('nonsense');
      eq(await page.locator('#main h1').innerText(), 'Appearance', 'unknown hash -> Appearance (the first section; it used to be called Weather)');
    });
    await check('buttons: locate, search city, add site (invalid), copy/clear log', async () => {
      await reset();
      await optionsAt('weather');
      await page.locator('[data-act="locate"]').click();
      await page.waitForTimeout(600);
      await page.fill('#city', '');
      await page.locator('[data-act="search"]').click();
      ok(/Type a city/.test(await page.locator('#wmsg').innerText()), 'empty city message');
      await page.fill('#city', 'Kochi');
      await page.press('#city', 'Enter');
      ok(await waitFor(async () => /Search failed|No city/.test(await page.locator('#wmsg').innerText()), 5000), 'Enter in the city box should search (and say it failed offline)');
      await optionsAt('sites');
      await page.fill('#siteHost', 'not a host');
      await page.locator('[data-act="addSite"]').click();
      ok(/hostname/.test(await page.locator('#smsg').innerText()), 'invalid host message');
      await setStore({ 'debug.log': [{ t: Date.now(), provider: 'claude', kind: 'usage', url: 'https://x' }] });
      await optionsAt('help');
      await page.locator('[data-act="copyLog"]').click();
      await page.waitForTimeout(300);
      await page.locator('[data-act="clearLog"]').click();
      ok(await waitFor(async () => !('debug.log' in (await getStore('debug.log')))), 'log not cleared');
    });
    await check('escaping of user-controlled text', async () => {
      await reset({
        weatherPlace: XSS_PLACE, thresholds: [75],
        customSites: [{ host: 'chat.example.com', limit: 1, windowHours: 1 }],
        quotas: { chatgpt: [{ id: 'r1', label: '<i id="xss2">L</i>"><b id="xss3">', pattern: '<u id="xss4">', limit: 1, windowHours: 1 }] },
      });
      await setStore({ 'debug.log': [{ t: Date.now(), provider: '<s id="xss5">', kind: 'usage', url: '<s id="xss6">', body: '<s id="xss7">' }], 'weather.error': { error: '<s id="xss8">' }, 'weather.data': { t: Date.now() } });
      for (const p of PAGES) {
        await optionsAt(p);
        const bad = await page.evaluate(() => [...document.querySelectorAll('[id^="xss"]')].map((e) => e.id).concat(window.__xss ? ['__xss'] : []));
        eq(bad, [], 'injected markup on ' + p);
      }
      await optionsAt('weather'); await page.fill('#nav-q', '<b id="xss9">'); await page.waitForTimeout(200);
      eq(await page.evaluate(() => !!document.getElementById('xss9')), false, 'search text injected');
    });
    await check('S is never undefined: early events before load', async () => {
      // Fire every kind of event before storage has answered: nothing may throw.
      await reset();
      await page.goto('about:blank');
      await page.addInitScript(() => { if (location.search.includes('slow')) { const g = chrome.storage.local.get.bind(chrome.storage.local); chrome.storage.local.get = (...a) => new Promise((r) => setTimeout(() => g(...a).then(r), 700)); } });
      await page.goto(`${base}/options/options.html?slow#weather`);
      await page.waitForTimeout(100);
      await page.evaluate(() => { document.body.dispatchEvent(new Event('change', { bubbles: true })); document.body.dispatchEvent(new Event('input', { bubbles: true })); const f = document.querySelector('#nav-q'); if (f) { f.value = 'x'; f.dispatchEvent(new Event('input', { bubbles: true })); } });
      await page.waitForTimeout(1400);
    });

    await check('a change made just before the tab closes is still saved', async () => {
      await reset();
      const p2 = await ctx.newPage();
      await p2.goto(`${base}/options/options.html#meter`);
      await p2.waitForSelector('.page-h');
      await p2.evaluate(() => document.querySelector('input[data-k="meterStyle"][value="bar-left"]').click());
      await p2.close({ runBeforeUnload: true });
      ok(await waitFor(async () => (await settings()).meterStyle === 'bar-left', 2000), 'meterStyle was lost when the tab closed within the 300 ms save delay');
    });
    await check('a slow page render never overwrites a newer page', async () => {
      await reset();
      await page.goto('about:blank');
      await page.goto(`${base}/options/options.html#weather`);
      await page.waitForSelector('.page-h');
      await page.evaluate(() => { const g = chrome.storage.local.get.bind(chrome.storage.local); chrome.storage.local.get = (...a) => new Promise((r) => setTimeout(() => g(...a).then(r), 3000)); });
      await page.evaluate(() => document.querySelector('#nav a[href="#meter"]').click());
      await page.evaluate(() => document.querySelector('#nav a[href="#weather"]').click());
      await page.evaluate(() => document.querySelector('#nav a[href="#alerts"]').click());
      await page.waitForTimeout(3600);
      eq([await page.locator('#main h1').innerText(), await page.locator('#nav a[aria-current]').getAttribute('href')], ['Notifications', '#alerts'], 'page shown vs sidebar');
    });

    await check('keyboard: Tab reaches sidebar, switches, radios; focus ring visible; Space/Arrows work', async () => {
      await reset();
      await optionsAt('weather');
      const ring = () => page.evaluate(() => {
        const el = document.activeElement;
        if (!el || el === document.body) return null;
        const cands = [el, el.nextElementSibling, el.nextElementSibling && el.nextElementSibling.nextElementSibling, el.closest('.bgopt'), el.closest('.seg label')];
        const vis = cands.some((c) => { if (!c) return false; const s = getComputedStyle(c); return s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; });
        const key = el.getAttribute('data-k') || el.id || el.getAttribute('href') || el.tagName;
        return { key, type: el.type || el.tagName, vis, inNav: !!el.closest('#nav'), matches: el.matches(':focus-visible'), val: el.value };
      });
      await page.evaluate(() => { document.activeElement && document.activeElement.blur(); });
      const seen = [], bad = [];
      const want = { nav: false, search: false, sw: false, radio: false };
      for (let i = 0; i < 60 && !(want.nav && want.search && want.sw && want.radio); i++) {
        await page.keyboard.press('Tab');
        const r = await ring();
        if (!r) continue;
        seen.push(r.key);
        if (!r.vis || !r.matches) bad.push(r.key);
        if (r.inNav && r.type === 'A') want.nav = true;
        if (r.key === 'nav-q') want.search = true;
        if (r.key === 'weather' || r.key === 'frostedStrips') want.sw = true;
        if (r.type === 'radio') { want.radio = true; }
      }
      ok(want.nav && want.search && want.sw && want.radio, `Tab did not reach everything: ${JSON.stringify(want)} via ${seen.join(',')}`);
      ok(!bad.length, 'focused element without a visible ring: ' + [...new Set(bad)].join(', '));
      // Space toggles a switch
      await page.locator('input[data-k="frostedStrips"]').focus();
      await page.keyboard.press('Space');
      ok(await waitFor(async () => (await settings()).frostedStrips === true), 'Space did not toggle the switch');
      // Arrow keys move through a radio group and persist
      await optionsAt('meter');
      await page.locator('input[data-k="meterStyle"][value="bar-top"]').focus();
      await page.keyboard.press('ArrowRight');
      ok(await waitFor(async () => (await settings()).meterStyle === 'bar-bottom'), 'ArrowRight did not move the Position radio');
      // Enter on a section link opens it, focus stays on the sidebar
      await page.locator('#nav a[href="#data"]').focus();
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => document.querySelector('#main h1').textContent === 'Backup and data');
      eq(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('href')), '#data', 'focus after Enter on a sidebar link');
      // the page defines no Escape behaviour: pressing it must not throw or clear anything
      await page.keyboard.press('Escape');
    });
    await check('keyboard: Welcome links and focus ring', async () => {
      await open('welcome/welcome.html', 1280, 'dark');
      const bad = [];
      for (let i = 0; i < 16; i++) {
        await page.keyboard.press('Tab');
        const r = await page.evaluate(() => { const el = document.activeElement; if (!el || el === document.body) return null; const s = getComputedStyle(el); return { t: (el.textContent || '').trim().slice(0, 30), vis: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 || s.boxShadow !== 'none' }; });
        if (r && !r.vis) bad.push(r.t);
      }
      ok(!bad.length, 'welcome focus ring missing on: ' + bad.join(' | '));
    });
    await check('no timers left after a re-render storm (render count stays bounded)', async () => {
      await reset();
      await optionsAt('weather');
      const n = await page.evaluate(async () => { let c = 0; const mo = new MutationObserver(() => c++); mo.observe(document.querySelector('#main'), { childList: true }); await new Promise((r) => setTimeout(r, 1500)); mo.disconnect(); return c; });
      eq(n, 0, 'idle page keeps re-rendering');
    });
  }
} catch (e) {
  results._errors.push('HARNESS: ' + (e.stack || e));
} finally {
  try { await ctx.close(); } catch {}
  for (const d of [user, tmp]) try { fs.rmSync(d, { recursive: true, force: true }); } catch {}
}
const fnFail = Object.entries(results.functional).filter(([, v]) => v !== 'ok');
results._summary = { loads: results.matrix.loads, matrixFailures: results.matrix.failures.length, matrixWarnings: results.matrix.warnings.length, functionalChecks: Object.keys(results.functional).length, functionalFailures: fnFail.length, errors: results._errors.length };
console.log(JSON.stringify(results, null, json ? 0 : 2));
process.exit(results._errors.length || results.matrix.failures.length || fnFail.length ? 1 : 0);
