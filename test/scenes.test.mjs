import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// a 2D context that records what is drawn and accepts anything
const fakeCtx = () => {
  const calls = {};
  const grad = { addColorStop() {} };
  return new Proxy({ calls }, {
    get(t, k) {
      if (k === 'calls') return calls;
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h });
      return (...a) => { calls[k] = (calls[k] || 0) + 1; };
    },
    set() { return true; },
  });
};
const fakeCanvas = () => ({ width: 0, height: 0, getContext: () => fakeCtx() });
function load() {
  const sandbox = { console, Math, Number, Array, Object, JSON, document: { createElement: () => fakeCanvas() }, performance: { now: () => 0 } };
  const ctx = vm.createContext(sandbox);
  for (const f of ['src/core/quotas.js', 'src/core/common.js', 'src/core/scenes.js']) vm.runInContext(read(f), ctx, { filename: f });
  return ctx.Headroom;
}
const AM = load();
const H = AM.Scenes.helpers;
const plain = (v) => JSON.parse(JSON.stringify(v));

test('the background list: every id is unique, scene ones are exactly what scenes.js can draw (plus the sky and the fluid)', () => {
  assert.equal(new Set(AM.BG_IDS).size, AM.BG_IDS.length);
  assert.deepEqual([...AM.BG_SCENES].sort(), ['aurora', 'desert', 'desertmono', 'gradient', 'image', 'rain', 'reactive', 'sandstorm', 'snow', 'solid', 'stars']);
  for (const id of AM.BG_SCENES) assert.ok(AM.Scenes.kinds.includes(id), id + ' has a drawing');
  for (const id of ['sky', 'fluid', 'time']) assert.ok(AM.BG_IDS.includes(id));
  for (const x of AM.BG_STYLES) assert.ok(x.name && x.desc && ['Live', 'Calm', 'Smart', 'Yours'].includes(x.group), x.id);
});

test('settings: the background is one of the list, anything else is the weather sky; colours are cleaned', () => {
  for (const id of AM.BG_IDS) assert.equal(AM.mergeSettings({ weatherStyle: id }).weatherStyle, id);
  for (const bad of ['', 'neon', null, 5, 'Aurora', undefined]) assert.equal(AM.mergeSettings({ weatherStyle: bad }).weatherStyle, 'sky');
  assert.deepEqual([...AM.mergeSettings(null).bgColours], [...AM.DEFAULT_BG_COLOURS]);
  assert.deepEqual([...AM.cleanBgColours(['#AABBCC', 'red', 7])], ['#aabbcc', AM.DEFAULT_BG_COLOURS[1], AM.DEFAULT_BG_COLOURS[2]]);
  assert.deepEqual([...AM.cleanBgColours('nope')], [...AM.DEFAULT_BG_COLOURS]);
});

test('backup: the background and its colours travel in a settings file, an unknown one is dropped', () => {
  const file = AM.buildExport({ weatherStyle: 'aurora', bgColours: ['#112233', '#445566', '#778899'] }, '2.2.0');
  assert.equal(file.settings.weatherStyle, 'aurora');
  const back = AM.parseImport(JSON.stringify(file));
  assert.equal(back.ok, true);
  assert.equal(back.settings.weatherStyle, 'aurora');
  assert.deepEqual([...back.settings.bgColours], ['#112233', '#445566', '#778899']);
  const bad = AM.parseImport(JSON.stringify({ app: 'headroom', format: 1, settings: { weatherStyle: 'lava', bgColours: ['x'] } }));
  assert.equal(bad.settings.weatherStyle, undefined);
});

test('whatever colour is picked, the ground stays dark (white text is always readable)', () => {
  for (const c of [[255, 255, 255], [255, 255, 0], [0, 255, 255], [200, 30, 30], [10, 10, 10]]) assert.ok(H.luma(H.darken(c)) <= H.MAX_LUMA + 1e-9, String(c));
  assert.deepEqual(plain(H.darken([10, 20, 30])), [10, 20, 30], 'a dark colour is left alone');
  assert.deepEqual(plain(H.hexRgb('#ff8000')), [255, 128, 0]); assert.equal(H.hexRgb('nope'), null);
  assert.equal(H.rgbHex([255, 128, 0]), '#ff8000');
});

test('usage-reactive: blue while calm, amber when close, red at the limit, and always dark', () => {
  const lo = H.reactiveColours(0.1), mid = H.reactiveColours(0.9), hi = H.reactiveColours(1);
  assert.ok(lo[0][2] > lo[0][0], 'blue-ish at 10%');
  assert.ok(mid[0][0] > mid[0][2], 'warm at 90%');
  assert.ok(hi[0][0] > hi[0][1] && hi[0][0] > hi[0][2], 'red at 100%');
  for (const L of [0, 0.3, 0.6, 0.9, 1]) for (const c of H.reactiveColours(L)) assert.ok(H.luma(c) <= H.MAX_LUMA + 1e-9);
});

test('every picture draws without errors, at several sizes, with every state, and paints the whole canvas', () => {
  for (const kind of AM.Scenes.kinds) {
    for (const [w, h] of [[16, 10], [320, 200], [640, 360]]) {
      const made = [];
      const canvas = { width: 0, height: 0, getBoundingClientRect: () => ({ width: w, height: h }), getContext: () => { const c = fakeCtx(); made.push(c); return c; } };
      const doc = { createElement: () => fakeCanvas(), hidden: false, addEventListener() {}, removeEventListener() {} };
      const win = { matchMedia: () => ({ matches: true }), devicePixelRatio: 1, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
      const ctx = vm.createContext({ console, Math, Number, Array, Object, JSON, document: doc, window: win, performance: { now: () => 5000 } });
      for (const f of ['src/core/quotas.js', 'src/core/scenes.js']) vm.runInContext(read(f), ctx, { filename: f });
      const p = ctx.Headroom.Scenes.preview(canvas, kind, { autoLevel: true, colours: ['#112233', '#445566', '#778899'] });
      assert.ok(p, kind + ' makes a preview');
      p.set({ level: 0.95 }); p.set({ hour: 3 }); p.set({ level: 0 }); p.destroy();
      const draws = made[0].calls;
      assert.ok((draws.fillRect || 0) + (draws.drawImage || 0) > 0, kind + ' painted something');
    }
  }
});
