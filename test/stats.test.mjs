import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// stats.js is loaded on its own: it only needs globalThis.Headroom and (for the storage calls) chrome.storage
const load = (store = {}) => {
  const AM = {};
  const chrome = { storage: { local: {
    get: async (k) => (k == null ? { ...store } : { [k]: store[k] }),
    set: async (o) => { Object.assign(store, JSON.parse(JSON.stringify(o))); },
    remove: async (k) => { delete store[k]; },
  } } };
  vm.runInNewContext(readFileSync(new URL('../src/core/stats.js', import.meta.url), 'utf8'), { globalThis: { Headroom: AM }, chrome, Date, Math, Object, Array, JSON, Number, String, isFinite, Promise });
  return { AM, store };
};
const plain = (v) => JSON.parse(JSON.stringify(v));
const at = (y, m, d, h = 12) => new Date(y, m - 1, d, h, 0, 0).getTime();

test('add counts a message on its day, hour and model; move re-labels it', () => {
  const { AM } = load();
  const s = AM.stats.clean(null);
  AM.stats.add(s, 'claude', 'opus', at(2026, 11, 3, 9));
  AM.stats.add(s, 'claude', 'opus', at(2026, 11, 3, 9));
  AM.stats.add(s, 'chatgpt', '', at(2026, 11, 3, 22));
  const d = s.days['2026-11-03'];
  assert.equal(d.claude.n, 2); assert.equal(d.claude.h[9], 2); assert.equal(d.claude.m.opus, 2);
  assert.equal(d.chatgpt.m.default, 1, 'no model name reads as "default"');
  AM.stats.move(s, 'claude', at(2026, 11, 3, 9), 'opus', 'sonnet');
  assert.deepEqual(plain(d.claude.m), { opus: 1, sonnet: 1 });
  AM.stats.move(s, 'claude', at(2026, 11, 3, 9), 'nope', 'x');
  assert.equal(d.claude.m.x, undefined, 'moving a model that was not counted changes nothing');
});

test('clean rebuilds anything read from storage and drops junk', () => {
  const { AM } = load();
  const s = AM.stats.clean({ days: { '2026-11-03': { claude: { n: 99, h: [1, 'x', -4], m: { a: 2, b: 'z' } }, '__proto__': { n: 1 }, 'bad key!': { n: 3 } }, 'garbage': { claude: { n: 1 } }, '2026-11-04': 'x' }, hits: [{ t: 5, p: 'claude', v: 90, l: 'x' }, { t: 'a' }, null], v: 7 });
  assert.deepEqual(Object.keys(s.days), ['2026-11-03']);
  assert.equal(s.days['2026-11-03'].claude.n, 1, 'n is recomputed from the hours, not trusted');
  assert.equal(s.hits.length, 1);
  assert.deepEqual(plain(AM.stats.clean('nope')), { v: 1, since: 0, seeded: false, days: {}, hits: [], live: {}, imp: {} });
});

test('query: totals, previous period, ranks, hours, streaks and the weekday-hour grid', () => {
  const { AM } = load();
  const s = AM.stats.clean(null);
  const now = at(2026, 11, 20, 15); // a Friday
  for (const [d, h, p, m] of [[20, 9, 'claude', 'a'], [20, 9, 'claude', 'a'], [20, 14, 'chatgpt', 'g'], [19, 9, 'claude', 'b'], [18, 9, 'claude', 'a'], [10, 20, 'claude', 'a']]) AM.stats.add(s, p, m, at(2026, 11, d, h));
  AM.stats.add(s, 'claude', 'a', at(2026, 11, 2, 9)); // outside the 7 days, inside the previous 7
  AM.stats.pushHit(s, 'claude', 'Weekly', 90, at(2026, 11, 19)); AM.stats.pushHit(s, 'claude', 'Weekly', 100, at(2026, 11, 1));
  const q = AM.stats.query(s, 7, now);
  assert.equal(q.days.length, 7); assert.equal(q.days[6].date, '2026-11-20');
  assert.equal(q.total, 5); assert.equal(q.prev, 1, 'the 7 days before: only the 10th (the 2nd is older than that)');
  assert.deepEqual(q.byProvider.map((x) => x.p + x.n), ['claude4', 'chatgpt1']);
  assert.equal(q.peakHour, 9); assert.equal(q.peakWeekday, 4, 'Friday (Monday = 0)');
  assert.equal(q.heat[4][9], 2); assert.equal(q.heat[4][14], 1);
  assert.equal(q.activeDays, 3); assert.equal(q.streak, 3); assert.equal(q.longestStreak, 3);
  assert.equal(q.busiest.date, '2026-11-20');
  assert.deepEqual(q.models.map((m) => m.p + ':' + m.m + ':' + m.n), ['claude:a:3', 'chatgpt:g:1', 'claude:b:1']);
  assert.deepEqual(plain(q.pressure), { claude: { 90: 1 } }, 'only the crossing inside the period counts');
  assert.equal(q.hasAny, true);
  const empty = AM.stats.query(AM.stats.clean(null), 30, now);
  assert.equal(empty.total, 0); assert.equal(empty.peakHour, -1); assert.equal(empty.hasAny, false); assert.equal(empty.streak, 0);
});

