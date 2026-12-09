// Pure helpers shared by content scripts, popup and tests. No chrome.* or DOM access here.
(() => {
  const AM = (globalThis.Headroom = globalThis.Headroom || { adapters: [] });
  const HOUR = 3600e3;

  AM.register = (adapter) => AM.adapters.push(adapter);

  AM.safeJSON = (s) => {
    if (s == null) return null;
    if (typeof s === 'object') return s;
    try { return JSON.parse(s); } catch { return null; }
  };

  const clamp = (n) => Math.max(0, Math.min(100, n));

  AM.pctOf = (m) => {
    if (typeof m.pct === 'number' && isFinite(m.pct)) return clamp(m.pct);
    if (m.limit > 0 && typeof m.used === 'number') return clamp((m.used / m.limit) * 100);
    if (m.limit > 0 && typeof m.remaining === 'number') return clamp(((m.limit - m.remaining) / m.limit) * 100);
    return null;
  };

  // hint 'rel' = a number means "seconds from now".
  AM.toTime = (v, hint, now = Date.now()) => {
    if (v == null || v === '') return undefined;
    if (typeof v === 'string') {
      if (/^\d+(\.\d+)?$/.test(v.trim())) return AM.toTime(Number(v), hint, now);
      const t = Date.parse(v);
      return isNaN(t) ? undefined : t;
    }
    if (typeof v !== 'number' || !isFinite(v)) return undefined;
    if (v > 1e12) return v;
    if (v > 1e9 && hint !== 'rel') return v * 1000;
    return now + v * 1000;
  };

  AM.prettyKey = (k) =>
    String(k)
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .trim()
      .replace(/\b\w/g, (c) => c.toUpperCase());

  const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'limit';

  const REM_RE = /^(remaining|left)|remaining$|_left$|Left$/i;
  const TOT_RE = /^(total|limit|max|quota|cap)(_?queries|_?count)?$/i;
  const RESET_RE = /^(resets?_?(at|after|in|time)|reset[A-Z]\w*|wait_?time_?seconds|retry_?after)$/i;

  const resetOf = (o, now) => {
    for (const [k, v] of Object.entries(o)) {
      if (!RESET_RE.test(k)) continue;
      const t = AM.toTime(v, /wait|retry|after|_in$|In$/i.test(k) ? 'rel' : 'auto', now);
      if (t) return t;
    }
    return undefined;
  };

  const keyLabel = (k) => AM.prettyKey(k.replace(/^(remaining|left)_?|_?(remaining|left)$/gi, ''));

  // Walks any JSON blob and pulls out objects that look like quota counters.
  AM.findLimits = (json, opts = {}) => {
    const out = [];
    const now = opts.now || Date.now();
    const source = opts.source || 'real';
    const walk = (node, parentKey, depth) => {
      if (!node || typeof node !== 'object' || depth > 6) return;
      if (Array.isArray(node)) {
        node.forEach((n) => walk(n, parentKey, depth + 1));
        return;
      }
      const remKeys = Object.keys(node).filter((k) => REM_RE.test(k) && typeof node[k] === 'number');
      if (remKeys.length) {
        const totKey = remKeys.length === 1 ? Object.keys(node).find((k) => TOT_RE.test(k) && typeof node[k] === 'number') : null;
        const named = node.feature_name || node.name || node.model || node.modelName || node.title;
        for (const rk of remKeys) {
          const generic = /^(remaining|left)(_?queries|_?count)?$/i.test(rk);
          const label =
            (depth === 0 && opts.label) ||
            (named ? AM.prettyKey(named) : generic ? (parentKey ? AM.prettyKey(parentKey) : 'Limit') : keyLabel(rk));
          const m = { id: slug(label) + (out.some((o) => o.id === slug(label)) ? '-' + out.length : ''), label, remaining: node[rk], source };
          if (totKey) {
            m.limit = node[totKey];
            m.used = node[totKey] - node[rk];
          }
          const reset = resetOf(node, now);
          if (reset) m.resetAt = reset;
          out.push(m);
        }
      }
      for (const [k, v] of Object.entries(node)) if (v && typeof v === 'object') walk(v, k, depth + 1);
    };
    walk(json, opts.parentKey || '', 0);
    return out;
  };

  // Rolling-window counts of locally recorded sends.
  AM.countMeters = (events, rules, now = Date.now()) => {
    const compiled = (rules || []).map((r) => {
      let re;
      try { re = new RegExp(r.pattern || '.*', 'i'); } catch { re = /.*/; }
      return { ...r, re, hits: [] };
    });
    for (const e of events || []) {
      const r = compiled.find((c) => c.re.test(e.m || ''));
      if (r && now - e.t < r.windowHours * HOUR) r.hits.push(e.t);
    }
    return compiled
      .map((r) => ({
        id: r.id,
        label: r.label,
        used: r.hits.length,
        limit: r.limit > 0 ? r.limit : undefined,
        resetAt: r.hits.length ? Math.min(...r.hits) + r.windowHours * HOUR : undefined,
        windowHours: r.windowHours,
        source: 'estimate',
      }))
      .filter((m) => m.used > 0 || m.limit);
  };

  // Pulls a reset time out of banner text like "resets at 5:00 PM" or "try again in 3 hours".
  AM.parseReset = (text, now = Date.now()) => {
    if (!text) return undefined;
    const rel = text.match(/\bin\s+(\d+)\s*(minutes?|mins?|hours?|hrs?|days?)\b/i);
    if (rel) {
      const n = Number(rel[1]);
      const unit = rel[2].toLowerCase();
      const mult = unit.startsWith('d') ? 24 * HOUR : unit.startsWith('h') ? HOUR : 60e3;
      return now + n * mult;
    }
    const ampm = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\b/i);
    const h24 = !ampm && text.match(/\b([01]?\d|2[0-3]):([0-5]\d)\b/);
    // "resets Monday 9 AM", "resets on Fri at 17:00", "resets tomorrow at 9 AM": a day name or "tomorrow" picks the day.
    const wd = text.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday|sun|mon|tues?|wed|thu|thurs?|fri|sat)\b/i);
    const tomorrow = /\btomorrow\b/i.test(text);
    if (!ampm && !h24 && !wd && !tomorrow) return undefined;
    let h = ampm || h24 ? Number((ampm || h24)[1]) : 0; // a day with no time of day means the start of that day
    const min = ampm || h24 ? Number((ampm || h24)[2] || 0) : 0;
    if (ampm) {
      const pm = ampm[3].toLowerCase() === 'p';
      if (h === 12) h = pm ? 12 : 0;
      else if (pm) h += 12;
    }
    const d = new Date(now);
    d.setHours(h, min, 0, 0);
    if (wd) {
      const target = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(wd[1].slice(0, 3).toLowerCase());
      d.setDate(d.getDate() + ((target - d.getDay() + 7) % 7));
      if (d.getTime() <= now) d.setDate(d.getDate() + 7);
    } else if (tomorrow) d.setDate(d.getDate() + 1);
    else if (d.getTime() <= now) d.setDate(d.getDate() + 1);
    return d.getTime();
  };

  AM.formatDuration = (ms) => {
    if (ms == null || !isFinite(ms)) return '';
    if (ms <= 0) return 'now';
    const m = Math.ceil(ms / 60e3);
    if (m < 60) return m + 'm';
    const h = Math.floor(m / 60);
    if (h < 48) return h + 'h ' + (m % 60) + 'm';
    return Math.floor(h / 24) + 'd ' + (h % 24) + 'h';
  };

  AM.meterValue = (m) => {
    const pct = AM.pctOf(m);
    if (m.limit > 0 && typeof m.used === 'number') return `${m.used} / ${m.limit}`;
    if (typeof m.remaining === 'number') return `${m.remaining} left`;
    if (pct != null) return Math.round(pct) + '%';
    if (typeof m.used === 'number') return `${m.used} used`;
    return '';
  };

  // When a limit frees up, as a clock time people can plan around: "5:23 PM", "tomorrow 9:00 AM", "Fri 9:00 AM", or a date for far-off resets.
  AM.formatClock = (ts, now = Date.now()) => {
    if (ts == null || !isFinite(ts)) return '';
    const t = new Date(ts), n = new Date(now);
    const clock = t.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    const dayStart = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const days = Math.round((dayStart(t) - dayStart(n)) / 86400e3);
    if (days <= 0) return clock;
    if (days === 1) return 'tomorrow ' + clock;
    if (days < 7) return t.toLocaleDateString([], { weekday: 'short' }) + ' ' + clock;
    return t.toLocaleDateString([], { day: 'numeric', month: 'short' });
  };

  // "at 5:23 PM" (fmt 'clock', the default) or "in 3h 20m" (fmt 'left'): the Settings choice for how reset times read
  AM.resetWhen = (ts, now = Date.now(), fmt = 'clock') => {
    if (ts == null || !isFinite(ts)) return '';
    return fmt === 'left' ? 'in ' + AM.formatDuration(ts - now) : 'at ' + AM.formatClock(ts, now);
  };

  AM.resetText = (m, now = Date.now(), fmt = 'clock') => {
    if (!m.resetAt) return '';
    if (m.resetAt - now <= 0) return m.source === 'estimate' ? 'frees up now' : 'reset due';
    const d = AM.resetWhen(m.resetAt, now, fmt);
    return m.source === 'estimate' ? `next frees ${d}` : `resets ${d}`;
  };

  // Usage level for the glyph, colour and bar pattern: ok under 75, close 75-89, crit 90-99, empty at 100 (or a banner hit), unk = no number.
  // Where the bar changes level follows the notification thresholds (Settings > Notifications), so the colours and the alerts never disagree.
  // The last two thresholds below 100 are where "getting close" and "nearly out" start (default 75 and 90); with one, "nearly out" starts
  // halfway from it to 100; with none, the defaults. "Limit reached" is always 100.
  AM.levelBounds = (thresholds) => {
    const a = [...new Set((Array.isArray(thresholds) ? thresholds : []).filter((n) => typeof n === 'number' && isFinite(n) && n > 0 && n < 100))].sort((x, y) => x - y);
    if (a.length >= 2) return { close: a[a.length - 2], crit: a[a.length - 1] };
    if (a.length === 1) return { close: a[0], crit: Math.min(99, Math.round((a[0] + 100) / 2)) };
    return { close: 75, crit: 90 };
  };
  // usage level for the glyph, colour and bar pattern: ok below the first bound, close, crit, empty at 100 (or a banner hit), unk = no number
  AM.usageLevel = (m, pct, bounds) => {
    const b = bounds || { close: 75, crit: 90 };
    return m && m.source === 'banner' ? 'empty' : pct == null ? 'unk' : pct >= 100 ? 'empty' : pct >= b.crit ? 'crit' : pct >= b.close ? 'close' : 'ok';
  };

  AM.level = (pct) => (pct == null ? 'none' : pct >= 90 ? 'high' : pct >= 75 ? 'mid' : 'low');

  // Window length in hours, from explicit data or the meter's id/label; unknown sorts between day and week.
  AM.windowHours = (m) => {
    if (m.windowHours > 0) return m.windowHours;
    const s = `${m.id} ${m.label}`.toLowerCase();
    if (/five_hour|session/.test(s)) return 5;
    const h = s.match(/(\d+)\s*h\b/);
    if (h) return Number(h[1]);
    if (/week|seven_day|7d/.test(s)) return 168;
    if (/month|30d/.test(s)) return 720;
    return 100;
  };

  // What the bar and badge show: the shortest-window (session) limit, unless another limit is already
  // exhausted — then that one, since it's what's actually blocking.
  AM.primaryMeter = (meters) => {
    const all = (meters || []).filter((m) => AM.pctOf(m) != null || m.remaining != null || m.used != null);
    // Secondary meters (model-specific buckets) only drive the bar if nothing else is available.
    const main = all.filter((m) => !m.secondary);
    const list = main.length ? main : all;
    if (!list.length) return (meters && meters[0]) || null;
    const blocked = list.filter((m) => AM.pctOf(m) >= 100);
    const pool = blocked.length ? blocked : list;
    return pool.reduce((best, m) => {
      const a = AM.windowHours(m);
      const b = AM.windowHours(best);
      if (a !== b) return a < b ? m : best;
      return (AM.pctOf(m) ?? -1) > (AM.pctOf(best) ?? -1) ? m : best;
    });
  };

  AM.sortMeters = (meters) => (meters || []).slice().sort((a, b) => AM.windowHours(a) - AM.windowHours(b));

  // ---- messages from the page-world hook ----
  // Everything arriving from inject.js is untrusted input (it was produced inside the page's own JS world). Only
  // well-formed messages with the expected field types and sizes get through, rebuilt field by field.
  AM.validateInjectMessage = (d) => {
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    const str = (v, max) => typeof v === 'string' && v.length <= max;
    const opt = (v, max) => v == null || str(v, max);
    const url = (v) => str(v, 4000) && /^(https?|wss?):\/\//i.test(v);
    switch (d.kind) {
      case 'pong':
        return typeof d.fetchHooked === 'boolean' ? { kind: 'pong', fetchHooked: d.fetchHooked } : null;
      case 'request':
        if (!url(d.url) || !str(d.method, 12) || !opt(d.body, 20000)) return null;
        return { kind: 'request', url: d.url, method: d.method, body: d.body == null ? null : d.body };
      case 'response':
        if (!url(d.url) || !str(d.method, 12) || !Number.isInteger(d.status) || d.status < 100 || d.status > 599) return null;
        if (!opt(d.reqBody, 20000) || !opt(d.retryAfter, 64) || !opt(d.body, 270000)) return null;
        if ((d.binary != null && typeof d.binary !== 'boolean') || (d.shapeOnly != null && typeof d.shapeOnly !== 'boolean')) return null;
        return {
          kind: 'response', url: d.url, method: d.method, status: d.status,
          reqBody: d.reqBody == null ? null : d.reqBody, retryAfter: d.retryAfter == null ? null : d.retryAfter,
          binary: !!d.binary, shapeOnly: !!d.shapeOnly, body: d.body == null ? '' : d.body,
        };
      default:
        return null;
    }
  };

  // ---- redaction for anything written to the debug log or copied out as diagnostics ----
  // Emails, bearer tokens, JWTs, UUIDs and long opaque strings are masked. Debug is opt-in and local, but a pasted
  // log should never carry an identity or a credential.
  // The requests whose 429 really means "you are rate limited": each provider's send and usage endpoints. A 429 from anything
  // else (a feature-flag service, a suggestions call) must not show the user as limited for an hour.
  const LIMIT_URLS = [
    /\/completion(\?|$)/, /\/api\/organizations\/[^/]+\/usage(\?|$)/, // Claude
    /\/(backend-api|unauth-mweb)\/(f\/)?conversation(\?|$)/, /\/backend-api\/wham\/usage/, /\/sentinel\/chat-requirements/, // ChatGPT
    /StreamGenerate/, // Gemini
    /\/rest\/app-chat\/conversations\/(new|[^/]+\/responses)(\?|$)/, /\/ws\/mgw/, /\/rest\/rate-limits/, /GetGrokCreditsConfig/, // Grok
    /\/rest\/sse\/perplexity_ask/, /\/rest\/rate-limit/, // Perplexity
    /GetSubscription/, // Kimi
    /\/c\/api\/chat/, /gql_POST/, // Copilot, Poe
  ];
  AM.isLimitEndpoint = (d) => !!d && typeof d.url === 'string' && (LIMIT_URLS.some((re) => re.test(d.url)) || !!(AM.looksLikeSend && AM.looksLikeSend(d)));

  AM.redact = (text) => String(text == null ? '' : text)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, '[email]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [token]')
    .replace(/\beyJ[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]{6,}\.[A-Za-z0-9_-]*/g, '[token]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[id]')
    .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[token]');

  // ---- messages from content scripts to the service worker ----
  // Content scripts run in an isolated world, but their reports still cross a trust boundary on the way to storage,
  // notifications and the badge. Only well-formed reports are accepted, rebuilt field by field with size caps.
  AM.validateUsageMessage = (m) => {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
    const str = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max;
    const num = (v) => typeof v === 'number' && isFinite(v);
    if (typeof m.provider !== 'string' || !/^[A-Za-z0-9:._-]{1,100}$/.test(m.provider) || !str(m.name, 80)) return null;
    if (!Array.isArray(m.meters) || m.meters.length > 60) return null;
    const meters = [];
    for (const x of m.meters) {
      if (!x || typeof x !== 'object' || Array.isArray(x) || !str(x.id, 100) || !str(x.label, 100)) return null;
      const o = { id: x.id, label: x.label };
      for (const k of ['pct', 'used', 'limit', 'remaining', 'resetAt', 'windowHours', 'seenAt', 'raw']) {
        if (x[k] == null) continue;
        if (!num(x[k])) return null;
        o[k] = x[k];
      }
      if (x.source != null) {
        if (!['real', 'estimate', 'banner'].includes(x.source)) return null;
        o.source = x.source;
      }
      if (x.secondary != null) o.secondary = !!x.secondary;
      if (x.inferred != null) o.inferred = !!x.inferred;
      if (x.note != null) {
        if (typeof x.note !== 'string' || x.note.length > 300) return null;
        o.note = x.note;
      }
      meters.push(o);
    }
    let problem = null;
    if (m.problem != null) {
      const p = m.problem;
      if (!p || typeof p !== 'object' || !['error', 'signin'].includes(p.kind) || (p.text != null && !str(p.text, 200) && p.text !== '')) return null;
      problem = { kind: p.kind, text: p.text || '', since: num(p.since) ? p.since : Date.now() };
    }
    return { provider: m.provider, name: m.name, meters, problem };
  };

  // ---- settings backup (Export / Import in Settings) ----
  // Bar effects (Settings > Meter > Bar effect): animations for the filled part of the bar. One stylesheet, used by the bar on the page (inside its
  // shadow root) and by the previews in Settings. [data-fx] sits on the bar's wrapper; --hr-k (set from the usage level: 1 .. .45) shortens
  // every animation as you get closer to a limit. Only opacity, brightness and background positions move, so it stays cheap.
  // The heartbeat has to be visible on any colour: a bright colour beats by dipping to a darker shade of itself, a dark colour by flashing a
  // lighter one (brightening a bright colour would only wash it out). Returns the CSS filter for the beat, from a colour as #rgb, #rrggbb or rgb().
  AM.beatFilter = (css) => {
    const s = String(css || '').trim();
    let rgb = null, m;
    if ((m = /^#([0-9a-f]{3})$/i.exec(s))) rgb = m[1].split('').map((h) => parseInt(h + h, 16));
    else if ((m = /^#([0-9a-f]{6})$/i.exec(s))) rgb = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
    else if ((m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s))) rgb = [+m[1], +m[2], +m[3]];
    if (!rgb) return 'brightness(1.8)';
    const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const Y = 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
    const L = Y > 0.008856 ? 116 * Math.cbrt(Y) - 16 : 903.3 * Y; // perceived lightness, 0..100
    const bright = L >= 52;
    const target = bright ? Math.max(8, L - 38) : Math.min(96, L + 32);
    const Yt = target > 8 ? Math.pow((target + 16) / 116, 3) : target / 903.3;
    if (!bright && Math.max(...rgb) < 40) return 'invert(.28)'; // nothing to brighten in a near-black colour: lift it towards grey instead
    const f = Math.pow(Yt / Math.max(Y, 0.002), 1 / 2.2); // brightness() works on the gamma-encoded channels; a small step keeps the hue
    return 'brightness(' + (bright ? Math.min(0.65, Math.max(0.3, f)) : Math.min(2, Math.max(1.35, f))).toFixed(2) + ')';
  };
  AM.BAR_FX_CSS = `
    [data-fx] .fill:not(.f-unk) { overflow: hidden; }
    [data-fx="rainbow"] .fill:not(.f-unk) { background-image: linear-gradient(90deg, #ff2d55, #ff9500, #ffe600, #34e36b, #00c8ff, #6a5cff, #e040fb, #ff2d55) !important; background-size: 220px 100% !important; background-repeat: repeat !important;
      animation: hr-rainbow calc(2.2s * var(--hr-k, 1)) linear infinite; }
    [data-fx="rainbow"].left .pill.edge .fill:not(.f-unk), [data-fx="rainbow"].right .pill.edge .fill:not(.f-unk) {
      background-image: linear-gradient(0deg, #ff2d55, #ff9500, #ffe600, #34e36b, #00c8ff, #6a5cff, #e040fb, #ff2d55) !important; background-size: 100% 220px !important; animation-name: hr-rainbow-y; }
    [data-fx="nuclear"] .f-ok { background: #39ff14 !important; --hr-glow: #39ff14; }
    [data-fx="nuclear"] .f-close { background: #d4ff00 !important; --hr-glow: #d4ff00; }
    [data-fx="nuclear"] .f-crit { background: #ff6a00 !important; --hr-glow: #ff6a00; }
    [data-fx="nuclear"] .f-empty { background: #ff1744 !important; --hr-glow: #ff1744; }
    [data-fx="nuclear"] .fill:not(.f-unk) { box-shadow: 0 0 5px 1px var(--hr-glow, #39ff14), 0 0 14px 3px color-mix(in srgb, var(--hr-glow, #39ff14) 55%, transparent);
      animation: hr-nuke calc(2.6s * var(--hr-k, 1)) linear infinite; }
    [data-fx="nuclear"] .trk, [data-fx="nuclear"] .pill.edge { overflow: visible; }
    [data-fx="nuclear"] .trk.notched { -webkit-mask-image: none !important; mask-image: none !important; } /* the notch mask would clip the glow */
    [data-fx="pulse"] .fill:not(.f-unk) { animation: hr-pulse calc(1.9s * var(--hr-k, 1)) ease-in-out infinite; }
    [data-fx="heartbeat"] .f-ok { --hr-bf: var(--hr-bf-ok, brightness(1.8)); } [data-fx="heartbeat"] .f-close { --hr-bf: var(--hr-bf-close, brightness(1.8)); }
    [data-fx="heartbeat"] .f-crit { --hr-bf: var(--hr-bf-crit, brightness(1.8)); } [data-fx="heartbeat"] .f-empty { --hr-bf: var(--hr-bf-empty, brightness(1.8)); }
    [data-fx="heartbeat"] .fill:not(.f-unk) { animation: hr-beat calc(2.4s * var(--hr-k, 1)) ease-in-out infinite; }
    [data-fx="scanner"] .fill:not(.f-unk)::after { content: ""; position: absolute; inset: 0; background: linear-gradient(90deg, transparent, rgba(255,255,255,.8), transparent) 0 0 / 35% 100% no-repeat;
      animation: hr-scan calc(2.2s * var(--hr-k, 1)) ease-in-out infinite alternate; }
    [data-fx="sparkle"] .fill:not(.f-unk)::after { content: ""; position: absolute; inset: 0;
      background: radial-gradient(circle at 30% 35%, rgba(255,255,255,.95) 0 1px, transparent 1.7px) 0 0 / 17px 100%, radial-gradient(circle at 70% 65%, rgba(255,255,255,.9) 0 1px, transparent 1.7px) 6px 0 / 23px 100%;
      animation: hr-spark calc(1.7s * var(--hr-k, 1)) linear infinite, hr-twinkle calc(.9s * var(--hr-k, 1)) ease-in-out infinite alternate; }
    [data-fx="scanner"].left .pill.edge .fill:not(.f-unk)::after, [data-fx="scanner"].right .pill.edge .fill:not(.f-unk)::after {
      background: linear-gradient(0deg, transparent, rgba(255,255,255,.8), transparent) 0 0 / 100% 35% no-repeat; animation-name: hr-scan-y; }
    @keyframes hr-rainbow { to { background-position: 220px 0; } }
    @keyframes hr-rainbow-y { to { background-position: 0 -220px; } }
    @keyframes hr-nuke { 0%, 100% { filter: brightness(1.08); } 41% { filter: brightness(1); } 43% { filter: brightness(.74); } 45% { filter: brightness(1.22); } 70% { filter: brightness(1.12); } 72% { filter: brightness(.86); } }
    @keyframes hr-pulse { 0%, 100% { opacity: .5; } 50% { opacity: 1; } }
    @keyframes hr-beat { 0%, 40%, 100% { filter: none; } 8%, 26% { filter: var(--hr-bf, brightness(1.8)); } 16% { filter: none; } }
    @keyframes hr-scan { from { background-position: 0% 0; } to { background-position: 100% 0; } }
    @keyframes hr-scan-y { from { background-position: 0 100%; } to { background-position: 0 0%; } }
    @keyframes hr-spark { to { background-position: 17px 0, 29px 0; } }
    @keyframes hr-twinkle { from { opacity: .35; } to { opacity: 1; } }
    @media (prefers-reduced-motion: reduce) { [data-fx] .fill, [data-fx] .fill::after { animation: none !important; } }
    @media (forced-colors: active) { [data-fx] .fill, [data-fx] .fill::after { animation: none !important; box-shadow: none !important; background: Highlight !important; filter: none !important; } }
  `;

  // A backup holds settings only: never usage numbers, message counts, the debug log or anything from a provider.
  AM.buildExport = (settings, version, now = new Date()) => {
    const s = AM.mergeSettings(settings);
    const keep = {};
    for (const k of ['widget', 'chatStats', 'meterStyle', 'notify', 'thresholds', 'debug', 'weather', 'weatherUnits', 'weatherStrength', 'bgSpeed', 'weatherStyle', 'bgColours', 'frostedStrips', 'barColours', 'barEffect', 'panelAutoClose', 'resetFormat', 'quotas', 'customSites']) keep[k] = s[k]; // never the place: that is where you are
    return { app: 'headroom', format: 1, version: version || '', exportedAt: now.toISOString(), settings: keep };
  };

  // Everything in a file the user picked is untrusted: rebuilt field by field with type and size checks.
  // Returns { ok: true, settings, sites } or { ok: false, error }. `sites` are the added sites in the file; the caller
  // decides which to keep, because a site needs Chrome's permission, which only the user can grant.
  AM.parseImport = (text) => {
    const fail = (error) => ({ ok: false, error });
    if (typeof text !== 'string' || text.length > 200000) return fail('That file is too large to be an Headroom backup.');
    let j;
    try { j = JSON.parse(text); } catch { return fail('That is not a valid JSON file.'); }
    if (!j || typeof j !== 'object' || (j.app !== 'headroom' && j.app !== 'ai-meter') || !j.settings || typeof j.settings !== 'object' || Array.isArray(j.settings)) {
      return fail('That file is not an Headroom backup.');
    }
    const s = j.settings;
    const num = (v) => typeof v === 'number' && isFinite(v);
    const out = {};
    for (const k of ['widget', 'chatStats', 'notify', 'debug', 'weather', 'frostedStrips', 'panelAutoClose']) if (typeof s[k] === 'boolean') out[k] = s[k];
    if (['bar-top', 'bar-bottom', 'bar-left', 'bar-right'].includes(s.meterStyle)) out.meterStyle = s.meterStyle;
    if (s.weatherUnits === 'c' || s.weatherUnits === 'f') out.weatherUnits = s.weatherUnits;
    if (AM.BG_IDS.includes(s.weatherStyle)) out.weatherStyle = s.weatherStyle;
    if (Array.isArray(s.bgColours)) out.bgColours = AM.cleanBgColours(s.bgColours);
    if (s.resetFormat === 'clock' || s.resetFormat === 'left') out.resetFormat = s.resetFormat;
    if (AM.BAR_EFFECTS.includes(s.barEffect)) out.barEffect = s.barEffect;
    if (s.barColours && typeof s.barColours === 'object' && !Array.isArray(s.barColours)) out.barColours = AM.cleanBarColours(s.barColours);
    if (typeof s.weatherStrength === 'number' && isFinite(s.weatherStrength)) out.weatherStrength = Math.min(1, Math.max(0.2, s.weatherStrength));
    if (num(s.bgSpeed)) out.bgSpeed = Math.min(2, Math.max(0.25, s.bgSpeed));
    if (Array.isArray(s.thresholds)) {
      const t = s.thresholds.filter((n) => num(n) && n > 0 && n <= 100).slice(0, 10);
      if (t.length) out.thresholds = t;
    }
    if (s.quotas && typeof s.quotas === 'object' && !Array.isArray(s.quotas)) {
      const quotas = {};
      for (const [id, rules] of Object.entries(s.quotas)) {
        if (!/^[A-Za-z0-9:._-]{1,100}$/.test(id) || id === '__proto__' || !Array.isArray(rules) || rules.length > 30) continue;
        const clean = [];
        for (const r of rules) {
          if (!r || typeof r !== 'object' || typeof r.id !== 'string' || r.id.length > 100 || typeof r.label !== 'string' || r.label.length > 100) continue;
          if (typeof r.pattern !== 'string' || r.pattern.length > 200 || !num(r.limit) || r.limit < 0 || r.limit > 1e7 || !num(r.windowHours) || r.windowHours <= 0 || r.windowHours > 24 * 365) continue;
          try { new RegExp(r.pattern); } catch { continue; }
          clean.push({ id: r.id, label: r.label, pattern: r.pattern, limit: r.limit, windowHours: r.windowHours });
        }
        quotas[id] = clean;
      }
      out.quotas = quotas;
    }
    const sites = [];
    if (Array.isArray(s.customSites)) {
      for (const x of s.customSites.slice(0, 50)) {
        if (!x || typeof x.host !== 'string' || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x.host) || x.host.length > 253) continue;
        sites.push({ host: x.host, limit: num(x.limit) && x.limit >= 0 ? x.limit : 0, windowHours: num(x.windowHours) && x.windowHours > 0 ? x.windowHours : 24 });
      }
    }
    return { ok: true, settings: out, sites };
  };

  // ---- "can't read usage here" ----
  // An adapter reports a problem when its usage call fails or its parser finds nothing. Transient errors
  // (the page hasn't made its own calls yet) must not flash a warning, so an 'error' only shows once it has
  // lasted PROBLEM_DELAY_MS; a definite 'signin' (signed out) shows at once.
  AM.PROBLEM_DELAY_MS = 15000;
  AM.problemVisible = (p, now = Date.now()) => !!p && (p.kind === 'signin' || now - (p.since || 0) >= AM.PROBLEM_DELAY_MS);
  // Only warn when nothing real is being shown: real numbers from the provider mean the usage path works.
  AM.problemToShow = (problem, meters, now = Date.now()) =>
    AM.problemVisible(problem, now) && !(meters || []).some((m) => m.source === 'real') ? problem : null;
  AM.describeProblem = (p) => (p && p.kind === 'signin'
    ? { title: 'Sign in to see limits', pill: 'sign in', detail: p.text || 'You are not signed in here, so the site has no limits to show.' }
    : { title: "Can't read usage here", pill: "can't read usage", detail: p && p.text ? String(p.text).slice(0, 160) : 'The site did not return usage in a form Headroom understands.' });
  // "HTTP 401" from an error thrown by ctx.getJSON ("401 /path...") without leaking the path (it can hold ids).
  AM.errText = (e) => {
    const m = String((e && e.message) || e || '').match(/^(\d{3})\b/);
    return m ? 'HTTP ' + m[1] : String((e && e.message) || e || 'request failed').slice(0, 100);
  };
  AM.errIsAuth = (e) => /^40[13]\b/.test(String((e && e.message) || ''));

  // Text for the "Copy debug log" button. Shape-only debug entries (never message text); request URLs are included.
  AM.buildDiagnostics = ({ version, provider, host, problem, meters, log, now = Date.now() }) => {
    const lines = [`Headroom ${version || '?'} | ${provider || '?'} | ${host || '?'} | ${new Date(now).toISOString()}`];
    if (problem) lines.push(`Problem: ${problem.kind}: ${problem.text || ''}`.trim());
    lines.push('Meters: ' + ((meters || []).map((m) => `${m.label} ${AM.meterValue(m)} [${m.source}]`).join('; ') || 'none'));
    const entries = (log || []).filter((e) => !provider || e.provider === provider).slice(0, 40);
    if (!entries.length) lines.push('(No debug entries. Tick Debug in Settings, reload the tab, then copy again for request details.)');
    for (const e of entries) {
      lines.push(AM.redact(`${new Date(e.t).toISOString().slice(11, 19)} ${e.kind || ''} ${e.method || ''}${e.status ? ' ' + e.status : ''} ${e.url || ''}${e.body ? ' | ' + String(e.body).slice(0, 300) : ''}`).replace(/\s+/g, ' ').trim());
    }
    return lines.join('\n');
  };
})();
