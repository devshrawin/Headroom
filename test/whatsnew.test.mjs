import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { makeStorage, loadBackground } from './chrome-stub.mjs';
import { loadWidget } from './dom-stub.mjs';

const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
function load(initial = {}) {
  const storage = makeStorage(initial);
  const ctx = vm.createContext({ console, chrome: { storage: { local: storage } } });
  for (const f of ['src/core/quotas.js', 'src/core/whatsnew.js']) vm.runInContext(read(f), ctx, { filename: f });
  return { WN: ctx.Headroom.whatsNew, AM: ctx.Headroom, storage };
}
const plain = (v) => JSON.parse(JSON.stringify(v));
const ids = (s) => [...s.pending];

test('versions compare numerically; only a new major or minor is "worth a tab"', () => {
  const { WN } = load();
  assert.ok(WN.verCmp('2.1.10', '2.1.9') > 0 && WN.verCmp('2.2.0', '2.10.0') < 0 && WN.verCmp('2.1.1', '2.1.1') === 0);
  assert.ok(WN.verCmp('nonsense', '1.0.0') < 0, 'not a version = older than everything');
  assert.equal(WN.minorChanged('2.1.1', '2.2.0'), true);
  assert.equal(WN.minorChanged('2.2.0', '2.2.1'), false, 'a patch is not');
  assert.equal(WN.minorChanged('1.9.9', '2.0.0'), true);
  assert.equal(WN.minorChanged(undefined, '2.2.0'), false);
});

test('every entry has what Settings needs, and ids are unique', () => {
  const { AM } = load();
  const seen = new Set();
  for (const x of AM.WHATS_NEW) {
    assert.ok(x.id && !seen.has(x.id), 'unique id ' + x.id); seen.add(x.id);
    assert.match(x.since, /^\d+\.\d+\.\d+$/);
    assert.ok(x.title && x.text && ['weather', 'meter', 'stats', 'new'].includes(x.page), x.id);
  }
  // newest first
  for (let i = 1; i < AM.WHATS_NEW.length; i++) assert.ok(AM.whatsNew.verCmp(AM.WHATS_NEW[i - 1].since, AM.WHATS_NEW[i].since) >= 0, 'newest first: ' + AM.WHATS_NEW[i].id);
});

test('a fresh install has seen everything: nothing is new', async () => {
  const { WN, storage } = load();
  await WN.onInstall();
  const s = await WN.load();
  assert.deepEqual(ids(s), []);
  assert.equal(Object.keys(storage.data.whatsnew.seen).length, load().AM.WHATS_NEW.length);
});

test('an update from 2.1.1 makes what came after it pending; an older version gets more', async () => {
  let t = load(); await t.WN.onInstall();
  let s = await t.WN.onUpdate('2.1.1');
  assert.deepEqual(ids(s), []); // installed state had seen all (same list)
  t = load(); // a user who had the old version: no stored state at all
  s = await t.WN.onUpdate('2.1.1');
  assert.deepEqual(ids(s).sort(), ['backgrounds', 'whats-new']);
  t = load();
  s = await t.WN.onUpdate('2.0.1');
  assert.ok(ids(s).includes('stats') && ids(s).includes('bar-effects') && ids(s).includes('backgrounds'));
  assert.ok(s.titles.length <= 4);
  t = load();
  s = await t.WN.onUpdate(undefined);
  assert.equal(s.pending.length, t.AM.WHATS_NEW.length, 'no known previous version: all of it');
});

test('looking at things clears them one at a time, and the dismissed panel line comes back on the next update', async () => {
  const t = load();
  let s = await t.WN.onUpdate('2.0.1');
  const n = s.pending.length;
  s = await t.WN.markSeen(['backgrounds']);
  assert.equal(s.pending.length, n - 1); assert.ok(!s.pending.includes('backgrounds'));
  s = await t.WN.dismissPanel(); assert.equal(s.panelDismissed, true);
  s = await t.WN.onUpdate('2.2.0'); assert.equal(s.panelDismissed, false, 'a new update shows the line again');
  s = await t.WN.markAllSeen(); assert.deepEqual(ids(s), []);
  const again = await t.WN.onUpdate('2.0.1'); assert.deepEqual(ids(again), [], 'seen stays seen');
});

