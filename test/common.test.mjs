import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = vm.createContext({ console });
for (const f of ['src/core/quotas.js', 'src/core/common.js']) {
  vm.runInContext(readFileSync(new URL('../' + f, import.meta.url), 'utf8'), ctx, { filename: f });
}
const AM = ctx.Headroom;
const NOW = Date.UTC(2026, 8, 26, 10, 0, 0);
const plain = (v) => JSON.parse(JSON.stringify(v));

test('pctOf handles pct, used/limit, remaining/limit', () => {
  assert.equal(AM.pctOf({ pct: 42 }), 42);
  assert.equal(AM.pctOf({ pct: 140 }), 100);
  assert.equal(AM.pctOf({ used: 40, limit: 160 }), 25);
  assert.equal(AM.pctOf({ remaining: 30, limit: 40 }), 25);
  assert.equal(AM.pctOf({ used: 5 }), null);
});

test('toTime parses ISO, epoch seconds, ms, relative seconds', () => {
  assert.equal(AM.toTime('2026-09-26T12:00:00Z'), Date.UTC(2026, 8, 26, 12));
  assert.equal(AM.toTime(1790000000), 1790000000000);
  assert.equal(AM.toTime(1790000000000), 1790000000000);
  assert.equal(AM.toTime(120, 'rel', NOW), NOW + 120000);
  assert.equal(AM.toTime(null), undefined);
});

test('findLimits: ChatGPT limits_progress shape', () => {
  const ms = plain(AM.findLimits([
    { feature_name: 'deep_research', remaining: 12, reset_after: '2026-10-01T00:00:00Z' },
    { feature_name: 'image_gen', remaining: 3 },
  ], { now: NOW }));
  assert.equal(ms.length, 2);
  assert.equal(ms[0].label, 'Deep Research');
  assert.equal(ms[0].remaining, 12);
  assert.equal(ms[0].resetAt, Date.UTC(2026, 9, 1));
  assert.equal(ms[1].label, 'Image Gen');
});

test('findLimits: Grok rate-limits shape with label hint', () => {
  const ms = plain(AM.findLimits({ windowSizeSeconds: 7200, remainingQueries: 15, totalQueries: 20, waitTimeSeconds: 600 }, { label: 'grok-4', now: NOW }));
  assert.equal(ms.length, 1);
  assert.deepEqual([ms[0].label, ms[0].remaining, ms[0].limit, ms[0].used], ['grok-4', 15, 20, 5]);
  assert.equal(ms[0].resetAt, NOW + 600000);
  assert.equal(AM.pctOf(ms[0]), 25);
});

test('findLimits: multiple remaining_* keys in one object', () => {
  const ms = plain(AM.findLimits({ user: { remaining_pro: 280, remaining_research: 4 } }));
  assert.deepEqual(ms.map((m) => m.label), ['Pro', 'Research']);
});

test('findLimits ignores unrelated JSON', () => {
  assert.equal(AM.findLimits({ id: 1, name: 'x', items: [{ count: 3 }] }).length, 0);
});

test('countMeters: first match wins, rolling window, limit 0 = count only', () => {
  const H = 3600e3;
  const events = [
    { t: NOW - 4 * H, m: 'gpt-5' },
    { t: NOW - 2 * H, m: 'gpt-5' },
    { t: NOW - 1 * H, m: 'auto' },
    { t: NOW - 1 * H, m: 'gpt-5-thinking' },
  ];
  const ms = plain(AM.countMeters(events, AM.DEFAULT_QUOTAS.chatgpt, NOW));
  const thinking = ms.find((m) => m.id === 'thinking');
  const msgs = ms.find((m) => m.id === 'messages');
  assert.equal(thinking.used, 1);
  assert.equal(msgs.used, 2);
  assert.equal(msgs.limit, 160);
  assert.equal(msgs.resetAt, NOW - 2 * H + 3 * H);

  const counts = plain(AM.countMeters([{ t: NOW, m: '' }], [{ id: 'q', label: 'Q', pattern: '.*', limit: 0, windowHours: 24 }], NOW));
  assert.equal(counts[0].used, 1);
  assert.equal(counts[0].limit, undefined);
  assert.equal(AM.pctOf(counts[0]), null);
});

test('countMeters survives a bad regex', () => {
  const ms = AM.countMeters([{ t: NOW, m: 'x' }], [{ id: 'a', label: 'A', pattern: '(', limit: 5, windowHours: 1 }], NOW);
  assert.equal(ms[0].used, 1);
});

