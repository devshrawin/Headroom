// Usage stats: a small local history of how you use your AI sites, for Settings > Stats.
// What is kept: per day, per site, how many messages, in which hour, and on which model; and when a limit crossed a notification
// threshold. Never any prompt or reply text, never anything leaves the browser. Days older than 400 are dropped.
// The pure functions (clean, add, move, pushHit, query) are separate from the storage calls, so they can be tested on their own.
(() => {
  const AM = globalThis.Headroom;
  const KEY = 'stats.v1';
  const KEEP_DAYS = 400, MAX_HITS = 400, MAX_MODELS = 24;

  const pad = (n) => (n < 10 ? '0' : '') + n;
  // local calendar day, so "today" and the hour of day are the ones you lived
  const dayKey = (t) => { const d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const dayStart = (t) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
  const parseDay = (k) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(k); return m ? new Date(+m[1], +m[2] - 1, +m[3]).getTime() : NaN; };
  const num = (v) => (typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : 0);
  const modelName = (m) => { const s = String(m == null ? '' : m).trim().slice(0, 60); return s || 'default'; };

  // Anything read from storage is rebuilt field by field.
  const clean = (raw) => {
    const out = { v: 1, since: 0, seeded: false, days: {}, hits: [], live: {}, imp: {} };
    if (!raw || typeof raw !== 'object') return out;
    out.since = num(raw.since); out.seeded = raw.seeded === true;
    const days = raw.days && typeof raw.days === 'object' ? raw.days : {};
    for (const k of Object.keys(days)) {
      if (!isFinite(parseDay(k)) || k === '__proto__') continue;
      const src = days[k]; if (!src || typeof src !== 'object') continue;
      const day = {};
      for (const p of Object.keys(src)) {
        if (!/^[A-Za-z0-9:._-]{1,100}$/.test(p) || p === '__proto__') continue;
        const e = src[p]; if (!e || typeof e !== 'object') continue;
        const h = Array.from({ length: 24 }, (_, i) => num(Array.isArray(e.h) ? e.h[i] : 0));
        const m = {};
        if (e.m && typeof e.m === 'object') for (const name of Object.keys(e.m).slice(0, MAX_MODELS + 1)) { if (name !== '__proto__') m[modelName(name)] = (m[modelName(name)] || 0) + num(e.m[name]); }
        const n = h.reduce((a, b) => a + b, 0);
        if (n > 0) day[p] = { n, h, m };
      }
      if (Object.keys(day).length) out.days[k] = day;
    }
    const idOk = (p) => /^[A-Za-z0-9:._-]{1,100}$/.test(p) && p !== '__proto__';
    if (raw.live && typeof raw.live === 'object') for (const p of Object.keys(raw.live)) if (idOk(p) && num(raw.live[p])) out.live[p] = num(raw.live[p]);
    if (raw.imp && typeof raw.imp === 'object') for (const p of Object.keys(raw.imp)) { const x = raw.imp[p]; if (idOk(p) && x && typeof x === 'object' && num(x.t)) out.imp[p] = { t: num(x.t), n: num(x.n) }; }
    if (Array.isArray(raw.hits)) {
      for (const x of raw.hits.slice(-MAX_HITS)) {
        if (!x || typeof x !== 'object' || typeof x.p !== 'string' || !/^[A-Za-z0-9:._-]{1,100}$/.test(x.p)) continue;
        const t = num(x.t), v = num(x.v);
        if (t && v) out.hits.push({ t, p: x.p, l: typeof x.l === 'string' ? x.l.slice(0, 60) : '', v: Math.min(100, v) });
      }
    }
    return out;
  };

  const prune = (s, now) => {
    const cutoff = dayStart(now) - KEEP_DAYS * 86400e3;
    for (const k of Object.keys(s.days)) if (parseDay(k) < cutoff) delete s.days[k];
    if (s.hits.length > MAX_HITS) s.hits = s.hits.slice(-MAX_HITS);
    return s;
  };

  // one message: +1 on the day, the hour and the model
  const add = (s, provider, model, t) => {
    const k = dayKey(t), hr = new Date(t).getHours();
    const day = s.days[k] || (s.days[k] = {});
    const e = day[provider] || (day[provider] = { n: 0, h: new Array(24).fill(0), m: {} });
    e.n++; e.h[hr]++;
    let name = modelName(model);
    if (!(name in e.m) && Object.keys(e.m).length >= MAX_MODELS) name = 'other';
    e.m[name] = (e.m[name] || 0) + 1;
    if (!s.since || t < s.since) s.since = t;
    if (!s.live[provider] || t < s.live[provider]) s.live[provider] = t;
    return s;
  };
  // Messages read from the site's own chat history, once. Only those from before this site's own counting began are added (the rest are
  // already counted live), and a second import does nothing. Returns how many were added.
  const importInto = (s, provider, events, now = Date.now()) => {
    if (s.imp[provider]) return 0;
    const until = s.live[provider] || Infinity;
    let n = 0;
    for (const e of events) {
      if (!e || typeof e.t !== 'number' || !isFinite(e.t) || e.t >= until || e.t > now) continue;
      const live = s.live[provider]; add(s, provider, e.m, e.t); if (live) s.live[provider] = live; else delete s.live[provider]; // history is not "live" counting
      n++;
    }
    s.imp[provider] = { t: now, n };
    return n;
  };
  // the model of a message that was already counted turned out to be a different one (the real send names it)
  const move = (s, provider, t, from, to) => {
    const e = s.days[dayKey(t)] && s.days[dayKey(t)][provider];
    const a = modelName(from), b = modelName(to);
    if (!e || a === b || !e.m[a]) return s;
    e.m[a]--; if (!e.m[a]) delete e.m[a];
    e.m[b] = (e.m[b] || 0) + 1;
    return s;
  };
  const pushHit = (s, provider, label, level, t) => { s.hits.push({ t, p: provider, l: String(label || '').slice(0, 60), v: Math.min(100, Math.round(level)) }); if (s.hits.length > MAX_HITS) s.hits.shift(); return s; };

  // Everything the Stats page draws, for the last `range` days (today included) and the same number of days before that.
  const query = (raw, range = 30, now = Date.now()) => {
    const s = clean(raw);
    const today = dayStart(now);
    const mk = (offset) => { const t = new Date(today); t.setDate(t.getDate() - offset); return t.getTime(); };
    const days = [];
    for (let i = range - 1; i >= 0; i--) {
      const t = mk(i), k = dayKey(t), src = s.days[k] || {};
      const by = {}; let total = 0;
      for (const p of Object.keys(src)) { by[p] = src[p].n; total += src[p].n; }
      days.push({ date: k, t, total, by });
    }
    const first = days[0].t;
    let prev = 0;
    for (let i = range; i < range * 2; i++) { const src = s.days[dayKey(mk(i))] || {}; for (const p of Object.keys(src)) prev += src[p].n; }
    const byProvider = {}, byModel = {}, hourly = new Array(24).fill(0), heat = Array.from({ length: 7 }, () => new Array(24).fill(0));
    let total = 0;
    for (const d of days) {
      const src = s.days[d.date]; if (!src) continue;
      const wd = (new Date(d.t).getDay() + 6) % 7; // Monday first
      for (const p of Object.keys(src)) {
        total += src[p].n; byProvider[p] = (byProvider[p] || 0) + src[p].n;
        for (let h = 0; h < 24; h++) { hourly[h] += src[p].h[h]; heat[wd][h] += src[p].h[h]; }
        for (const m of Object.keys(src[p].m)) { const key = p + '\u0000' + m; byModel[key] = (byModel[key] || 0) + src[p].m[m]; }
      }
    }
    const rank = (o) => Object.entries(o).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));
    const providers = rank(byProvider).map(([p, n]) => ({ p, n }));
    const models = rank(byModel).map(([k, n]) => { const i = k.indexOf('\u0000'); return { p: k.slice(0, i), m: k.slice(i + 1), n }; });
    const active = days.filter((d) => d.total > 0);
    let longest = 0, run = 0;
    for (const d of days) { run = d.total > 0 ? run + 1 : 0; if (run > longest) longest = run; }
    let streak = 0;
    for (let i = days.length - 1; i >= 0; i--) { if (days[i].total > 0) streak++; else if (i === days.length - 1) continue; else break; } // today may not have started yet
    const peakHour = hourly.some((x) => x > 0) ? hourly.indexOf(Math.max(...hourly)) : -1;
    const wdTotals = heat.map((r) => r.reduce((a, b) => a + b, 0));
    const peakWeekday = wdTotals.some((x) => x > 0) ? wdTotals.indexOf(Math.max(...wdTotals)) : -1;
    const busiest = active.length ? active.reduce((a, b) => (b.total > a.total ? b : a)) : null;
    const hits = s.hits.filter((x) => x.t >= first).sort((a, b) => b.t - a.t);
    const pressure = {};
    for (const x of hits) { const row = pressure[x.p] || (pressure[x.p] = {}); row[x.v] = (row[x.v] || 0) + 1; }
    return {
      range, total, prev, byProvider: providers, models, hourly, heat, days,
      activeDays: active.length, avgPerActiveDay: active.length ? total / active.length : 0, longestStreak: longest, streak,
      peakHour, peakWeekday, busiest: busiest ? { date: busiest.date, total: busiest.total } : null,
      hits: hits.slice(0, 12), pressure, since: s.since, imp: s.imp, hasAny: Object.keys(s.days).length > 0,
    };
  };

  const seedInto = (s, provider, events) => { for (const e of events) if (e && typeof e.t === 'number' && isFinite(e.t)) add(s, provider, e.m, e.t); };

  // CSV of the whole history: one row per day and site.
  const csv = (raw) => {
    const s = clean(raw), rows = ['date,site,messages,top_model'];
    for (const k of Object.keys(s.days).sort()) for (const p of Object.keys(s.days[k]).sort()) {
      const e = s.days[k][p], top = Object.entries(e.m).sort((a, b) => b[1] - a[1])[0];
      rows.push([k, p, e.n, top ? '"' + top[0].replace(/"/g, '""') + '"' : ''].join(','));
    }
    return rows.join('\n') + '\n';
  };

  // ---- storage (serialised, so two events in a row cannot overwrite each other) ----
  let chain = Promise.resolve();
  const mutate = (fn) => {
    const run = chain.then(async () => {
      if (AM.dead) return null;
      const got = await chrome.storage.local.get(KEY);
      const s = clean(got[KEY]);
      await fn(s);
      prune(s, Date.now());
      await chrome.storage.local.set({ [KEY]: s });
      return s;
    });
    chain = run.catch(() => {});
    return run.catch(() => null); // stats must never break the page or the alerts
  };

  AM.stats = {
    KEY, clean, add, move, pushHit, query, csv, dayKey, seedInto, importInto,
    // The first time, start from the messages Headroom already counted for the limit estimates (the last 8 days, see store.js), so the
    // history does not begin empty. Those events already include this message when its site counts them; a site that does not (Claude) adds it.
    record: (provider, model, t = Date.now()) => mutate(async (s) => {
      if (!s.seeded) {
        s.seeded = true;
        const all = await chrome.storage.local.get(null);
        for (const key of Object.keys(all)) if (key.indexOf('events.') === 0 && Array.isArray(all[key])) seedInto(s, key.slice(7), all[key]);
        const own = all['events.' + provider];
        if (Array.isArray(own) && own.some((e) => e && e.t === t)) return;
      }
      add(s, provider, model, t);
    }),
    importHistory: async (provider, events) => { let n = 0; await mutate((s) => { n = importInto(s, provider, events); }); return n; },
    relabel: (provider, t, from, to) => mutate((s) => move(s, provider, t, from, to)),
    hit: (provider, label, level, t = Date.now()) => mutate((s) => pushHit(s, provider, label, level, t)),
    // Settings > Stats: the same first-time start from the 8 days of counted messages, for someone who opens the page before sending anything new.
    ensureSeeded: () => mutate(async (s) => {
      if (s.seeded) return;
      s.seeded = true;
      const all = await chrome.storage.local.get(null);
      for (const key of Object.keys(all)) if (key.indexOf('events.') === 0 && Array.isArray(all[key])) seedInto(s, key.slice(7), all[key]);
    }),
    read: async () => { const got = await chrome.storage.local.get(KEY); return clean(got[KEY]); },
    // an emptied history, marked as seeded so the page does not bring the last 8 days back from the limit counters
    clear: () => chrome.storage.local.set({ [KEY]: { v: 1, since: 0, seeded: true, days: {}, hits: [], live: {}, imp: {} } }),
  };
})();
