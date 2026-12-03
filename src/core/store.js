// chrome.storage-backed helpers for content scripts, plus shutdown handling.
//
// When the extension is reloaded or updated, content scripts already running in open tabs keep
// running but lose their connection to the extension; every chrome.* call then throws
// "Extension context invalidated". Such an orphaned copy detects that, stops its timers,
// removes its widget and goes quiet. The freshly injected copy takes over after a tab reload.
(() => {
  const AM = globalThis.Headroom;
  const KEEP_MS = 8 * 24 * 3600e3;

  // Every repeating job of ours goes through AM.every(), so an orphaned copy (after an extension reload or update) can stop all
  // of them at once: AM.shutdown() clears them, and a tick that was already queued does nothing once AM.dead is set.
  // (This replaces an override of the global setInterval: nothing outside our own calls is touched any more.)
  const timers = new Set();
  AM.every = (fn, ms, ...args) => {
    const id = setInterval(() => { if (!AM.dead) fn(...args); }, ms);
    timers.add(id);
    return id;
  };

  const isInvalidated = (e) => /context invalidated/i.test((e && e.message) || String(e));

  AM.dead = false;
  AM.shutdown = () => {
    if (AM.dead) return;
    AM.dead = true;
    for (const id of timers) clearInterval(id);
    timers.clear();
    try { AM.widget && AM.widget.destroy(); } catch {}
    for (const fn of AM.onShutdown || []) { try { fn(); } catch {} }
  };

  AM.alive = () => {
    if (AM.dead) return false;
    try {
      if (chrome.runtime && chrome.runtime.id) return true;
    } catch {}
    AM.shutdown();
    return false;
  };

  // Storage calls that resolve to empty results instead of throwing once the extension is gone.
  const storage = {
    async get(keys) {
      if (!AM.alive()) return {};
      try {
        return await chrome.storage.local.get(keys);
      } catch (e) {
        if (isInvalidated(e)) { AM.shutdown(); return {}; }
        throw e;
      }
    },
    async set(obj) {
      if (!AM.alive()) return;
      try {
        await chrome.storage.local.set(obj);
      } catch (e) {
        if (isInvalidated(e)) { AM.shutdown(); return; }
        throw e;
      }
    },
  };
  AM.storage = storage;

  // Last line of defence: swallow invalidation rejections from any of our own async paths.
  addEventListener('unhandledrejection', (ev) => {
    if (isInvalidated(ev.reason)) {
      ev.preventDefault();
      AM.shutdown();
    }
  });

  AM.loadSettings = async () => {
    const { settings } = await storage.get('settings');
    return AM.mergeSettings(settings);
  };

  // Writes are chained so a record followed quickly by a relabel can't lose either change.
  let eventChain = Promise.resolve();
  const mutate = (provider, fn) => {
    const key = 'events.' + provider;
    const run = eventChain.then(async () => {
      const got = await storage.get(key);
      const arr = fn(got[key] || []);
      await storage.set({ [key]: arr });
      return arr;
    });
    eventChain = run.catch(() => {});
    return run;
  };

  AM.events = {
    async list(provider) {
      await eventChain;
      const key = 'events.' + provider;
      const got = await storage.get(key);
      return got[key] || [];
    },
    // Only the model name and a timestamp are stored, never prompt text.
    record(provider, model) {
      const now = Date.now();
      return mutate(provider, (arr) => {
        const kept = arr.filter((e) => now - e.t < KEEP_MS);
        kept.push({ t: now, m: String(model || '').slice(0, 80) });
        return kept;
      });
    },
    relabelLast(provider, model, onChange) {
      return mutate(provider, (arr) => {
        if (arr.length) {
          const last = arr[arr.length - 1], from = last.m;
          last.m = String(model || '').slice(0, 80);
          if (onChange) onChange({ t: last.t, from, to: last.m });
        }
        return arr;
      });
    },
  };

  AM.estimator = (ctx, provider) => {
    const report = (events) => { if (!AM.dead) ctx.report('estimate', AM.countMeters(events, ctx.quotas())); };
    const safe = (p) => p.then(report).catch((e) => { if (!isInvalidated(e)) console.warn('[Headroom]', e); });
    return {
      // each message is also counted in the long-term usage stats (Settings > Stats), after the event store has it
      record: (model) => safe(AM.events.record(provider, model).then((arr) => { const last = arr[arr.length - 1]; if (AM.stats && last) AM.stats.record(provider, last.m, last.t); return arr; })),
      relabelLast: (model) => safe(AM.events.relabelLast(provider, model, (c) => { if (AM.stats) AM.stats.relabel(provider, c.t, c.from, c.to); })),
      refresh: () => safe(AM.events.list(provider)),
    };
  };

  // Serialized so bursts of network events don't overwrite each other's read-modify-write.
  let logChain = Promise.resolve();
  AM.debugLog = (entry) => {
    logChain = logChain.then(async () => {
      const { 'debug.log': log = [] } = await storage.get('debug.log');
      if (AM.dead) return;
      log.unshift({ t: Date.now(), ...entry });
      // Adapter notes (parse results, failures) are kept separately so a chatty site's network traffic can't push them out.
      const notes = log.filter((e) => e.kind === 'note').slice(0, 40);
      const rest = log.filter((e) => e.kind !== 'note').slice(0, 60);
      await storage.set({ 'debug.log': [...notes, ...rest].sort((a, b) => b.t - a.t) });
    }).catch(() => {});
    return logChain;
  };
})();
