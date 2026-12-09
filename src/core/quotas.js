// Provider registry, default estimate rules and settings. No chrome.* or DOM access here.
// Estimate rules are matched top-down against the model name seen in each send; first match wins.
(() => {
  const AM = (globalThis.Headroom = globalThis.Headroom || { adapters: [] });

  // source: what kind of number we can get. 'real' = provider-reported, 'estimate' = local counting.
  AM.PROVIDERS = [
    { id: 'claude', name: 'Claude', hosts: ['claude.ai'], source: 'real' },
    { id: 'chatgpt', name: 'ChatGPT', hosts: ['chatgpt.com', 'chat.openai.com'], source: 'estimate + real (Codex)' },
    { id: 'gemini', name: 'Gemini', hosts: ['gemini.google.com'], source: 'real' },
    { id: 'grok', name: 'Grok', hosts: ['grok.com'], source: 'real' },
    { id: 'perplexity', name: 'Perplexity', hosts: ['perplexity.ai'], source: 'real' },
    { id: 'kimi', name: 'Kimi', hosts: ['kimi.com'], source: 'real' },
    { id: 'deepseek', name: 'DeepSeek', hosts: ['chat.deepseek.com'], source: 'estimate' },
    { id: 'qwen', name: 'Qwen', hosts: ['chat.qwen.ai'], source: 'estimate' },
    { id: 'mistral', name: 'Le Chat', hosts: ['chat.mistral.ai'], source: 'estimate' },
    { id: 'copilot', name: 'Copilot', hosts: ['copilot.microsoft.com', 'copilot.com'], source: 'estimate' },
    { id: 'meta', name: 'Meta AI', hosts: ['meta.ai'], source: 'estimate' },
    { id: 'poe', name: 'Poe', hosts: ['poe.com'], source: 'estimate' },
  ];

  // Must match the isolated-world content_scripts list in manifest.json (checked by tests).
  AM.CONTENT_BUNDLE = [
    'src/core/quotas.js',
    'src/core/common.js',
    'src/core/stats.js',
    'src/core/page-tone.js',
    'src/core/parsers.js',
    'src/core/store.js',
    'src/core/banner.js',
    'src/core/weather-data.js',
    'src/core/widget.js',
    'src/core/chatdom.js',
    'src/adapters/claude.js',
    'src/adapters/chatgpt.js',
    'src/adapters/gemini.js',
    'src/adapters/grok.js',
    'src/adapters/perplexity.js',
    'src/adapters/kimi.js',
    'src/adapters/generic.js',
    'src/content.js',
  ];

  // The weather sky is injected into a tab only when the weather is switched on (see content.js / background.js).
  AM.WEATHER_FILES = ['src/core/sky-palette.js', 'src/core/weather-sky.js']; // the palette first: the sky reads it
  // The fluid background (Settings > Appearance > Background) draws its own canvas and borrows everything else (clearing the page
  // backdrops, the text colour, the message-box plate) from the sky, so it is the same files plus its own renderer.
  AM.FLUID_FILES = [...AM.WEATHER_FILES, 'src/core/fluid-sim.js'];
  // The 2D backgrounds (aurora, stars, gradient, rain, snow, solid, image, usage-reactive) are drawn by scenes.js, on top of the same sky files.
  AM.SCENE_FILES = [...AM.WEATHER_FILES, 'src/core/scenes.js'];

  // Every background there is. `group` is how Settings sorts them; `scene` means scenes.js draws it. The key that holds the choice is weatherStyle.
  AM.BG_STYLES = [
    { id: 'sky', name: 'Weather sky', group: 'Live', desc: 'Your real weather: sun, moon, clouds, rain, snow, fog and lightning, by the hour and the wind.' },
    { id: 'time', name: 'Time of day', group: 'Live', desc: 'The sky follows the clock: dawn, noon, sunset, stars. No place and no network.' },
    { id: 'aurora', name: 'Aurora', group: 'Calm', scene: true, desc: 'Slow northern lights over a dark sky.' },
    { id: 'stars', name: 'Starfield', group: 'Calm', scene: true, desc: 'Twinkling stars, and a shooting star now and then.' },
    { id: 'gradient', name: 'Gradient', group: 'Calm', scene: true, desc: 'Soft colours drifting into each other. You pick the colours.' },
    { id: 'rain', name: 'Rain', group: 'Calm', scene: true, desc: 'Steady rain on a dark grey sky. No place needed.' },
    { id: 'snow', name: 'Snow', group: 'Calm', scene: true, desc: 'Snow falling slowly through a blue night.' },
    { id: 'desert', name: 'Desert', group: 'Calm', scene: true, desc: 'Dark ochre dunes under a huge dim sun, sand blowing off the crests.' },
    { id: 'sandstorm', name: 'Sandstorm', group: 'Calm', scene: true, desc: 'The same dunes in a storm that builds and fades, grit streaking across.' },
    { id: 'desertmono', name: 'Desert, mono', group: 'Calm', scene: true, desc: 'Black and white only: pale dunes under a black sun with a thin halo.' },
    { id: 'fluid', name: 'Fluid', group: 'Calm', desc: 'Dark coloured smoke that swirls, glows and follows your cursor.' },
    { id: 'fluidlight', name: 'Fluid, light', group: 'Calm', desc: 'Soft coloured smoke on a white page that follows your cursor. The text turns dark.' },
    { id: 'fluidmono', name: 'Fluid, mono', group: 'Calm', desc: 'Black and white only: pale smoke swirling on black, following your cursor.' },
    { id: 'fluidlightmono', name: 'Fluid, light mono', group: 'Calm', desc: 'Black and white only: grey smoke swirling on white, following your cursor. The text turns dark.' },
    { id: 'reactive', name: 'Usage-reactive', group: 'Smart', scene: true, desc: 'Calm and blue while you have plenty left, amber when you are close, red at the limit. It moves faster the closer you get.' },
    { id: 'solid', name: 'Solid colour', group: 'Yours', scene: true, desc: 'One colour, nothing moving. Kept dark enough to read.' },
    { id: 'image', name: 'Your image', group: 'Yours', scene: true, desc: 'A picture from your computer, shaded so the text stays readable. It never leaves your computer.' },
  ];
  AM.BG_IDS = AM.BG_STYLES.map((x) => x.id);
  AM.FLUID_IDS = ['fluid', 'fluidlight', 'fluidmono', 'fluidlightmono']; // all drawn by fluid-sim.js; 'light' = white ground, 'mono' = black and white only
  AM.BG_SCENES = AM.BG_STYLES.filter((x) => x.scene).map((x) => x.id);
  AM.DEFAULT_BG_COLOURS = ['#3b2a8c', '#0e7490', '#9d2a6b'];
  // three '#rrggbb' colours for the Gradient (the Solid colour uses the first); anything else falls back to the default
  AM.cleanBgColours = (v) => AM.DEFAULT_BG_COLOURS.map((d, i) => (Array.isArray(v) && typeof v[i] === 'string' && /^#[0-9a-fA-F]{6}$/.test(v[i]) ? v[i].toLowerCase() : d));

  AM.siteScripts = (host) => {
    const matches = [`https://${host}/*`];
    return [
      { id: 'headroom-main-' + host, matches, js: ['src/inject.js'], world: 'MAIN', runAt: 'document_start' },
      { id: 'headroom-iso-' + host, matches, js: AM.CONTENT_BUNDLE, runAt: 'document_start' },
    ];
  };

  const hostMatches =(host, h) => host === h || host.endsWith('.' + h);

  AM.customSiteFor = (host, settings) =>
    ((settings && settings.customSites) || []).find((s) => hostMatches(host, s.host));

  AM.providerForHost = (host, settings) => {
    const p = AM.PROVIDERS.find((x) => x.hosts.some((h) => hostMatches(host, h)));
    if (p) return p;
    const s = AM.customSiteFor(host, settings);
    return s ? { id: 'site:' + s.host, name: s.name || s.host, hosts: [s.host], source: 'estimate', custom: true } : undefined;
  };

  const count = (label, limit = 0, windowHours = 24) => [{ id: 'messages', label, pattern: '.*', limit, windowHours }];

  // Published limits as of 2026-09; they change often, so every rule is editable in settings.
  AM.DEFAULT_QUOTAS = {
    chatgpt: [
      { id: 'thinking', label: 'Thinking', pattern: 'thinking|^o\\d|-t-', limit: 3000, windowHours: 168 },
      { id: 'messages', label: 'Messages', pattern: '.*', limit: 160, windowHours: 3 },
    ],
    gemini: count('Prompts'),
    grok: count('Messages', 0, 168),
    perplexity: count('Queries'),
    kimi: count('Messages'),
    deepseek: count('Messages'),
    qwen: count('Messages'),
    mistral: count('Messages', 25, 24),
    copilot: count('Messages'),
    meta: count('Messages'),
    poe: count('Messages'),
  };

  AM.defaultQuotasFor = (id, settings) => {
    if (AM.DEFAULT_QUOTAS[id]) return AM.DEFAULT_QUOTAS[id];
    if (id.startsWith('site:')) {
      const s = ((settings && settings.customSites) || []).find((x) => 'site:' + x.host === id);
      if (s) return count('Messages', s.limit || 0, s.windowHours || 24);
    }
    return [];
  };

  // Custom colours for the usage levels on the bar and the panel: '#rrggbb' only, anything else is dropped. (The levels are also told apart
  // by shape, so colour is never the only signal.)
  AM.BAR_LEVELS = ['ok', 'close', 'crit', 'empty'];
  AM.BAR_EFFECTS = ['none', 'rainbow', 'nuclear', 'pulse', 'scanner', 'heartbeat', 'sparkle']; // animations for the bar (Settings > Meter)
  AM.cleanBarColours = (v) => {
    const out = {};
    for (const k of AM.BAR_LEVELS) { const x = v && typeof v === 'object' ? v[k] : null; if (typeof x === 'string' && /^#[0-9a-fA-F]{6}$/.test(x)) out[k] = x.toLowerCase(); }
    return out;
  };

  AM.DEFAULT_SETTINGS = {
    widget: true,
    chatStats: true,
    meterStyle: 'bar-top', // 'bar-bottom' | 'bar-top' | 'bar-left' | 'bar-right': a thin bar along that edge of the page
    notify: true,
    thresholds: [75, 90, 100],
    debug: false,
    weather: true, // the weather sky behind the page (needs a place, see weatherPlace)
    weatherPlace: null, // { name, lat, lon }: where the weather is for, coordinates rounded to two decimals
    weatherUnits: 'c', // 'c' | 'f'
    weatherStrength: 1, // 0.2 .. 1: how strongly the sky shows through the page
    bgSpeed: 1, // 0.25 .. 2: how fast the moving backgrounds (rain, snow, aurora, stars, desert, sandstorm...) run
    weatherStyle: 'sky', // which background: see AM.BG_STYLES ('sky' = the real weather, 'fluid' = a dark cursor-following simulation, and the 2D ones)
    bgColours: AM.DEFAULT_BG_COLOURS, // the Gradient's three colours (the Solid colour uses the first)
    panelAutoClose: true, // close the on-page details panel after 10 seconds without any use of it
    resetFormat: 'clock', // how reset times read: 'clock' (resets at 5:23 PM) | 'left' (resets in 3h 20m)
    barEffect: 'none', // an animation for the filled part of the bar: see AM.BAR_EFFECTS
    barColours: {}, // custom level colours for the bar ({ ok, close, crit, empty } as #rrggbb); empty = the defaults
    frostedStrips: false, // blur the page behind the cleared header and composer strips (off by default)
    weatherForce: null, // Settings → "Try a look": { weather?, season?, tod? } instead of the real thing
    quotas: AM.DEFAULT_QUOTAS,
    customSites: [],
  };

  const HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
  const cleanSites = (list) => (Array.isArray(list) ? list : []).filter((x) => x && typeof x.host === 'string' && HOST_RE.test(x.host) && x.host.length <= 253);
  const cleanThresholds = (list) => {
    const t = Array.isArray(list) ? list.filter((n) => typeof n === 'number' && isFinite(n) && n > 0 && n <= 100) : [];
    return t.length ? t : AM.DEFAULT_SETTINGS.thresholds;
  };

  const cleanPlace = (p) => {
    if (!p || typeof p !== 'object') return null;
    const lat = Number(p.lat), lon = Number(p.lon);
    if (!isFinite(lat) || !isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    return { name: typeof p.name === 'string' ? p.name.slice(0, 80) : '', lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100 };
  };
  const WEATHER_KEYS = ['clear', 'partly', 'overcast', 'drizzle', 'rain', 'storm', 'snow', 'fog'];
  const SEASON_KEYS = ['spring', 'summer', 'autumn', 'winter', 'monsoon'];
  const cleanForce = (f) => {
    if (!f || typeof f !== 'object') return null;
    const out = {};
    if (WEATHER_KEYS.includes(f.weather)) out.weather = f.weather;
    if (SEASON_KEYS.includes(f.season)) out.season = f.season;
    if (typeof f.tod === 'number' && isFinite(f.tod) && f.tod >= 0 && f.tod < 24) out.tod = f.tod;
    return Object.keys(out).length ? out : null;
  };

  AM.mergeSettings = (s) => ({
    ...AM.DEFAULT_SETTINGS,
    ...(s || {}),
    quotas: { ...AM.DEFAULT_QUOTAS, ...((s && s.quotas) || {}) },
    meterStyle: s && ['bar-bottom', 'bar-left', 'bar-right'].includes(s.meterStyle) ? s.meterStyle : 'bar-top',
    weather: !(s && s.weather === false),
    weatherPlace: cleanPlace(s && s.weatherPlace),
    weatherUnits: s && s.weatherUnits === 'f' ? 'f' : 'c',
    weatherStrength: typeof (s && s.weatherStrength) === 'number' && isFinite(s.weatherStrength) ? Math.min(1, Math.max(0.2, s.weatherStrength)) : 1,
    weatherStyle: s && AM.BG_IDS.includes(s.weatherStyle) ? s.weatherStyle : 'sky',
    bgSpeed: typeof (s && s.bgSpeed) === 'number' && isFinite(s.bgSpeed) ? Math.min(2, Math.max(0.25, s.bgSpeed)) : 1,
    bgColours: AM.cleanBgColours(s && s.bgColours),
    frostedStrips: !!(s && s.frostedStrips === true),
    barColours: AM.cleanBarColours(s && s.barColours),
    barEffect: AM.BAR_EFFECTS.includes(s && s.barEffect) ? s.barEffect : 'none',
    panelAutoClose: !(s && s.panelAutoClose === false),
    resetFormat: s && s.resetFormat === 'left' ? 'left' : 'clock',
    weatherForce: cleanForce(s && s.weatherForce),
    thresholds: cleanThresholds(s && s.thresholds),
    customSites: cleanSites(s && s.customSites),
  });
})();