test('parseReset: relative, 12h and 24h clock', () => {
  assert.equal(AM.parseReset('Try again in 3 hours', NOW), NOW + 3 * 3600e3);
  assert.equal(AM.parseReset('resets in 45 minutes', NOW), NOW + 45 * 60e3);
  const local = new Date(NOW);
  const pm = new Date(local); pm.setHours(17, 0, 0, 0);
  if (pm.getTime() <= NOW) pm.setDate(pm.getDate() + 1);
  assert.equal(AM.parseReset('Your limit resets at 5:00 PM', NOW), pm.getTime());
  const h = new Date(local); h.setHours(local.getHours(), 0, 0, 0);
  assert.ok(AM.parseReset(`until ${String(local.getHours()).padStart(2, '0')}:00`, NOW) > NOW);
  assert.equal(AM.parseReset('no time here', NOW), undefined);
});

test('providerForHost matches subdomains', () => {
  assert.equal(AM.providerForHost('www.perplexity.ai').id, 'perplexity');
  assert.equal(AM.providerForHost('chat.openai.com').id, 'chatgpt');
  assert.equal(AM.providerForHost('example.com'), undefined);
});

test('mergeSettings keeps defaults for missing providers', () => {
  const s = AM.mergeSettings({ widget: false, quotas: { gemini: [] } });
  assert.equal(s.widget, false);
  assert.equal(s.notify, true);
  assert.equal(s.quotas.gemini.length, 0);
  assert.equal(s.quotas.chatgpt.length, 2);
});

test('primaryMeter prefers the session window over a fuller weekly one', () => {
  const session = { id: 'five_hour', label: 'Session (5h)', pct: 1 };
  const weekly = { id: 'seven_day', label: 'Weekly', pct: 15 };
  assert.equal(AM.primaryMeter([weekly, session]).id, 'five_hour');
  assert.equal(AM.primaryMeter([{ id: 'codex-604800', label: 'Codex · Weekly', pct: 50 }, { id: 'codex-18000', label: 'Codex · 5h', pct: 2 }]).id, 'codex-18000');
  assert.equal(AM.primaryMeter([{ id: 'messages', label: 'Messages', used: 3, limit: 160, windowHours: 3 }, { id: 'thinking', label: 'Thinking', used: 900, limit: 3000, windowHours: 168 }]).id, 'messages');
});

test('primaryMeter switches to whatever limit is exhausted', () => {
  const ms = [{ id: 'five_hour', label: 'Session (5h)', pct: 30 }, { id: 'seven_day', label: 'Weekly', pct: 100 }];
  assert.equal(AM.primaryMeter(ms).id, 'seven_day');
  assert.equal(AM.primaryMeter([]), null);
  assert.equal(AM.sortMeters([ms[1], ms[0]])[0].id, 'five_hour');
});

test('primaryMeter ignores a maxed-out secondary bucket', () => {
  const ms = [
    { id: 'five_hour', label: 'Session (5h)', pct: 2 },
    { id: 'seven_day', label: 'Weekly', pct: 22 },
    { id: 'nimbus_quill', label: 'Nimbus Quill', pct: 100, secondary: true },
  ];
  assert.equal(AM.primaryMeter(ms).id, 'five_hour');
  assert.equal(AM.primaryMeter([{ id: 'x', pct: 100, secondary: true }]).id, 'x');
});

test('formatDuration', () => {
  assert.equal(AM.formatDuration(30 * 60e3), '30m');
  assert.equal(AM.formatDuration(90 * 60e3), '1h 30m');
  assert.equal(AM.formatDuration(3 * 86400e3), '3d 0h');
  assert.equal(AM.formatDuration(-5), 'now');
});

test('isLimitEndpoint: a 429 counts only on a provider\'s send or usage endpoints', () => {
  const ok = [
    'https://claude.ai/api/organizations/o1/chat_conversations/c1/completion',
    'https://claude.ai/api/organizations/o1/usage',
    'https://chatgpt.com/backend-api/f/conversation',
    'https://chatgpt.com/backend-api/wham/usage',
    'https://gemini.google.com/_/BardChatUi/data/assistant.lamda.BardFrontendService/StreamGenerate?bl=x',
    'https://grok.com/rest/app-chat/conversations/new',
    'https://grok.com/rest/rate-limits',
    'https://www.perplexity.ai/rest/sse/perplexity_ask',
    'https://www.kimi.com/apiv2/kimi.gateway.membership.v2.MembershipService/GetSubscription',
  ];
  for (const url of ok) assert.equal(AM.isLimitEndpoint({ url, method: 'POST', body: '' }), true, url);
  const no = [
    'https://claude.ai/api/bootstrap/features',
    'https://chatgpt.com/ces/v1/flags',
    'https://claude.ai/api/organizations/o1/chat_conversations/c1/title',
    'https://example.com/flags/evaluate',
  ];
  for (const url of no) assert.equal(AM.isLimitEndpoint({ url, method: 'GET', body: '' }), false, url);
  assert.equal(AM.isLimitEndpoint(null), false);
  assert.equal(AM.isLimitEndpoint({ url: 5 }), false);
});