test('the streak is not broken by a day that has not started yet', () => {
  const { AM } = load();
  const s = AM.stats.clean(null), now = at(2026, 11, 20, 8);
  AM.stats.add(s, 'claude', '', at(2026, 11, 19)); AM.stats.add(s, 'claude', '', at(2026, 11, 18));
  assert.equal(AM.stats.query(s, 30, now).streak, 2);
});

test('record seeds from the counted events the first time and never double counts', async () => {
  const t = at(2026, 11, 20, 10);
  const { AM, store } = load({ 'events.chatgpt': [{ t: t - 5000, m: 'gpt-5' }, { t, m: 'gpt-5' }] });
  await AM.stats.record('chatgpt', 'gpt-5', t); // already among the events: not added twice
  let s = await AM.stats.read();
  assert.equal(s.seeded, true); assert.equal(s.days['2026-11-20'].chatgpt.n, 2);
  await AM.stats.record('chatgpt', 'gpt-5', t + 60000);
  s = await AM.stats.read(); assert.equal(s.days['2026-11-20'].chatgpt.n, 3);
  // a site that keeps no events (Claude) adds its own message
  await AM.stats.record('claude', 'opus', t); s = await AM.stats.read();
  assert.equal(s.days['2026-11-20'].claude.n, 1);
  await AM.stats.relabel('claude', t, 'opus', 'sonnet'); s = await AM.stats.read();
  assert.deepEqual(plain(s.days['2026-11-20'].claude.m), { sonnet: 1 });
  await AM.stats.hit('claude', 'Weekly', 90); s = await AM.stats.read(); assert.equal(s.hits.length, 1);
  await AM.stats.clear(); assert.deepEqual(plain(store['stats.v1']), { v: 1, since: 0, seeded: true, days: {}, hits: [], live: {}, imp: {} });
  await AM.stats.record('chatgpt', 'x', t + 120000); s = await AM.stats.read(); assert.equal(Object.keys(s.days).length, 1, 'after clearing, the old counters are not brought back');
});

test('csv has one row per day and site, and escapes the model name', () => {
  const { AM } = load();
  const s = AM.stats.clean(null);
  AM.stats.add(s, 'claude', 'a "quoted" model', at(2026, 11, 3));
  assert.equal(AM.stats.csv(s), 'date,site,messages,top_model\n2026-11-03,claude,1,"a ""quoted"" model"\n');
});

test('old days are pruned after 400 days and the model list per day is capped', async () => {
  const { AM } = load();
  const s = AM.stats.clean(null);
  for (let i = 0; i < 40; i++) AM.stats.add(s, 'claude', 'm' + i, at(2026, 11, 3));
  assert.ok(Object.keys(s.days['2026-11-03'].claude.m).length <= 25, 'at most 24 models and an "other" bucket');
  assert.ok(s.days['2026-11-03'].claude.m.other >= 1);
});

test('a Claude send is counted in the stats, with its model; other requests are not', async () => {
  const { loadAdapter } = await import('./harness.mjs');
  const calls = [];
  const h = loadAdapter('src/adapters/claude.js');
  h.AM.stats = { record: (...a) => calls.push(a) };
  h.AM.safeJSON = h.AM.safeJSON || ((s) => JSON.parse(s));
  const onReq = h.requests[0];
  assert.ok(onReq, 'the adapter listens to requests');
  onReq({ method: 'POST', url: 'https://claude.ai/api/organizations/o/chat_conversations/c/completion', body: '{"model":"claude-opus-4","prompt":"never stored"}' });
  onReq({ method: 'GET', url: 'https://claude.ai/api/organizations/o/chat_conversations/c/completion' });
  onReq({ method: 'POST', url: 'https://claude.ai/api/organizations/o/chat_conversations/c/retry_completion' });
  assert.deepEqual(calls, [['claude', 'claude-opus-4']]);
});

test('importing the site own history adds only what came before live counting, and only once', async () => {
  const { AM } = load();
  const s = AM.stats.clean(null);
  AM.stats.add(s, 'claude', 'live', at(2026, 11, 20, 10)); // live counting began here
  const events = [{ t: at(2026, 11, 10, 9), m: 'opus' }, { t: at(2026, 11, 10, 9), m: 'opus' }, { t: at(2026, 11, 19, 22), m: 'sonnet' }, { t: at(2026, 11, 20, 11), m: 'late' }, { t: 'x' }, null];
  assert.equal(AM.stats.importInto(s, 'claude', events, at(2026, 12, 1)), 3, 'the 20th at 11:00 is after live counting began: already counted live');
  assert.equal(s.days['2026-11-10'].claude.n, 2); assert.equal(s.days['2026-11-19'].claude.h[22], 1);
  assert.equal(s.live.claude, at(2026, 11, 20, 10), 'imported history does not move the live start');
  assert.equal(AM.stats.importInto(s, 'claude', events, at(2026, 12, 1)), 0, 'a second import does nothing');
  assert.equal(s.imp.claude.n, 3);
  const q = AM.stats.query(s, 30, at(2026, 12, 1)); assert.ok(q.imp.claude);
  const t = AM.stats.clean(null); // no live counting yet: everything in the past is history
  assert.equal(AM.stats.importInto(t, 'claude', events, at(2026, 12, 1)), 4);
  assert.equal(t.live.claude, undefined);
});
