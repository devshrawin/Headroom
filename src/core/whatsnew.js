// "What's new": how a new feature tells people it is there. One list of features (newest first), and a small record, kept on the person's own
// computer, of which of them they have already seen. After an update, the features added since the version they had are "pending": Settings shows
// a dot and "New" tags, the on-page details panel shows one line, and the toolbar icon shows NEW, until they have looked. Nothing is sent anywhere.
//
// WHEN YOU ADD A FEATURE: add an entry at the top of AM.WHATS_NEW below (id, since = the version that adds it, a short title and one plain line,
// the Settings page it lives on, and optionally a CSS selector to highlight there). That is all: everything else follows from this list.
(() => {
  const AM = globalThis.Headroom;
  const KEY = 'whatsnew';

  AM.WHATS_NEW = [
    { id: 'backgrounds', since: '2.2.0', title: 'Nine new backgrounds', text: 'Aurora, starfield, gradient, rain, snow, time of day, your own colour or picture, and one that turns from calm blue to red as you near a limit. Every one is a live preview in Settings.', page: 'weather', where: '.bgpicker' },
    { id: 'whats-new', since: '2.2.0', title: "A What's new page", text: 'New features now announce themselves: a dot in Settings, "New" tags on the cards, and one line in the details panel. All of it is here, and nothing is sent anywhere.', page: 'new' },
    { id: 'bar-effects', since: '2.1.1', title: 'Bar effects', text: 'Rainbow, nuclear, pulse, scanner, heartbeat or sparkle on the usage bar. Every effect gets faster as you get closer to a limit.', page: 'meter', where: '.fx-grid' },
    { id: 'bar-colours', since: '2.1.1', title: 'Bar colours moved to Meter', text: 'Presets or your own colour for each level, now next to the bar effects: everything about how the bar looks is on one page.', page: 'meter', where: '.presets' },
    { id: 'stats', since: '2.1.0', title: 'Stats for nerds', text: 'Which AI you use, on which model, when you are busiest and how close you get to your limits. Counted on your computer, never any text.', page: 'stats' },
    { id: 'claude-import', since: '2.1.0', title: 'Import your Claude history', text: 'Claude keeps no counter of its own, so its stats start empty. One click adds the send times from your recent chats (times and model only).', page: 'stats', where: '[data-act="claudeImport"]' },
    { id: 'snake', since: '2.1.0', title: 'Snake on your busy hours', text: 'Press Play snake under the heatmap. The snake eats your busiest hours and picks up gifts.', page: 'stats', where: '#snake-btn' },
  ];
  const byId = (id) => AM.WHATS_NEW.find((x) => x.id === id);

  const verParts = (v) => { const m = /^(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(v || '')); return m ? [+m[1], +m[2], +(m[3] || 0)] : null; };
  // <0, 0, >0 like a comparator; anything that is not a version counts as older than every version
  const verCmp = (a, b) => { const x = verParts(a), y = verParts(b); if (!x || !y) return x ? 1 : y ? -1 : 0; for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
  // a new major or minor version (2.0.x -> 2.1.x) is worth a tab of its own; a patch is not
  const minorChanged = (prev, cur) => { const x = verParts(prev), y = verParts(cur); return !!x && !!y && (x[0] !== y[0] || x[1] !== y[1]); };

  const emptyState = () => ({ v: 1, seen: {}, pending: [], titles: [], panelDismissed: false });
  const clean = (raw) => {
    const s = emptyState();
    if (!raw || typeof raw !== 'object') return s;
    if (raw.seen && typeof raw.seen === 'object') for (const id of Object.keys(raw.seen)) if (byId(id) && raw.seen[id] === true) s.seen[id] = true;
    if (Array.isArray(raw.pending)) s.pending = [...new Set(raw.pending.filter((id) => typeof id === 'string' && byId(id) && !s.seen[id]))];
    s.titles = s.pending.map((id) => byId(id).title).slice(0, 4);
    s.panelDismissed = raw.panelDismissed === true;
    return s;
  };

  // pure transitions (the storage wrappers below call these)
  // a fresh install has seen everything: it gets the first-run guide, not a list of "new" things
  const afterInstall = () => { const s = emptyState(); for (const x of AM.WHATS_NEW) s.seen[x.id] = true; return s; };
  // an update: whatever was added after the version they had, and they have not seen, is pending. No known previous version: all of it.
  const afterUpdate = (state, prev) => {
    const s = clean(state);
    const pending = AM.WHATS_NEW.filter((x) => !s.seen[x.id] && (!verParts(prev) || verCmp(x.since, prev) > 0)).map((x) => x.id);
    s.pending = pending; s.titles = pending.map((id) => byId(id).title).slice(0, 4); s.panelDismissed = false;
    return s;
  };
  const afterSeen = (state, ids) => {
    const s = clean(state);
    for (const id of ids) if (byId(id)) { s.seen[id] = true; }
    s.pending = s.pending.filter((id) => !s.seen[id]);
    s.titles = s.pending.map((id) => byId(id).title).slice(0, 4);
    return s;
  };

  const store = () => chrome.storage.local;
  AM.whatsNew = {
    KEY, byId, verCmp, minorChanged, clean, afterInstall, afterUpdate, afterSeen,
    load: async () => { const got = await store().get(KEY); return clean(got[KEY]); },
    save: (s) => store().set({ [KEY]: s }),
    onInstall: async () => { await store().set({ [KEY]: afterInstall() }); },
    onUpdate: async (prev) => { const got = await store().get(KEY); const s = afterUpdate(got[KEY], prev); await store().set({ [KEY]: s }); return s; },
    markSeen: async (ids) => { const got = await store().get(KEY); const s = afterSeen(got[KEY], ids); await store().set({ [KEY]: s }); return s; },
    markAllSeen: async () => { const got = await store().get(KEY); const s = afterSeen(got[KEY], AM.WHATS_NEW.map((x) => x.id)); await store().set({ [KEY]: s }); return s; },
    dismissPanel: async () => { const got = await store().get(KEY); const s = clean(got[KEY]); s.panelDismissed = true; await store().set({ [KEY]: s }); return s; },
  };
})();