test('parseReset understands weekday names and "tomorrow"', () => {
  // NOW is Saturday 26 Sep 2026, 10:00 UTC; compare in local time so the test does not depend on the machine's zone
  const now = new Date(2026, 8, 26, 10, 0, 0).getTime(); // Saturday 10:00 local
  const day0 = (t) => new Date(new Date(t).getFullYear(), new Date(t).getMonth(), new Date(t).getDate()).getTime();
  const at = (t) => { const d = new Date(t); return [d.getDay(), d.getHours(), d.getMinutes(), Math.round((day0(t) - day0(now)) / 864e5)]; }; // [weekday, hour, minute, calendar days from now]
  assert.deepEqual(at(AM.parseReset('Your limit resets Monday 9 AM', now)), [1, 9, 0, 2]);
  assert.deepEqual(at(AM.parseReset('resets on Fri at 17:30', now)), [5, 17, 30, 6]);
  assert.deepEqual(at(AM.parseReset('Resets Saturday 9:00 AM', now)), [6, 9, 0, 7], 'a time already past today means next week');
  assert.deepEqual(at(AM.parseReset('resets Saturday 11 PM', now)), [6, 23, 0, 0], 'later today stays today');
  assert.deepEqual(at(AM.parseReset('resets tomorrow at 9 AM', now)), [0, 9, 0, 1]);
  assert.deepEqual(at(AM.parseReset('resets Wednesday', now)), [3, 0, 0, 4], 'no time of day: the start of that day');
  // words that merely contain a day abbreviation are not days
  assert.equal(AM.parseReset('you were satisfied with the summary', now), undefined);
  assert.equal(AM.parseReset('resets at 5:00 PM', now) > now, true, 'plain times still work');
  assert.equal(AM.parseReset('try again in 3 hours', now), now + 3 * 3600e3, 'relative still wins');
});

test('levelBounds / usageLevel: the bar levels follow the notification thresholds (defaults 75 / 90)', () => {
  assert.deepEqual(plain(AM.levelBounds([75, 90, 100])), { close: 75, crit: 90 });
  assert.deepEqual(plain(AM.levelBounds([50, 75, 100])), { close: 50, crit: 75 }, 'the last two below 100');
  assert.deepEqual(plain(AM.levelBounds([100, 75, 50, 90])), { close: 75, crit: 90 }, 'unsorted input, four thresholds: the last two below 100');
  assert.deepEqual(plain(AM.levelBounds([60, 100])), { close: 60, crit: 80 }, 'one threshold: nearly out starts halfway to 100');
  assert.deepEqual(plain(AM.levelBounds([100])), { close: 75, crit: 90 }, 'none below 100: the defaults');
  assert.deepEqual(plain(AM.levelBounds([97])), { close: 97, crit: 99 });
  assert.deepEqual(plain(AM.levelBounds(null)), { close: 75, crit: 90 });
  assert.deepEqual(plain(AM.levelBounds([50, 50, 'x', -5, NaN, 75])), { close: 50, crit: 75 }, 'junk and duplicates are ignored');
  const b = AM.levelBounds([50, 75, 100]);
  const lv = (p) => AM.usageLevel({}, p, b);
  assert.deepEqual([0, 49.9, 50, 74.9, 75, 99.9, 100].map(lv), ['ok', 'ok', 'close', 'close', 'crit', 'crit', 'empty']);
  assert.equal(AM.usageLevel({}, 80), 'close', 'without bounds the old fixed levels apply');
  assert.equal(AM.usageLevel({ source: 'banner' }, 10, b), 'empty');
  assert.equal(AM.usageLevel({}, null, b), 'unk');
});

test('beatFilter: a bright colour beats by going darker, a dark one by going lighter, and always by a visible amount', () => {
  const f = (c) => Number(/brightness\(([\d.]+)\)/.exec(AM.beatFilter(c))[1]);
  for (const bright of ['#39ff14', '#ffe600', '#ffffff', '#ff4fa3', '#d4ff00', '#00c8ff', 'rgb(255, 230, 0)', '#ff0']) assert.ok(f(bright) <= 0.65, bright + ' should dip darker: ' + f(bright));
  for (const dark of ['#16794a', '#7d1d3f', '#c42b2b', '#a85a00', '#2b2f55']) assert.ok(f(dark) >= 1.35 && f(dark) <= 2, dark + ' should flash lighter: ' + f(dark));
  assert.equal(AM.beatFilter('#000000'), 'invert(.28)', 'pure black cannot be brightened');
  assert.equal(AM.beatFilter(''), 'brightness(1.8)', 'an unknown colour falls back to a lighter flash');
  assert.equal(AM.beatFilter('var(--x)'), 'brightness(1.8)');
});