test('stored state that is wrong is cleaned: unknown ids, bad types', () => {
  const { WN } = load();
  const s = WN.clean({ seen: { snake: true, nope: true, stats: 'yes' }, pending: ['snake', 'stats', 'ghost', 5, 'stats'], panelDismissed: 'x' });
  assert.deepEqual(plain(Object.keys(s.seen)), ['snake']);
  assert.deepEqual(plain(s.pending), ['stats']);
  assert.equal(s.panelDismissed, false);
  assert.deepEqual(plain(WN.clean(null).pending), []);
});

// ---- the background: install, update, patch, the badge ----
const badgeText = (bg) => bg.badges.filter((b) => 'text' in b).at(-1)?.text;

test('install: the welcome tab only, no NEW badge, nothing pending', async () => {
  const bg = loadBackground({ version: '2.2.0' });
  await bg.listeners.installed[0]({ reason: 'install' }); await bg.settle();
  assert.deepEqual(bg.tabsCreated.map((t) => t.url).filter((u) => /whatsnew|options/.test(u)), []);
  assert.ok(!bg.storage.data.whatsnew.pending.length);
  assert.ok(badgeText(bg) === '' || badgeText(bg) === undefined);
});

test('a minor update sets the NEW badge and opens What\'s new in a background tab', async () => {
  const bg = loadBackground({ version: '2.2.0' });
  await bg.listeners.installed[0]({ reason: 'update', previousVersion: '2.1.1' }); await bg.settle();
  assert.ok(bg.storage.data.whatsnew.pending.includes('backgrounds'));
  assert.equal(badgeText(bg), 'NEW');
  const tab = bg.tabsCreated.find((t) => /options\.html#new$/.test(t.url));
  assert.ok(tab, 'opened Settings at the What\'s new page');
  assert.equal(tab.active, false, 'in the background: it never steals the focus');
});

test('a patch update only sets the badge: no tab', async () => {
  const bg = loadBackground({ version: '2.2.1' });
  await bg.listeners.installed[0]({ reason: 'update', previousVersion: '2.2.0' }); await bg.settle();
  assert.equal(bg.tabsCreated.filter((t) => /options/.test(t.url)).length, 0);
});

test('the badge goes away when everything has been seen', async () => {
  const bg = loadBackground({ version: '2.2.0' });
  await bg.listeners.installed[0]({ reason: 'update', previousVersion: '2.1.1' }); await bg.settle();
  assert.equal(badgeText(bg), 'NEW');
  const all = Object.fromEntries(bg.AM.WHATS_NEW.map((x) => [x.id, true]));
  await bg.storage.set({ whatsnew: { v: 1, seen: all, pending: [], titles: [], panelDismissed: false } });
  for (const fn of bg.listeners.storageChanged) fn({ whatsnew: { newValue: { pending: [] } } }, 'local');
  await bg.settle();
  assert.equal(badgeText(bg), '');
});

test('the details panel line: shows the titles, goes when dismissed, and its button asks for the What\'s new page', () => {
  const w = loadWidget();
  const sent = [];
  w.sandbox.chrome.runtime.sendMessage = (m) => sent.push(m);
  w.AM.whatsNewState = { v: 1, seen: {}, pending: ['backgrounds'], titles: ['Nine new backgrounds'], panelDismissed: false };
  w.update('Claude', [{ id: 'm', label: 'Session', pct: 10, source: 'real' }], {});
  w.click();
  assert.match(w.panelText(), /Nine new backgrounds/);
  w.root.byClass('wn-go')[0].fire('click');
  assert.deepEqual(plain(sent.at(-1)), { type: 'headroom:openSettings', page: 'new' });
  const w2 = loadWidget();
  w2.AM.whatsNewState = { v: 1, seen: {}, pending: ['backgrounds'], titles: ['x'], panelDismissed: true };
  w2.update('Claude', [{ id: 'm', label: 'Session', pct: 10, source: 'real' }], {}); w2.click();
  assert.equal(w2.root.byClass('wn').length, 0, 'dismissed: gone');
});
