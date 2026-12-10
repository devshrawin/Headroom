(() => {
  const AM = globalThis.Headroom;
  if (window.top !== window) return;

  const host = location.hostname;
  const NOISE = /\/_data\/|cdn-cgi|\/rum\b|analytics|telemetry|statsig|sentry|segment|amplitude|datadog|event_logging|\/ping\b|heartbeat|\/log(s|ging)?\b|\/events?\b|\/t\/?$/i;
  // Debug log records the structure of a request body (key names, model-like values), never message text.
  const MODELISH = /model|mode|kind|type|effort|reasoning/i;
  const bodyShape = (body) => {
    const j = AM.safeJSON(body);
    if (!j || typeof j !== 'object' || Array.isArray(j)) return body ? `(${body.length} chars, not JSON)` : '';
    const parts = Object.keys(j).slice(0, 30).map((k) => {
      const v = j[k];
      if (MODELISH.test(k) && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) return `${k}=${String(v).slice(0, 40)}`;
      if (v && typeof v === 'object' && !Array.isArray(v)) return `${k}{${Object.keys(v).slice(0, 12).join(',')}}`;
      return k;
    });
    return 'keys: ' + parts.join(', ');
  };

  let settings = AM.mergeSettings(null);
  let adapter = null;
  let injectOk = false;
  let chat = null;
  const reqSubs = [];
  const resSubs = [];
  const groups = {};
  const pending = [];
  let problem = null; // { kind: 'error' | 'signin', text, since }
  let problemTimer = 0;

  const alive = () => AM.alive();
  const send = (msg) => {
    if (!alive()) return;
    try { chrome.runtime.sendMessage(msg).catch(() => {}); } catch {}
  };
  const safe = (fn, arg) => {
    try { fn(arg); } catch (e) { console.warn('[Headroom]', e); }
  };
  const dlog = (entry) => {
    if (!settings.debug || !alive()) return;
    const clean = { ...entry };
    if (clean.url) clean.url = AM.redact(clean.url);
    if (clean.body) clean.body = AM.redact(clean.body);
    AM.debugLog({ provider: adapter ? adapter.id : host, ...clean });
  };

  const ctx = {
    quotas: () => settings.quotas[adapter.id] || AM.defaultQuotasFor(adapter.id, settings),
    onRequest: (fn) => reqSubs.push(fn),
    onResponse: (fn) => resSubs.push(fn),
    // ask the page-world hook to repeat the page's own usage request (see inject.js); a no-op where there is none
    replay: () => { if (port) port.postMessage({ kind: 'replay' }); },
    visible: () => document.visibilityState === 'visible',
    debug: () => !!settings.debug,
    log: (...a) => {
      if (!settings.debug) return;
      console.log('[Headroom]', adapter.id, ...a);
      dlog({ kind: 'note', url: host, body: a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ').slice(0, 3000) });
    },
    report(group, meters) {
      groups[group] = meters || [];
      if (group === 'real' && meters && meters.length) problem = null; // real numbers prove the usage path works
      publish();
    },
    // An adapter could not get usage ('error') or the user is signed out ('signin'). Shown in the bar and panel.
    problem(kind, text) {
      const t = String(text || '').slice(0, 160);
      if (!problem || problem.kind !== kind || problem.text !== t) problem = { kind, text: t, since: Date.now() };
      clearTimeout(problemTimer);
      problemTimer = setTimeout(publish, AM.PROBLEM_DELAY_MS + 200); // an 'error' becomes visible after the delay
      publish();
    },
    clearProblem() { problem = null; publish(); },
    setChat(stats) {
      chat = stats;
      publish();
    },
    async getJSON(url, init) {
      if (AM.dead) throw new Error('Headroom was reloaded');
      const r = await fetch(url, { credentials: 'include', ...(init || {}) });
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return r.json();
    },
  };

  function current() {
    const now = Date.now();
    const real = groups.real || [];
    const hasReal = real.length > 0;
    // The provider's own numbers beat guesses: if its main limits say you're not blocked, ignore
    // "limit reached" notices and 429s (which can be false alarms).
    const primary = real.filter((m) => !m.secondary);
    const realSaysOk = primary.length > 0 && primary.every((m) => (AM.pctOf(m) ?? 0) < 95);
    return Object.entries(groups)
      .filter(([g]) => !(adapter.preferReal && hasReal && g === 'estimate'))
      .filter(([g]) => !(realSaysOk && (g === 'banner' || g === 'ratelimit')))
      .flatMap(([, ms]) => ms)
      .filter((m) => m.source !== 'banner' || (m.resetAt ? m.resetAt > now : now - (m.seenAt || now) < 3600e3))
      .map((m) => ({ ...m, pct: AM.pctOf(m) }));
  }

  // The service worker only hears about real changes: chat-length updates, the cache timer and repeated identical
  // reports used to make it rewrite storage (and wake every other tab's storage listener) every few seconds.
  let lastSent = '';
  let lastSentAt = 0;
  function publish() {
    if (!adapter || !alive()) return;
    const meters = current();
    const shown = AM.problemToShow(problem, meters);
    AM.widget.update(adapter.name, meters, settings, settings.chatStats ? chat : null, shown);
    if (sky && sky.scene && skyStyle === 'reactive') sky.scene.set({ level: worstLevel() }); // the usage-reactive background follows the fullest meter
    const msg = { type: 'headroom:usage', provider: adapter.id, name: adapter.name, meters, problem: shown };
    const sig = JSON.stringify([meters, shown && shown.kind, shown && shown.text]);
    // still re-sent every 5 minutes, so the badge and "updated" time stay fresh
    if (sig === lastSent && Date.now() - lastSentAt < 300e3) return;
    lastSent = sig; lastSentAt = Date.now();
    send(msg);
  }

  // Weather (Settings → Weather): the real weather as a living sky behind the page. Its renderer is injected on demand;
  // the data is fetched by the background script and kept in storage ('weather.data'), so tabs never fetch anything.
  AM.loadWeather = (style) => new Promise((resolve, reject) => {
    try {
      chrome.runtime.sendMessage({ type: 'headroom:loadWeather', style: AM.BG_IDS.includes(style) ? style : 'sky' }, (r) => {
        if (chrome.runtime.lastError || !r || !r.ok) reject(new Error((r && r.error) || 'could not load the weather'));
        else resolve();
      });
    } catch (e) { reject(e); }
  });
  let sky = null;
  let skyStyle = null; // which background the mounted one is (a settings weatherStyle value)
  let bgImage = null; // the picture for the 'image' background (an ImageBitmap), decoded from storage
  let bgImageSrc = null; // the stored value it was decoded from
  let skyToken = 0;
  // An orphaned copy (the extension was reloaded or updated) must hand the page back: no sky left running with nobody to turn it off.
  (AM.onShutdown = AM.onShutdown || []).push(() => { skyToken++; if (sky) { try { sky.destroy(); } catch {} sky = null; } });
  let weatherData = null;
  let skyRetries = 0;
  let skyWaitingVisible = false;
  // A plain look is asked for (forced colours, more contrast): no background. When the preference goes away, bring it back.
  try {
    for (const q of ['(forced-colors: active)', '(prefers-contrast: more)']) {
      const mq = window.matchMedia(q);
      const back = () => { if (!mq.matches && !AM.dead) applyWeather(); };
      if (mq.addEventListener) mq.addEventListener('change', back);
      (AM.onShutdown = AM.onShutdown || []).push(() => { try { mq.removeEventListener('change', back); } catch {} });
    }
  } catch {}
  // What the 2D backgrounds need besides the strength: the Gradient's colours, how full the fullest meter is, and the picture.
  const worstLevel = () => { let m = 0; for (const x of current()) if (typeof x.pct === 'number' && x.pct > m) m = x.pct; return Math.min(1, m / 100); };
  const sceneEnv = () => ({ colours: settings.bgColours, level: worstLevel(), image: bgImage, speed: settings.bgSpeed });
  // the stored picture (base64 JPEG): decoded once per change, then handed to the background
  const loadBgImage = async () => {
    let got = null;
    try { got = (await AM.storage.get('bg.image'))['bg.image'] || null; } catch {}
    const src = got && typeof got.data === 'string' ? got.data : null;
    if (src === bgImageSrc) return;
    bgImageSrc = src;
    try { if (bgImage && bgImage.close) bgImage.close(); } catch {}
    bgImage = null;
    if (src && AM.Scenes) { try { bgImage = await AM.Scenes.decodeImage(src); } catch { bgImage = null; } }
    if (sky && sky.scene && skyStyle === 'image') sky.scene.set({ image: bgImage });
  };
  const applyWeather = async () => {
    const token = ++skyToken;
    // Only the real weather sky needs a place and a forecast; every other background (and the sky that just follows the clock) needs neither.
    const style = AM.BG_IDS.includes(settings.weatherStyle) ? settings.weatherStyle : 'sky';
    const fluid = AM.FLUID_IDS.includes(style);
    const fluidLight = /light/.test(style), fluidMono = /mono/.test(style); // a white ground with dark text; black and white smoke only
    const scene = AM.BG_SCENES.includes(style) ? style : null;
    const show = adapter && settings.weather && (style !== 'sky' || (settings.weatherPlace && (weatherData || settings.weatherForce)));
    if (sky && skyStyle !== style) { sky.destroy(); sky = null; } // another background was chosen: start over
    if (!show) {
      if (sky) { sky.destroy(); sky = null; }
      return;
    }
    // A hidden tab (for example one restored with many others) never gets its own WebGL canvas until it is shown.
    if (!sky && document.hidden) {
      if (!skyWaitingVisible && document.addEventListener) {
        skyWaitingVisible = true;
        document.addEventListener('visibilitychange', function onVisible() {
          if (document.hidden) return;
          skyWaitingVisible = false;
          try { document.removeEventListener('visibilitychange', onVisible); } catch {}
          applyWeather();
        });
      }
      return;
    }
    try {
      if (!AM.WeatherSky || (fluid && !AM.FluidSim) || (scene && !AM.Scenes)) await AM.loadWeather(style);
      if (token !== skyToken || !AM.WeatherSky) return;
      if (scene === 'image') { await loadBgImage(); if (token !== skyToken) return; }
      if (!sky) {
        sky = AM.WeatherSky.mount({
          strength: settings.weatherStrength,
          frost: settings.frostedStrips,
          fluid,
          fluidLight,
          fluidMono,
          scene,
          sceneEnv: scene ? sceneEnv() : null,
          // The renderer has destroyed itself after a lost graphics context: try again, at most 3 times per page load.
          onLost: () => {
            sky = null;
            if (skyRetries < 3) { skyRetries++; setTimeout(applyWeather, 5000); }
          },
          // Windows high contrast / forced colours (or prefers-contrast: more) switched on while it was running: it has handed the page
          // back; forget it so it can come back when the setting goes away (see the media query listeners below).
          onDisabled: () => { sky = null; },
        });
        if (!sky) return;
        skyStyle = style;
      } else { sky.setStrength(settings.weatherStrength); if (sky.setFrost) sky.setFrost(settings.frostedStrips); if (scene && sky.scene) sky.scene.set(sceneEnv()); }
      if (fluid || scene) sky.setState({});
      else if (style === 'time') { const st = AM.WEATHER.skyState(settings.weatherPlace ? weatherData : null, Date.now(), { weather: 'clear' }); st.live = true; st.windX = 0; st.windY = 0; sky.setState(st); } // the clock, clear weather
      else sky.setState(AM.WEATHER.skyState(weatherData, Date.now(), settings.weatherForce));
    } catch (e) { console.warn('[Headroom] weather', e); }
  };

  // "Copy debug log": diagnostics for the current provider, from this tab's state plus the stored debug log.
  AM.copyDiagnostics = async () => {
    let log = [];
    try { log = (await AM.storage.get('debug.log'))['debug.log'] || []; } catch {}
    let version = '';
    try { version = chrome.runtime.getManifest().version; } catch {}
    return copyText(AM.buildDiagnostics({ version, provider: adapter && adapter.id, host, problem, meters: current(), log }));
  };

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;left:-9999px;top:0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch { return false; }
  }

  function handle(d) {
    if (d.kind === 'pong') {
      injectOk = true;
      dlog({ kind: 'status', url: host, body: `network hook active (fetch hooked: ${d.fetchHooked})` });
      return;
    }
    if (d.kind === 'request') {
      reqSubs.forEach((f) => safe(f, d));
      if ((d.method === 'POST' || d.method === 'WS') && !NOISE.test(d.url)) {
        dlog({ kind: 'request', method: d.method, url: d.url.split('?')[0], body: bodyShape(d.body) });
      }
    } else if (d.kind === 'response') {
      if (!d.shapeOnly) resSubs.forEach((f) => safe(f, d));
      // Only a 429 on the provider's own send or usage endpoints counts, not on telemetry or any other background call.
      if (d.status === 429 && !NOISE.test(d.url) && AM.isLimitEndpoint(d)) {
        const wait = AM.toTime(d.retryAfter, 'rel');
        ctx.report('ratelimit', [{ id: 'ratelimit', label: 'Rate limited', pct: 100, source: 'banner', seenAt: Date.now(), resetAt: wait }]);
      }
      dlog({
        kind: 'response', method: d.method, status: d.status, url: d.url.split('?')[0],
        body: d.binary ? `(binary, ${Math.round((d.body || '').length * 0.75)} bytes)` : (d.shapeOnly ? 'shape: ' : '') + (d.body || '').slice(0, 3000),
      });
    }
  }

  // Private channel to the page-world hook (inject.js). Not window.postMessage: that is readable and forgeable by
  // every script on the page. We hand inject.js one end of a MessageChannel in a 'hello'; only it (it listens first
  // and swallows the event) holds the other end, so a page script cannot post here. Each message is validated.
  let port = null;
  let helloTries = 0;
  function connect() {
    if (port || AM.dead || helloTries >= 6) return;
    helloTries++;
    const ch = new MessageChannel();
    ch.port1.onmessage = (e) => {
      if (AM.dead) return;
      const d = AM.validateInjectMessage(e.data);
      if (!d) return;
      if (!port) { port = ch.port1; checkHook(); } // first valid message from inject.js: the channel is live
      if (adapter) handle(d);
      else if (pending.length < 200) pending.push(d);
    };
    window.postMessage({ source: 'headroom-content', kind: 'hello' }, location.origin, [ch.port2]);
    setTimeout(connect, 1500); // no answer yet (inject.js may start later): try again with a fresh channel
  }
  // inject.js announces itself when it starts, in case we sent our hello before it was listening.
  window.addEventListener('message', (e) => {
    if (!port && e.source === window && e.data && e.data.source === 'headroom-inject' && e.data.kind === 'ready') connect();
  });
  connect();

  function checkHook() {
    if (port) port.postMessage({ kind: 'ping', debug: !!settings.debug });
    setTimeout(() => {
      if (!injectOk) dlog({ kind: 'status', url: host, body: 'network hook NOT active — request/response capture unavailable on this page' });
    }, 3000);
  }

  // A broken adapter (it throws, or its parser chokes on a changed response) must not take the bar, the other
  // handlers or the page down: failures become a visible "can't read usage" problem instead.
  const failed = (what, e) => {
    console.warn('[Headroom]', adapter && adapter.id, what, e);
    if (adapter) ctx.problem('error', 'Headroom hit an internal error reading this site (' + what + ')');
    if (problem) { problem.since = Date.now() - AM.PROBLEM_DELAY_MS; publish(); } // our own failure: show it now, not after the delay
  };
  const refreshAdapter = async () => {
    try { if (adapter && adapter.refresh) await adapter.refresh(); } catch (e) { failed('refresh', e); }
  };

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    // Settings > Help and debug > "Copy page report": the layout around the message box (tag and class names, colours, sizes, our own marks;
    // never any text), for tracing a display problem on a page we cannot see. Only available while the background is loaded in this tab.
    if (msg && msg.type === 'headroom:pageReport') {
      if (!adapter || !AM.WeatherSky || !AM.WeatherSky.pageReport) { reply({ ok: false, error: 'off' }); return; }
      try {
        let version = '';
        try { version = chrome.runtime.getManifest().version; } catch {}
        reply({ ok: true, text: JSON.stringify({ version, host, report: AM.WeatherSky.pageReport() }), host });
      } catch (e) { reply({ ok: false, error: 'failed' }); }
      return;
    }
    // Settings > Stats for nerds > "Import Claude history": the adapter reads the send times of your recent chats and hands them back
    if (msg && msg.type === 'headroom:claudeHistory') {
      if (!adapter || typeof adapter.history !== 'function') { reply({ ok: false, error: 'not-claude' }); return; }
      adapter.history(Math.min(200, Math.max(1, Number(msg.max) || 100))).then((r) => reply({ ok: true, events: r.events, chats: r.chats })).catch((e) => reply({ ok: false, error: String((e && e.message) || e).slice(0, 80) }));
      return true;
    }
    if (msg && msg.type === 'headroom:refresh' && adapter) {
      refreshAdapter().finally(() => reply({ ok: true }));
      return true;
    }
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local' || !adapter) return;
    if (changes['weather.data']) { weatherData = changes['weather.data'].newValue || null; applyWeather(); }
    if (changes['bg.image']) { loadBgImage(); } // a new picture (or none) for the Your image background
    if (changes.whatsnew) { AM.whatsNewState = changes.whatsnew.newValue || null; publish(); } // the "What's new" line in the details panel
    if (!changes.settings) return;
    const prev = settings;
    settings = AM.mergeSettings(changes.settings.newValue);
    if (settings.debug !== prev.debug) checkHook();
    const changed = (k) => JSON.stringify(settings[k]) !== JSON.stringify(prev[k]);
    // Only the weather keys restart the sky, and only limit rules or sites call the provider again. Before, every change
    // (dragging the bar, moving the strength slider) re-fetched usage and the whole open chat in every AI tab.
    if (['weather', 'weatherPlace', 'weatherStrength', 'bgSpeed', 'weatherForce', 'weatherStyle', 'bgColours', 'frostedStrips'].some(changed)) applyWeather();
    if (['quotas', 'customSites'].some(changed)) refreshAdapter();
    publish();
  });

  AM.loadSettings()
    .catch(() => AM.mergeSettings(null))
    .then((s) => {
      settings = s;
      adapter = AM.adapterFor(host, settings);
      if (!adapter) return;
      // Lets the on-page panel change a setting (e.g. "Turn off background"); onChanged below applies it.
      AM.setSetting = async (key, value) => {
        const patch = key && typeof key === 'object' ? key : { [key]: value };
        const { settings: stored } = await AM.storage.get('settings');
        await AM.storage.set({ settings: { ...(stored || {}), ...patch } });
      };
      try { adapter.init(ctx); } catch (e) { failed('start', e); }
      try { AM.banner.watch(ctx); } catch (e) { console.warn('[Headroom] banner', e); }
      pending.splice(0).forEach(handle);
      publish();
      checkHook();
      AM.storage.get('whatsnew').then((r) => { AM.whatsNewState = (r && r.whatsnew) || null; publish(); }, () => {});
      AM.storage.get('weather.data').then((r) => { weatherData = (r && r['weather.data']) || null; applyWeather(); }, () => applyWeather());
    });
})();
