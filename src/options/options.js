// Headroom settings: one page at a time, everything saves as you change it.
// [redesign] marks the parts changed for the wide-screen layout (markup only; what each setting does is unchanged).
const AM = globalThis.Headroom;
const $ = (s, r = document) => r.querySelector(s);
const pending = (id) => WN.pending.includes(id);
const newTag = (id) => (pending(id) ? ' <span class="new-pill">New</span>' : '');
const pagePill = (pageId) => (pageId !== 'new' && AM.WHATS_NEW.some((x) => x.page === pageId && pending(x.id)) ? ' <span class="new-pill">New</span>' : '');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const main = $('#main');
let S;
let WN = { pending: [], seen: {}, titles: [], panelDismissed: false }; // what's new: the features this person has not looked at yet (see core/whatsnew.js)
let highlightNext = null; // a selector to flash on the next page that renders (the "Open" buttons of the What's new page)
let page = 'weather';
let query = '';

// The Background choice: one of AM.BG_STYLES (quotas.js). The key that holds it is `weatherStyle`. Anything unknown counts as the Weather sky.
const BG_KEY = 'weatherStyle';
const bgOf = () => (S && AM.BG_IDS.includes(S[BG_KEY]) ? S[BG_KEY] : 'sky');
const bgName = (id) => (AM.BG_STYLES.find((x) => x.id === id) || { name: 'Weather sky' }).name;

// ---------- pages ----------
const IC = {
  sun: 'M8 10.5a2.5 2.5 0 1 0 0-5a2.5 2.5 0 1 0 0 5 M8 1.5v1.5 M8 13v1.5 M1.5 8H3 M13 8h1.5 M3.4 3.4l1 1 M11.6 11.6l1 1 M3.4 12.6l1-1 M11.6 4.4l1-1',
  gauge: 'M2.8 11.5a5.5 5.5 0 1 1 10.4 0 M8 9l2.2-2.2',
  sliders: 'M3 4h10 M3 8h10 M3 12h10 M6 2.5v3 M10 6.5v3 M5 10.5v3',
  spark: 'M8 1.8l1.5 4.2 4.2 1.5-4.2 1.5L8 13.2 6.5 9 2.3 7.5 6.5 6z',
  chart: 'M3 13.5V8 M8 13.5V2.5 M13 13.5V5.5',
  nerd: 'M8 14.4a6.4 6.4 0 1 0 0-12.8a6.4 6.4 0 1 0 0 12.8 M5.2 8.9a1.9 1.9 0 1 0 0-3.8a1.9 1.9 0 1 0 0 3.8 M10.8 8.9a1.9 1.9 0 1 0 0-3.8a1.9 1.9 0 1 0 0 3.8 M7.1 7h1.8 M5.8 11.2c.6.7 1.4 1 2.2 1s1.6-.3 2.2-1',
  bell: 'M4 11.5h8l-1-1.5V7a3 3 0 0 0-6 0v3z M6.5 13a1.5 1.5 0 0 0 3 0',
  globe: 'M8 14a6 6 0 1 0 0-12a6 6 0 1 0 0 12 M2 8h12 M8 2c1.7 1.8 2.5 3.8 2.5 6S9.7 12.2 8 14C6.3 12.2 5.5 10.2 5.5 8S6.3 3.8 8 2',
  box: 'M2.5 5.5l5.5-3 5.5 3v5l-5.5 3-5.5-3z M2.5 5.5L8 8.5l5.5-3 M8 8.5v5',
  help: 'M8 14a6 6 0 1 0 0-12a6 6 0 1 0 0 12 M6.3 6.2a1.8 1.8 0 1 1 2.6 1.6c-.6.3-.9.7-.9 1.3 M8 11.2h.01',
  search: 'M7 12a5 5 0 1 0 0-10a5 5 0 1 0 0 10 M10.6 10.6L14 14',
  chev: 'M6 4l4 4-4 4',
  pin: 'M8 14.5s4.5-4.2 4.5-7.8a4.5 4.5 0 1 0-9 0c0 3.6 4.5 7.8 4.5 7.8z M8 8.5a1.8 1.8 0 1 0 0-3.6a1.8 1.8 0 1 0 0 3.6',
  lock: 'M4 7.5h8v6H4z M5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2',
  wand: 'M3 13l7-7 M9 3.5v2 M12.5 7h-2 M11.8 4.2l-1.4 1.4 M4.5 3v2 M3.5 4h2 M13 11v2 M12 12h2',
  drop: 'M8 2.5s4 4.3 4 7.2a4 4 0 0 1-8 0c0-2.9 4-7.2 4-7.2z',
  info: 'M8 14a6 6 0 1 0 0-12a6 6 0 1 0 0 12 M8 7.5v3.5 M8 5h.01',
};
const ic = (n) => `<svg class="ic" viewBox="0 0 16 16" aria-hidden="true"><path d="${IC[n]}"></path></svg>`;
const PAGES = [
  { id: 'weather', label: 'Appearance', icon: 'sun', title: 'Appearance', desc: 'How Headroom looks: a living background behind your AI chat (the real weather, the time of day, an aurora, stars, rain, snow, a gradient, a fluid, your own colour or picture, or one that follows your usage).' },
  { id: 'meter', label: 'Meter', icon: 'gauge', title: 'Meter', desc: 'The thin usage bar along the edge of the page: where it sits, its colours, its effect and the details panel.' },
  { id: 'limits', label: 'Limits', icon: 'sliders', title: 'Estimate limits', desc: 'For sites that show no usage, Headroom counts your messages against limits you set.' },
  { id: 'alerts', label: 'Notifications', icon: 'bell', title: 'Notifications', desc: 'Desktop alerts as a limit fills up and when it resets.' },
  { id: 'sites', label: 'Other AI sites', icon: 'globe', title: 'Other AI sites', desc: 'Add any AI chat site that is not built in.' },
  { id: 'data', label: 'Backup and data', icon: 'box', title: 'Backup and data', desc: 'Export your settings, bring them back, or start fresh.' },
  { id: 'help', label: 'Help and debug', icon: 'help', title: 'Help and debug', desc: 'Version, privacy, and the debug log for when a number looks wrong.' },
  { id: 'stats', label: 'Stats for nerds', icon: 'nerd', title: 'Stats for nerds', desc: 'How you use your AI sites: which ones, when, and how close you get to the limits. Counted here in your browser, never any text, never sent anywhere.' },
  { id: 'new', label: "What's new", icon: 'spark', title: "What's new", desc: 'The features added to Headroom, with a button to each one.' },
];
const INDEX = [
  ['Background: weather sky, time of day, aurora, starfield, gradient, rain, snow, fluid, solid colour, your own image, usage-reactive', 'weather'], ['Your own image as the background', 'weather'], ['Gradient and solid colour: pick the colours', 'weather'], ['Usage-reactive background: calm to red as you near the limit', 'weather'],
  ['Show the background', 'weather'], ['Close the details panel by itself after 10 seconds', 'meter'], ['Page report: copy the layout of a page to trace a display problem', 'help'], ['Bar colours and presets: pink, neon green and more', 'meter'], ['Bar effect: rainbow, nuclear, pulse, scanner, heartbeat, sparkle animation', 'meter'], ['Background: weather sky or fluid', 'weather'], ['Your place and location', 'weather'], ['City search', 'weather'], ['Temperature units', 'weather'], ['Sky strength', 'weather'],
  ['Frosted strips', 'weather'], ['Try a look: weather, season, time of day', 'weather'], ['Show the meter', 'meter'], ['Meter position: top, bottom, left or right', 'meter'], ['Chat length and cache details', 'meter'],
  ['Stats for nerds: usage stats, messages per day, sites, models, busiest hours', 'stats'], ['Export usage stats as CSV', 'stats'], ['Clear usage stats', 'stats'], ['Limit pressure: how often a limit reached an alert', 'stats'],
  ["What's new: the latest features, with a button to each", 'new'], ['New features, release notes, changelog', 'new'],
  ['Estimate limits and rules', 'limits'], ['Notification thresholds', 'alerts'], ['Desktop notifications', 'alerts'], ['Add a site', 'sites'],
  ['Export settings', 'data'], ['Import settings', 'data'], ['Restore defaults', 'data'], ['Clear usage data', 'data'], ['Debug log', 'help'], ['Privacy policy', 'help'],
];

// ---------- saving ----------
let saveTimer = 0, statusTimer = 0;
// What this page last wrote, in a key-order-independent form, so its own writes are told apart from changes made elsewhere.
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((key) => [key, x[key]])) : x));
const written = [];
const remember = (v) => { written.push(canon(v)); if (written.length > 20) written.shift(); };
function status(msg, ms = 2600) {
  const el = $('#saved');
  el.textContent = msg;
  clearTimeout(statusTimer);
  statusTimer = setTimeout(() => { el.textContent = 'All changes saved'; }, ms);
}
let dirty = false; // a change is waiting for the 300 ms save delay
function save() {
  clearTimeout(saveTimer);
  dirty = true;
  $('#saved').textContent = 'Saving…';
  saveTimer = setTimeout(async () => {
    dirty = false;
    S = AM.mergeSettings(S);
    remember(S);
    await chrome.storage.local.set({ settings: S });
    refreshNav(); // [redesign] update the sidebar summaries
    status('All changes saved · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 4000);
  }, 300);
}
async function saveNow() {
  clearTimeout(saveTimer);
  dirty = false;
  S = AM.mergeSettings(S);
  remember(S);
  await chrome.storage.local.set({ settings: S });
  refreshNav(); // [redesign]
}

// ---------- row helpers ----------
const row = (title, desc, control, cls = '') => `<div class="set-row${cls ? ' ' + cls : ''}"><div class="set-l"><div class="set-t">${title}</div>${desc ? `<div class="set-d">${desc}</div>` : ''}</div><div class="set-c">${control}</div></div>`;
const sw = (k, label, on) => `<label class="sw"><input type="checkbox" data-k="${k}" ${on ? 'checked' : ''}><span class="tr"></span><span>${esc(label)}</span></label>`;
const seg = (k, opts, cur, label) => `<div class="seg" role="radiogroup"${label ? ` aria-label="${esc(label)}"` : ''}>${opts.map(([v, l]) => `<label><input type="radio" name="${k}" data-k="${k}" value="${esc(v)}" ${v === cur ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>`;
const sel = (id, opts, cur) => `<select id="${id}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
// [redesign] layout helpers: a page heading, a titled card, the card grid.
const head = (p, extra = '') => `<header class="page-head"><h1 class="page-h">${esc(p.title)}</h1><p class="page-d">${p.desc}${extra}</p></header>`;
const card = (title, body, { icon = '', sub = '', cls = '', attrs = '' } = {}) =>
  `<section class="card${cls ? ' ' + cls : ''}"${attrs ? ' ' + attrs : ''}>${title ? `<header class="card-h">${icon ? ic(icon) : ''}<div><h2 class="card-t">${title}</h2>${sub ? `<p class="card-d">${sub}</p>` : ''}</div></header>` : ''}${body}</section>`;
const grid = (...cards) => `<div class="grid">${cards.join('')}</div>`;

// ---------- weather ----------
const TODS = [['live', 'Live'], ['6.4', 'Dawn'], ['9', 'Morning'], ['12.5', 'Noon'], ['17.3', 'Golden hour'], ['18.4', 'Sunset'], ['23', 'Night']];
function ago(t) {
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? m + ' min ago' : Math.round(m / 60) + ' h ago';
}
// The backgrounds, drawn as a gallery of live previews: the weather sky and the fluid are CSS pictures (see .thumb in options.css), the rest are small
// canvases that Scenes.preview() animates while they are on screen. Sorted into groups.
const BG_GROUPS = [['Live', 'Follow the real world'], ['Calm', 'Atmosphere, nothing to set up'], ['Smart', 'Tells you something'], ['Yours', 'Your colour, your picture']];
const thumb = (v) => AM.FLUID_IDS.includes(v)
  ? '<span class="thumb th-fluid' + (/light/.test(v) ? ' th-fluidlight' : '') + (/mono/.test(v) ? ' th-mono' : '') + '"><i class="f1"></i><i class="f2"></i><i class="f3"></i><i class="f4"></i><span class="tw"><b></b><s></s><s class="r"></s></span></span>'
  : v === 'sky'
    ? '<span class="thumb th-sky"><i class="sun"></i><i class="cl c1"></i><i class="cl c2"></i><span class="tw"><b></b><s></s><s class="r"></s></span></span>'
    : `<span class="thumb th-live"><canvas data-scene="${v}" aria-hidden="true"></canvas><span class="tw"><b></b><s></s><s class="r"></s></span></span>`;
function bgPicker(bg) {
  const tile = ({ id: v, name, desc }) => `
    <label class="bgopt">
      <input type="radio" name="${BG_KEY}" data-k="${BG_KEY}" value="${v}" ${bg === v ? 'checked' : ''}>
      <span class="bg-in">
        ${thumb(v)}
        <span class="bg-body">
          <span class="bg-top"><span class="bg-name">${esc(name)}</span><span class="bg-sel" aria-hidden="true"><span class="radio"></span><span class="on">Selected</span><span class="off">Choose</span></span></span>
          <span class="bg-desc">${esc(desc)}</span>
        </span>
      </span>
    </label>`;
  return `<div class="bgpicker" role="radiogroup" aria-label="Background">${BG_GROUPS.map(([g, hint]) => `<div class="bg-group"><div class="bg-gh"><h3>${g}</h3><span>${hint}</span></div><div class="bgpick gal">${AM.BG_STYLES.filter((x) => x.group === g).map(tile).join('')}</div></div>`).join('')}</div>`;
}
// small live previews: one canvas each, driven by Scenes.preview() and stopped when the page re-renders
let previews = [], previewSeq = 0;
const stopPreviews = () => { for (const p of previews) { try { p.p.destroy(); } catch {} } previews = []; };
async function mountPreviews() {
  const my = ++previewSeq;
  stopPreviews();
  if (!AM.Scenes || page !== 'weather' || query.trim()) return;
  let image = null;
  try { const v = (await chrome.storage.local.get('bg.image'))['bg.image']; if (v && v.data) image = await AM.Scenes.decodeImage(v.data); } catch { /* no picture: the tile shows the plain dark one */ }
  if (my !== previewSeq) return;
  const colours = AM.cleanBgColours(S.bgColours), lv = $('#react-level');
  for (const cv of document.querySelectorAll('canvas[data-scene]')) {
    const demo = cv.hasAttribute('data-demo');
    const p = AM.Scenes.preview(cv, cv.dataset.scene, { colours, image, level: demo && lv ? Number(lv.value) / 100 : 0, autoLevel: !demo });
    if (p) previews.push({ el: cv, p });
  }
}
const speedLabel = (v) => (v === 1 ? 'Normal' : (Math.round(v * 100) / 100) + '×');
const previewSet = (o, onlyDemo) => { for (const { el, p } of previews) if (!onlyDemo || el.hasAttribute('data-demo')) p.set(o); };

// Gradient and Solid colour: three colours, with presets. The Solid colour only uses the first.
const BG_PRESETS = [['dusk', 'Dusk', ['#3b2a8c', '#0e7490', '#9d2a6b']], ['ocean', 'Ocean', ['#0b3d91', '#0e7490', '#1b998b']], ['ember', 'Ember', ['#8c2a2a', '#b4531a', '#5b1f6b']], ['forest', 'Forest', ['#14532d', '#0f766e', '#365314']], ['candy', 'Candy', ['#9d2a6b', '#6d28d9', '#0e7490']], ['mono', 'Mono', ['#2a2d36', '#3a3f4d', '#1c1e26']]];
const sameBg = (a, b) => a.every((c, i) => c === b[i]);
function bgColourCard() {
  const cur = AM.cleanBgColours(S.bgColours);
  const presets = BG_PRESETS.map(([id, label, c]) => `<button type="button" class="preset" data-act="bgPreset" data-preset="${id}" aria-pressed="${sameBg(cur, c)}"><span class="preset-dots" aria-hidden="true">${c.map((x) => `<i style="background:${x}"></i>`).join('')}</span><span>${esc(label)}</span></button>`).join('');
  const rows = cur.map((c, i) => `<div class="colour-row"><label for="bgc-${i}"><b>Colour ${i + 1}</b> <span class="muted">${i === 0 ? 'also the Solid colour' : 'Gradient only'}</span></label><span class="colour-in"><input type="color" id="bgc-${i}" data-bgcol="${i}" value="${c}"><code id="bgcv-${i}">${c}</code></span></div>`).join('');
  return card('Colours', `
    ${row('Presets', 'One click, then fine-tune below.', `<div class="presets" role="group" aria-label="Colour presets">${presets}</div>`, 'stack')}
    ${row('Your own colours', 'Very bright colours are pulled down to a darker shade, so the text on top stays readable.', `<div class="colours">${rows}</div>`, 'stack')}`, { icon: 'drop', sub: 'For the Gradient and the Solid colour.', attrs: 'data-for="gradient solid"' });
}
function bgImageCard(img) {
  const prev = img && img.data ? `<img class="bg-prev" alt="The picture used as the background" src="data:image/jpeg;base64,${img.data}">` : '<div class="muted">No picture yet.</div>';
  return card('Your image', `
    ${row('Picture', 'Any photo or wallpaper. It is shrunk to fit, shaded so the text stays readable, and kept on this computer only: it is never uploaded.', `${prev}<div class="row"><button class="btn primary" type="button" data-act="bgImagePick">${img && img.data ? 'Choose another…' : 'Choose an image…'}</button>${img && img.data ? '<button class="btn" type="button" data-act="bgImageRemove">Remove it</button>' : ''}<input type="file" id="bg-file" accept="image/*" hidden></div><div id="bg-msg" class="muted" role="status"></div>`, 'stack')}`, { icon: 'info', sub: 'For Your image only.', attrs: 'data-for="image"' });
}
const reactiveCard = () => card('Try it', `
    ${row('Pretend you have used…', 'Drag to see the background at different levels. The real one follows your fullest meter, on whichever AI site you are looking at.', `<input type="range" id="react-level" min="0" max="100" step="1" value="30" aria-label="Pretend usage level"><div class="muted" id="react-v">30%</div>`, 'stack')}
    <div class="react-demo"><canvas data-scene="reactive" data-demo aria-hidden="true"></canvas></div>`, { icon: 'gauge', sub: 'For the Usage-reactive background only.', attrs: 'data-for="reactive"' });
// The weather sky is on but has no place: it would show nothing, so asking for the place comes first, at the top of the page.
const needPlace = () => !!S && S.weather !== false && bgOf() === 'sky' && !S.weatherPlace;
function placeCta() {
  return `<section class="card place-cta" aria-labelledby="h-cta">
    <header class="card-h">${ic('pin')}<div><h2 class="card-t" id="h-cta">One more step: choose where you are</h2><p class="card-d">The weather sky is on, but it needs a place to show anything. Nothing else is asked.</p></div></header>
    <div class="set-row stack"><div class="set-c">
      <div class="row"><button class="btn primary" type="button" data-act="locate">${ic('pin')}Use my location</button><button class="btn" type="button" data-act="focusCity">Type a city instead</button></div>
      <div id="wmsg-top" class="muted" role="status"></div>
    </div></div>
  </section>`;
}
// after a render that now shows the banner (or the place card): put the cursor in the city box
const focusCity = () => { const i = $('#city'); if (i) { i.scrollIntoView({ block: 'center', behavior: 'smooth' }); i.focus({ preventScroll: true }); } };
async function weatherPage() {
  const got = await chrome.storage.local.get(['weather.data', 'weather.error', 'bg.image']);
  const data = got['weather.data'] || null, err = got['weather.error'] || null, bgImg = got['bg.image'] || null;
  const place = S.weatherPlace;
  const d = data ? AM.WEATHER.describe(data, S.weatherUnits, null) : null;
  const f = S.weatherForce || {};
  const W = AM.WEATHER.WEATHERS, SE = AM.WEATHER.SEASONS;
  const bg = bgOf();
  // [redesign] a small sky tile beside the reading (decoration only: the words say the same)
  const st = data ? AM.WEATHER.skyState(data, Date.now(), null) : null;
  const night = st ? (st.rise != null ? st.tod < st.rise || st.tod > st.set : st.tod < 6.3 || st.tod > 18.4) : false;
  const tile = `<span class="now-sky ${st ? 'wx-' + st.weather : 'wx-none'}${night ? ' is-night' : ''}" aria-hidden="true"><i class="o"></i><i class="cl"></i><i class="fx"></i></span>`;
  const placeHtml = place
    ? `<span class="pill-st ok"><span class="dot"></span>${esc(place.name || 'Your place')}</span> <span class="muted">${place.lat}, ${place.lon}</span>`
    : `<span class="pill-st warn"><span class="dot"></span>Not set yet</span>`;
  const now = d
    ? `<div class="now">${tile}<div><div class="big">${esc(d.temp)} <span class="big-l">${esc(d.label)}</span></div><div class="muted">${esc(d.season)} · wind ${d.wind} km/h · updated ${ago(data.t)}</div></div></div>`
    : `<div class="now">${tile}<div class="muted">${place ? 'No weather yet. It loads in a moment, or press refresh.' : 'Choose a place first.'}</div></div>`;
  return `<div class="wx" data-bg="${bg}">
  ${head(PAGES[0])}
  ${needPlace() ? placeCta() : ''}
  <section class="card hero" aria-labelledby="h-bg">
    ${row('Show the background', 'A background behind the chat on the AI sites you use. It never blocks the page or your clicks.', sw('weather', 'On', S.weather), 'master')}
    <div class="hero-pick">
      <div class="hero-h"><h2 class="card-t" id="h-bg">Background${newTag('backgrounds')}</h2><p class="card-d">Pick one. Only one is active at a time. Every one is kept dark enough that the text stays readable.</p></div>
      <div class="tune" role="group" aria-label="Tune the background">
        <div class="tune-h"><b>Tune it</b><span>Applies to whichever background you pick below, live in every open tab.</span></div>
        ${row('Strength', 'How strongly the background shows through the page. Text switches between dark and white on its own, so it stays readable at any setting.', `<input type="range" min="20" max="100" step="5" value="${Math.round(S.weatherStrength * 100)}" data-k="weatherStrength" data-div="100" aria-label="Background strength"><div class="muted" id="strv">${Math.round(S.weatherStrength * 100)}%</div>`)}
        <div data-for="motion">${row('Motion speed', 'How fast rain falls, snow drifts, the aurora flows, stars twinkle and the desert blows. Shown only for backgrounds that move. Reduced-motion still freezes them.', `<input type="range" min="25" max="200" step="25" value="${Math.round(S.bgSpeed * 100)}" data-k="bgSpeed" data-div="100" aria-label="Motion speed"><div class="muted" id="spdv">${speedLabel(S.bgSpeed)}</div>`)}</div>
        ${row('Frosted strips', 'Blur the page behind the header and the strip around the message box, so text scrolling under them stays hidden while the background still shows. Off by default.', sw('frostedStrips', 'On', S.frostedStrips))}
      </div>
      ${bgPicker(bg)}
    </div>
  </section>
  ${grid(
    card('Your place', `
      ${row('Where the weather is for', 'Pick one of the two ways.', `<div>${placeHtml}</div>`)}
      <div class="set-row stack"><div class="set-c">
        <div class="row"><button class="btn primary" type="button" data-act="locate">${ic('pin')}Use my location</button><span class="muted">asks Chrome once</span></div>
        <div class="row"><input class="wide" id="city" type="search" placeholder="or type a city, then press Enter" aria-label="City"><button class="btn" type="button" data-act="search">Search</button></div>
        <div id="found" class="results" hidden></div>
        <div id="wmsg" class="muted" role="status"></div>
      </div></div>`, { icon: 'pin', sub: 'For the Weather sky only.', attrs: 'data-sky-only' }),
    card('Right now', `
      ${row('', '', `${now}${err ? `<div class="note warn">Could not reach the weather service: ${esc(err.error)}</div>` : ''}<div class="row"><button class="btn sm" type="button" data-act="refresh" ${place ? '' : 'disabled'}>Refresh now</button></div>`, 'stack')}
      ${row('Units', '', seg('weatherUnits', [['c', '°C'], ['f', '°F']], S.weatherUnits, 'Temperature units'))}`, { icon: 'sun', sub: 'Refreshed every 20 minutes in the background.', attrs: 'data-sky-only' }),
    card('Try a look', `
      ${row('Weather and time', 'See any weather, season or hour on your pages, for testing. Live shows the real thing.', `
        <div class="pick3">
          <label class="fld"><span>Weather</span>${sel('f-w', [['live', 'Live weather'], ...Object.keys(W).map((k) => [k, W[k].label])], f.weather || 'live')}</label>
          <label class="fld"><span>Season</span>${sel('f-s', [['live', 'Live season'], ...Object.keys(SE).map((k) => [k, SE[k].label])], f.season || 'live')}</label>
          <label class="fld"><span>Time of day</span>${sel('f-t', TODS, typeof f.tod === 'number' ? String(f.tod) : 'live')}</label>
        </div>
        <div class="row"><button class="btn sm" type="button" data-act="live">Back to live</button></div>`, 'stack')}`, { icon: 'wand', sub: 'For the Weather sky only.', attrs: 'data-sky-only' }),
    bgColourCard(),
    bgImageCard(bgImg),
    reactiveCard(),
    card('About this background', `<div class="set-row"><div class="set-l"><div class="set-d">This background needs no place and fetches nothing. Your place, units, Right now and Try a look are for the Weather sky only, so they are hidden. Strength and Frosted strips still apply. The Time of day sky follows your computer's clock; with a place set it also uses the real sunrise and sunset.</div></div></div>`, { icon: 'info', attrs: 'data-for="time aurora stars gradient rain snow fluid fluidlight fluidmono fluidlightmono solid image reactive"' }),
    card('What leaves your computer', `<div class="set-row stack"><div class="set-c"><div class="note">Only the <b>rounded coordinates</b> of the place you choose (about 1&nbsp;km) go to <b>open-meteo.com</b>, a free weather service, to ask for the forecast. Your location is never sent anywhere else, never tied to who you are, and the place is not part of exported settings. If you type a city name, that text is sent to Open-Meteo's free geocoding service to find the place. Turn the weather off and nothing is sent.</div></div></div>`, { icon: 'lock' }),
  )}
  </div>`;
}

async function setPlace(p) {
  S.weatherPlace = { name: p.name, lat: p.lat, lon: p.lon };
  S.weather = true;
  await saveNow();
  document.querySelectorAll('#wmsg, #wmsg-top').forEach((m) => { m.textContent = 'Place saved. Loading the weather…'; });
  try { await chrome.runtime.sendMessage({ type: 'headroom:weatherNow' }); } catch {}
  status('Place saved');
  render();
}
function useLocation() {
  // An extension page asks for the location with Chrome's normal location prompt, so no manifest permission is needed.
  // (Look #wmsg up again on each update: render() may replace it.)
  const say = (t) => { document.querySelectorAll('#wmsg, #wmsg-top').forEach((m) => { m.textContent = t; }); };
  if (!navigator.geolocation) return say('This browser cannot give a location. Type a city instead.');
  say('Asking Chrome for your location… look for a prompt near the address bar.');
  try {
    navigator.geolocation.getCurrentPosition(
      (pos) => setPlace({ name: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (e) => say(e && e.code === 1
        ? 'Chrome did not give access. Allow location for this page (the icon at the left of the address bar), or type a city instead.'
        : 'Location was not available (' + ((e && e.message) || 'unknown reason') + '). Check that Windows location is on, or type a city instead.'),
      { timeout: 20000, maximumAge: 600000 });
  } catch (e) { say('Location failed (' + ((e && e.message) || e) + '). Type a city instead.'); }
}
async function searchCity() {
  const q = ($('#city') && $('#city').value || '').trim();
  const msg = $('#wmsg');
  if (!q) { if (msg) msg.textContent = 'Type a city name.'; return; }
  if (msg) msg.textContent = 'Searching…';
  try {
    const j = await (await fetch(AM.geocodeUrl(q))).json();
    const list = (j && j.results) || [];
    const box = $('#found');
    if (!list.length) { if (msg) msg.textContent = 'No city found. Try another spelling.'; if (box) box.hidden = true; return; }
    if (msg) msg.textContent = '';
    box.hidden = false;
    box.innerHTML = list.slice(0, 5).map((r, i) => `<button type="button" data-pick="${i}"><b>${esc(r.name)}</b><span class="muted">${esc([r.admin1, r.country].filter(Boolean).join(', '))}</span></button>`).join('');
    box._list = list;
  } catch (e) { if (msg) msg.textContent = 'Search failed: ' + e.message; }
}
// Asks the open AI tabs, most recently used first, for their page report (the content script answers; nothing is read from the page here),
// uses the first one that answers, and copies it. The report is also shown in a box, in case Chrome refuses the copy.
async function pageReport() {
  const say = (t) => { const m = $('#rmsg'); if (m) m.textContent = t; };
  const show = (text) => {
    let box = $('#rtext');
    if (!box) { box = document.createElement('textarea'); box.id = 'rtext'; box.readOnly = true; box.rows = 6; box.className = 'wide'; box.setAttribute('aria-label', 'Page report'); box.style.cssText = 'width:100%;max-width:640px;margin-top:8px;font:12px/1.4 ui-monospace,Consolas,monospace'; const m = $('#rmsg'); if (m) m.after(box); }
    box.value = text;
  };
  say('Looking for an open AI tab…');
  try {
    const hosts = [...AM.PROVIDERS.flatMap((p) => p.hosts), ...((S && S.customSites) || []).map((x) => x.host)];
    const tabs = await chrome.tabs.query({ url: hosts.flatMap((h) => ['https://' + h + '/*', 'https://*.' + h + '/*']) });
    if (!tabs.length) return say('No AI site is open. Open one in another tab (the page with the problem), then press this again.');
    tabs.sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || (b.lastAccessed || 0) - (a.lastAccessed || 0));
    let r = null, off = 0, silent = 0;
    for (const t of tabs) {
      let x = null;
      try { x = await chrome.tabs.sendMessage(t.id, { type: 'headroom:pageReport' }); } catch {}
      if (x && x.ok) { r = x; break; }
      if (x && x.error === 'off') off++; else silent++;
    }
    if (!r) {
      if (off && !silent) return say('Found ' + off + ' AI tab(s), but the background is off in them. Turn it on (Appearance), reload the tab, and try again.');
      return say('Found ' + tabs.length + ' AI tab(s) but none answered. They were probably opened before Headroom was updated: reload the tab with the problem (F5), wait for it to finish loading, then press this again.');
    }
    show(r.text);
    let ok = false;
    try { await navigator.clipboard.writeText(r.text); ok = true; } catch {}
    if (!ok) {
      try { const ta = document.createElement('textarea'); ta.value = r.text; ta.style.cssText = 'position:fixed;left:-9999px;top:0'; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch {}
    }
    if (!ok) { const b = $('#rtext'); if (b) { b.focus(); b.select(); } }
    say(ok ? 'Copied the report from ' + (r.host || 'that tab') + '. Paste it where you were asked for it. (It is also in the box below.)' : 'Chrome did not allow copying, so the report is in the box below: it is selected, press Ctrl+C.');
  } catch (e) { say('Could not get the report (' + String((e && e.message) || e).slice(0, 80) + ').'); }
}
function setBgColour(i, value) {
  if (!(i >= 0 && i < 3)) return;
  const cur = AM.cleanBgColours(S.bgColours); cur[i] = value;
  S.bgColours = AM.cleanBgColours(cur);
  save();
}
// A picture for the "Your image" background: shrunk to at most 1600 px and saved as JPEG (kept under about 900 KB), in this computer's storage only.
async function bgImageSet(file) {
  const say = (t) => { const m = $('#bg-msg'); if (m) m.textContent = t; };
  if (!file || !/^image\//.test(file.type || '')) return say('That is not a picture. Choose a JPG, PNG or WebP image.');
  if (file.size > 30e6) return say('That file is too large. Choose one under 30 MB.');
  say('Working on it…');
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.drawImage(bmp, 0, 0, w, h);
    try { bmp.close(); } catch {}
    let q = 0.82, blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', q));
    while (blob && blob.size > 900e3 && q > 0.4) { q -= 0.1; blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', q)); }
    if (!blob) return say('Could not read that picture.');
    const data = await new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1] || ''); fr.onerror = rej; fr.readAsDataURL(blob); });
    await chrome.storage.local.set({ 'bg.image': { v: 1, data, w, h, t: Date.now() } });
    S[BG_KEY] = 'image'; S.weather = true; await saveNow();
    status('Picture saved');
    return render();
  } catch (e) { say('Could not use that picture (' + String((e && e.message) || e).slice(0, 60) + ').'); }
}
function setColour(level, value) {
  if (!AM.BAR_LEVELS.includes(level)) return;
  S.barColours = AM.cleanBarColours({ ...AM.cleanBarColours(S.barColours), [level]: value });
  save();
}
function pickForce() {
  const w = $('#f-w').value, s = $('#f-s').value, t = $('#f-t').value;
  const out = {};
  if (w !== 'live') out.weather = w;
  if (s !== 'live') out.season = s;
  if (t !== 'live') out.tod = Number(t);
  S.weatherForce = Object.keys(out).length ? out : null;
  save();
}

// ---------- meter, alerts ----------
// ---------- usage stats ----------
let statsRange = 30; // days shown: 7, 30, 90 or 365
let snakeGame = null, statsHeat = null; // the snake game on the heatmap (see snake.js) and the counts it is played on
const PCOL = ['#5b3fbf', '#0e9f8e', '#e07a1f', '#d6336c', '#2f80ed', '#7cb518', '#9b59b6', '#c9a227', '#5d6d7e', '#e74c3c'];
const provName = (p) => { const x = AM.PROVIDERS.find((q) => q.id === p); return x ? x.name : String(p).replace(/^site:/, ''); };
const provColour = (p) => { const i = AM.PROVIDERS.findIndex((q) => q.id === p); if (i >= 0) return PCOL[i % PCOL.length]; let h = 0; for (const ch of String(p)) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return PCOL[h % PCOL.length]; };
const WD = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const hr12 = (h) => (h === 0 ? '12 AM' : h < 12 ? h + ' AM' : h === 12 ? '12 PM' : h - 12 + ' PM');
const shortDay = (k) => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString([], { day: 'numeric', month: 'short' }); };
const plural = (n, w) => n.toLocaleString() + ' ' + w + (n === 1 ? '' : 's');

const sb = (x) => `<div class="sbody">${x}</div>`; // the padded body of a stats card
// A model name as people say it: claude-sonnet-4-5-20250929 -> "Sonnet 4.5", claude-3-5-haiku -> "Haiku 3.5", gpt-4o -> "GPT-4o".
function modelLabel(raw) {
  const s = String(raw || '').trim();
  if (!s || s === 'default') return 'Not reported';
  if (s === 'auto') return 'Auto';
  const x = s.toLowerCase().replace(/-\d{8}$/, '').replace(/-latest$/, '');
  const m = /(?:claude[-_ ])?(?:(\d)(?:[-_.](\d))?[-_ ])?(opus|sonnet|haiku)(?:[-_ ](\d)(?:[-_.](\d))?)?/.exec(x);
  if (m) { const v = m[1] ? [m[1], m[2]] : [m[4], m[5]]; return m[3][0].toUpperCase() + m[3].slice(1) + (v[0] ? ' ' + v.filter(Boolean).join('.') : ''); }
  if (/^gpt-/.test(x)) return 'GPT-' + s.slice(4);
  return s;
}
const modelFamily = (raw) => { const m = /(opus|sonnet|haiku)/i.exec(String(raw || '')); return m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : ''; };
function tile(label, value, sub = '') { return `<div class="stile"><div class="stile-l">${esc(label)}</div><div class="stile-v">${value}</div>${sub ? `<div class="stile-s">${sub}</div>` : ''}</div>`; }

// stacked bars, one per day (one per week for a year), coloured by site
function dayChart(q) {
  const weekly = q.range > 90;
  const groups = [];
  if (!weekly) for (const d of q.days) groups.push({ label: shortDay(d.date), total: d.total, by: d.by });
  else for (let i = 0; i < q.days.length; i += 7) {
    const part = q.days.slice(i, i + 7), by = {};
    for (const d of part) for (const p of Object.keys(d.by)) by[p] = (by[p] || 0) + d.by[p];
    groups.push({ label: 'Week of ' + shortDay(part[0].date), total: part.reduce((a, d) => a + d.total, 0), by });
  }
  const max = Math.max(1, ...groups.map((g) => g.total));
  const top = [4, 10, 20, 40, 50, 100, 200, 400, 500, 1000, 2000, 5000, 10000].find((n) => n >= max) || Math.ceil(max / 1000) * 1000; // a round top for the axis
  const W = 720, H = 230, L = 38, R = 6, T = 10, B = 26, pw = W - L - R, ph = H - T - B;
  const slot = pw / groups.length, bw = Math.max(1, slot * (groups.length > 60 ? .82 : .7));
  const y = (v) => T + ph - (v / top) * ph;
  const ticks = [0, top / 2, top].map((v) => Math.round(v));
  const order = q.byProvider.map((x) => x.p);
  let s = `<div class="chart-wrap" tabindex="0" role="region" aria-label="Messages chart, scrolls sideways on a narrow window"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc('Messages per ' + (weekly ? 'week' : 'day') + ', ' + plural(q.total, 'message') + ' in the last ' + q.range + ' days')}" preserveAspectRatio="xMidYMid meet">`;
  for (const t of ticks) s += `<line x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}" class="gridline"/><text x="${L - 6}" y="${y(t) + 4}" text-anchor="end" class="axis">${t}</text>`;
  groups.forEach((g, i) => {
    const x = L + i * slot + (slot - bw) / 2;
    let yy = T + ph; const tip = g.label + ': ' + plural(g.total, 'message') + (g.total ? ' (' + order.filter((p) => g.by[p]).map((p) => provName(p) + ' ' + g.by[p]).join(', ') + ')' : '');
    s += `<g><title>${esc(tip)}</title>`;
    if (!g.total) s += `<rect x="${x}" y="${T + ph - 1}" width="${bw}" height="1" class="zero"/>`;
    for (const p of order) { const n = g.by[p] || 0; if (!n) continue; const h = (n / top) * ph; yy -= h; s += `<rect x="${x}" y="${yy}" width="${bw}" height="${Math.max(.5, h)}" rx="${bw > 6 ? 1.5 : 0}" fill="${provColour(p)}"/>`; }
    s += '</g>';
  });
  const lab = [0, Math.floor((groups.length - 1) / 2), groups.length - 1].filter((v, i, a) => a.indexOf(v) === i);
  for (const i of lab) s += `<text x="${L + i * slot + slot / 2}" y="${H - 6}" text-anchor="${i === 0 ? 'start' : i === groups.length - 1 ? 'end' : 'middle'}" class="axis">${esc(groups[i].label.replace('Week of ', ''))}</text>`;
  s += '</svg></div>';
  const legend = `<ul class="legend">${order.map((p) => `<li><i style="background:${provColour(p)}"></i>${esc(provName(p))}</li>`).join('')}</ul>`;
  const rows = groups.filter((g) => g.total).map((g) => `<tr><th scope="row">${esc(g.label)}</th>${order.map((p) => `<td>${g.by[p] || 0}</td>`).join('')}<td>${g.total}</td></tr>`).join('');
  const table = `<details class="as-table"><summary>Show as a table</summary><div class="tbl-wrap" tabindex="0" role="region" aria-label="Table"><table><thead><tr><th scope="col">${weekly ? 'Week' : 'Day'}</th>${order.map((p) => `<th scope="col">${esc(provName(p))}</th>`).join('')}<th scope="col">Total</th></tr></thead><tbody>${rows}</tbody></table></div></details>`;
  return sb(s + legend + table);
}

// weekday x hour of day: when you actually use AI
function heatmap(q) {
  statsHeat = q.heat;
  const max = Math.max(1, ...q.heat.flat());
  let cells = '';
  for (let d = 0; d < 7; d++) {
    cells += `<div class="hm-r" aria-hidden="true"><span class="hm-l">${WD[d]}</span>`;
    for (let h = 0; h < 24; h++) {
      const v = q.heat[d][h], a = v ? Math.round(14 + (v / max) * 86) : 0;
      cells += `<span class="hm-c${v ? '' : ' z'}" style="${v ? 'background:color-mix(in srgb, var(--accent) ' + a + '%, transparent)' : ''}" title="${esc(WD[d] + ' ' + hr12(h) + ': ' + plural(v, 'message'))}"></span>`;
    }
    cells += '</div>';
  }
  const hours = '<div class="hm-r hm-h" aria-hidden="true"><span class="hm-l"></span>' + Array.from({ length: 24 }, (_, h) => `<span class="hm-t">${h % 6 === 0 ? hr12(h).replace(' ', '') : ''}</span>`).join('') + '</div>';
  const best = q.peakHour >= 0 ? 'Busiest hour ' + hr12(q.peakHour) + ', busiest day ' + ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][q.peakWeekday] + '.' : 'No messages in this period.';
  return sb(`<div class="heat" tabindex="0" role="img" aria-label="${esc('Heatmap of messages by weekday and hour. ' + best)}">${hours}${cells}</div><p class="muted">${esc(best)} Darker means more messages.</p>${q.heat.flat().some((v) => v > 0) ? `<div class="snake-bar"><button type="button" class="btn sm" id="snake-btn" data-act="snakePlay">Play snake</button><span id="snake-score" class="muted"></span><span id="snake-best" class="muted"></span><span id="snake-fx" class="snake-fx"></span><span id="snake-live" class="sr-only" role="status" aria-live="polite"></span></div>` : ''}`);
}

function bars(items, total, colourOf, label) {
  return (`<ul class="rank">${items.map((it) => `<li><span class="rk-n">${esc(label(it))}</span><span class="rk-b"><i style="width:${Math.max(2, it.n / Math.max(1, items[0].n) * 100)}%;background:${colourOf(it)}"></i></span><span class="rk-v">${it.n.toLocaleString()} <em>${total ? Math.round(it.n / total * 100) : 0}%</em></span></li>`).join('')}</ul>`);
}

function claudeImportCard(q) {
  if (q.imp && q.imp.claude) return '';
  return card('Add your Claude history', sb(`<p class="muted">Headroom only started counting when this feature arrived, and Claude keeps no counter of its own, so Claude starts empty. This fills in the past: once, through an open claude.ai tab, it reads <b>when</b> you sent messages in your 100 most recent chats, and which model. Only the time and the model are kept, never any text. It takes about a minute.</p><div class="row"><button type="button" class="btn" data-act="claudeImport">Import Claude history</button></div><p id="cimp" class="muted" role="status" aria-live="polite"></p>`), { icon: 'nerd', sub: 'One time, from claude.ai.', cls: 'span-all' });
}
async function claudeImport() {
  const say = (t) => { const m = $('#cimp'); if (m) m.textContent = t; };
  const btn = $('[data-act="claudeImport"]'); if (btn) btn.disabled = true;
  const done = () => { if (btn) btn.disabled = false; };
  try {
    const tabs = await chrome.tabs.query({ url: ['https://claude.ai/*'] });
    if (!tabs.length) { done(); return say('Open claude.ai in another tab (signed in), then press this again.'); }
    tabs.sort((a, b) => (b.active ? 1 : 0) - (a.active ? 1 : 0) || (b.lastAccessed || 0) - (a.lastAccessed || 0));
    say('Reading your recent chats…');
    let r = null;
    for (const t of tabs) { try { r = await chrome.tabs.sendMessage(t.id, { type: 'headroom:claudeHistory', max: 100 }); } catch { r = null; } if (r && r.ok) break; }
    chrome.storage.local.remove('claude.import');
    if (!r || !r.ok) { done(); return say(r && r.error && r.error !== 'not-claude' ? 'Claude did not answer (' + r.error + '). Try again in a minute.' : 'No open claude.ai tab answered. Reload the claude.ai tab (F5), wait for it to load, then try again.'); }
    const n = await AM.stats.importHistory('claude', r.events || []);
    status('Added ' + n + ' Claude messages.');
    return render();
  } catch (e) { done(); say('Could not import (' + String((e && e.message) || e).slice(0, 80) + ').'); }
}
function snakeToggle() {
  if (snakeGame && snakeGame.active()) return snakeGame.stop();
  const heat = $('.heat'); if (!heat || !statsHeat || !AM.Snake) return;
  snakeGame = AM.Snake.mount(heat, statsHeat, { score: $('#snake-score'), best: $('#snake-best'), live: $('#snake-live'), fx: $('#snake-fx') }, () => { snakeGame = null; render(); });
  if (!snakeGame) return;
  const b = $('#snake-btn'); if (b) b.textContent = 'Stop snake';
  heat.focus({ preventScroll: true }); // so Space pauses the game instead of pressing the button
}

async function statsPage() {
  let raw = await AM.stats.read();
  if (!raw.seeded) { await AM.stats.ensureSeeded(); raw = await AM.stats.read(); }
  const q = AM.stats.query(raw, statsRange);
  const range = `<div class="seg" role="group" aria-label="Period">${[[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, 'Year']].map(([n, l]) => `<button type="button" class="segb" data-act="statsRange" data-v="${n}" aria-pressed="${statsRange === n}">${l}</button>`).join('')}</div>`;
  const since = q.since ? 'Counting since ' + new Date(q.since).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }) + '. ' : '';
  const note = `<p class="muted stats-note">${since}Only messages sent from this browser are counted (not your phone or desktop apps), and only the number, the time and the model, never any text. Nothing leaves your computer.</p>`;
  if (!q.hasAny) {
    return `${head(PAGES.find((p) => p.id === 'stats'))}${grid(claudeImportCard(q), card('Nothing counted yet', sb(`<div class="empty-stats"><p>Use any of your AI sites and the numbers appear here: messages per day, which site and model, and when you are busiest.</p>${note}</div>`), { icon: 'nerd' }))}`;
  }
  const delta = q.prev ? (q.total >= q.prev ? '\u25B2 ' : '\u25BC ') + Math.abs(Math.round((q.total - q.prev) / q.prev * 100)) + '% vs the period before' : q.total ? 'Nothing in the period before' : '';
  const topSite = q.byProvider[0];
  const tiles = [
    tile('Messages', q.total.toLocaleString(), esc(delta)),
    tile('Active days', q.activeDays + ' <span class="stile-u">of ' + q.range + '</span>', q.activeDays ? esc('About ' + (Math.round(q.avgPerActiveDay * 10) / 10) + ' messages a day, busiest ' + shortDay(q.busiest.date)) : ''),
    tile('Busiest hour', q.peakHour >= 0 ? hr12(q.peakHour) : '-', q.peakWeekday >= 0 ? esc('Most on ' + ['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'][q.peakWeekday]) : ''),
    tile('Streak', plural(q.streak, 'day'), esc('Longest in this period: ' + q.longestStreak)),
    tile('Most used', topSite ? esc(provName(topSite.p)) : '-', topSite ? esc(Math.round(topSite.n / Math.max(1, q.total) * 100) + '% of your messages') : ''),
  ].join('');
  const perSite = card('Which AI', sb(bars(q.byProvider, q.total, (x) => provColour(x.p), (x) => provName(x.p))), { icon: 'globe', sub: 'Share of your messages by site.' });
  // models: the top 5 for each of the 4 busiest sites
  const modelGroups = q.byProvider.slice(0, 4).map((pv) => {
    // the same model under different dated names is one model; Claude also gets a Sonnet / Opus / Haiku summary
    const merged = new Map();
    for (const m of q.models.filter((x) => x.p === pv.p)) { const k = modelLabel(m.m); merged.set(k, (merged.get(k) || 0) + m.n); }
    const list = [...merged.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([m, n]) => ({ m, n }));
    let fam = '';
    if (pv.p === 'claude') {
      const f = {}; for (const m of q.models.filter((x) => x.p === 'claude')) { const k = modelFamily(m.m) || 'Other'; f[k] = (f[k] || 0) + m.n; }
      const rows = Object.entries(f).sort((a, b) => b[1] - a[1]);
      if (rows.some(([k]) => k !== 'Other')) fam = '<p class="fam">' + rows.map(([k, n]) => '<b>' + esc(k) + '</b> ' + Math.round(n / Math.max(1, pv.n) * 100) + '%').join(' · ') + '</p>';
    }
    return `<div class="mg"><h3 class="mg-t"><i style="background:${provColour(pv.p)}"></i>${esc(provName(pv.p))}</h3>${fam}${bars(list, pv.n, () => provColour(pv.p), (x) => x.m)}</div>`;
  }).join('');
  const perModel = card('Which model', sb(modelGroups || '<p class="muted">No model names were seen.</p>'), { icon: 'sliders', sub: 'Where a site tells Headroom which model you used.' });
  // limit pressure
  const levels = [...new Set(q.hits.length ? Object.values(q.pressure).flatMap((r) => Object.keys(r).map(Number)) : [])].sort((a, b) => a - b);
  const pressure = levels.length
    ? `<div class="tbl-wrap" tabindex="0" role="region" aria-label="Table"><table class="pressure"><thead><tr><th scope="col">Site</th>${levels.map((v) => `<th scope="col">Reached ${v}%</th>`).join('')}</tr></thead><tbody>${Object.keys(q.pressure).map((p) => `<tr><th scope="row"><i style="background:${provColour(p)}"></i>${esc(provName(p))}</th>${levels.map((v) => `<td>${q.pressure[p][v] || 0}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
       <ul class="recent">${q.hits.slice(0, 6).map((x) => `<li><span>${esc(new Date(x.t).toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + new Date(x.t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }))}</span> ${esc(provName(x.p))}${x.l ? ' \u00B7 ' + esc(x.l) : ''} <b>${x.v}%</b></li>`).join('')}</ul>`
    : '<p class="muted">No limit has crossed an alert in this period. (This is recorded while desktop notifications are on, each time a limit crosses one of your thresholds.)</p>';
  const limitCard = card('Limit pressure', sb(pressure), { icon: 'bell', sub: 'How often a limit got as far as one of your notification levels.' });
  const tools = card('Your data', sb(`<div class="row"><button class="btn" type="button" data-act="statsExport">Export as CSV</button><button class="btn" type="button" data-act="statsClear">Clear usage stats</button></div>${note}`), { icon: 'box' });
  return `${head(PAGES.find((p) => p.id === 'stats'))}
    <div class="stats-bar">${range}</div>
    <div class="stiles">${tiles}</div>
    ${grid(claudeImportCard(q), card('Messages over time', dayChart(q), { icon: 'chart', sub: q.range > 90 ? 'One bar per week.' : 'One bar per day, coloured by site.', cls: 'span-all' }),
      card('When you use AI', heatmap(q), { icon: 'sun', sub: 'Weekday against hour of day, in your own time.', cls: 'span-all' }),
      perSite, perModel, limitCard, tools)}`;
}

// ---------- what's new ----------
const verLabel = (v) => v.split('.').slice(0, 3).join('.');
async function newPage() {
  const groups = [];
  for (const it of AM.WHATS_NEW) { let g = groups.find((x) => x.v === it.since); if (!g) groups.push((g = { v: it.since, items: [] })); g.items.push(it); }
  const body = groups.map((g) => card('Headroom ' + esc(verLabel(g.v)), g.items.map((it) => {
    const go = it.page === 'new' ? '' : `<button type="button" class="btn sm" data-act="newGo" data-id="${esc(it.id)}">Open</button>`;
    return `<div class="set-row new-item"><div class="set-l"><div class="set-t">${esc(it.title)}${newTag(it.id)}</div><div class="set-d">${esc(it.text)}</div></div><div class="set-c">${go}</div></div>`;
  }).join(''), { icon: 'spark', sub: g.items.some((x) => pending(x.id)) ? 'New since your last version.' : '' })).join('');
  const bar = WN.pending.length
    ? `<div class="new-bar" role="status"><span>${WN.pending.length} new ${WN.pending.length === 1 ? 'feature' : 'features'} since your last version.</span><button type="button" class="btn sm" data-act="newAllSeen">Mark all as seen</button></div>`
    : `<div class="new-bar" role="status"><span>You have seen everything. New features will show up here.</span></div>`;
  return `${head(PAGES.find((p) => p.id === 'new'))}${bar}${grid(body)}`;
}

// ---------- bar effects ----------
{ const st = document.createElement('style'); st.textContent = AM.BAR_FX_CSS || ''; document.head.append(st); } // the same animations as the bar on the page
const FX_LIST = [['none', 'Off', 'A plain bar'], ['rainbow', 'Rainbow', 'A smooth RGB colour cycle'], ['nuclear', 'Nuclear', 'Glowing neon that flickers'], ['pulse', 'Pulse', 'Breathes in brightness'],
  ['scanner', 'Scanner', 'A light sweeps along the bar'], ['heartbeat', 'Heartbeat', 'A double beat'], ['sparkle', 'Sparkle', 'Glints run along the bar']];
const fxName = (id) => (FX_LIST.find((x) => x[0] === id) || FX_LIST[0])[1];
function fxCard() {
  const cur = AM.cleanBarColours(S.barColours);
  const vars = AM.BAR_LEVELS.map((k) => '--hr-' + k + ':' + (cur[k] || COLOUR_DEFAULTS[k]) + ';--hr-bf-' + k + ':' + AM.beatFilter(cur[k] || COLOUR_DEFAULTS[k])).join(';');
  const tiles = FX_LIST.map(([id, label, desc]) => `<label class="fx-tile"><input type="radio" name="barEffect" data-k="barEffect" value="${id}" ${S.barEffect === id ? 'checked' : ''}><span class="fx-in"><span class="fxdemo" ${id === 'none' ? '' : `data-fx="${id}"`} style="${vars}" aria-hidden="true"><i class="fill f-ok"></i></span><b>${esc(label)}</b><em>${esc(desc)}</em></span></label>`).join('');
  return card('Bar effect' + newTag('bar-effects'), `<div class="sbody"><div class="fx-grid" role="radiogroup" aria-label="Bar effect">${tiles}</div>
    <p class="muted fx-note">Rainbow and Nuclear paint the bar in their own colours; the others use your colours above. Every effect gets faster as you get closer to a limit, and stays still if your system asks for reduced motion. The shapes (dot, half dot, triangle, square) still show the level.</p></div>`, { icon: 'gauge', sub: 'An animation for the filled part of the bar, on every site.' });
}

// ---------- bar colours ----------
const COLOUR_DEFAULTS = { ok: '#16794a', close: '#a85a00', crit: '#c42b2b', empty: '#7d1d3f' }; // the light-page defaults of the widget
// (the ranges are worked out from the notification thresholds, see colourLevels())
const colourLevels = () => { const b = AM.levelBounds(S.thresholds); return [['ok', 'Plenty left', 'under ' + b.close + '%'], ['close', 'Getting close', b.close + '% to ' + (b.crit - 1) + '%'], ['crit', 'Nearly out', b.crit + '% to 99%'], ['empty', 'Limit reached', '100%']]; };
// every colour range label on the page follows S.thresholds as it changes
function syncLevelLabels() {
  for (const [k, , when] of colourLevels()) document.querySelectorAll('[data-range="' + k + '"]').forEach((n) => { n.textContent = when; });
}
const BAR_PRESETS = [
  ['default', 'Default', {}],
  ['pink', 'Pink', { ok: '#ff4fa3', close: '#ffb020', crit: '#ff3b5c', empty: '#b0003a' }],
  ['neon', 'Neon green', { ok: '#39ff14', close: '#e6f000', crit: '#ff7a00', empty: '#ff0055' }],
  ['ocean', 'Ocean', { ok: '#2fb6ff', close: '#7a8cff', crit: '#c04bff', empty: '#ff3d81' }],
  ['sunset', 'Sunset', { ok: '#ffb347', close: '#ff7e5f', crit: '#e83e8c', empty: '#8e2de2' }],
  ['mono', 'Mono', { ok: '#d9dce3', close: '#a9adb8', crit: '#7c8190', empty: '#555a69' }],
];
const sameColours = (a, b) => AM.BAR_LEVELS.every((k) => (a[k] || '') === (b[k] || ''));
function colourCard() {
  const cur = AM.cleanBarColours(S.barColours);
  const presets = BAR_PRESETS.map(([id, label, c]) => {
    const dots = AM.BAR_LEVELS.map((k) => `<i style="background:${c[k] || COLOUR_DEFAULTS[k]}"></i>`).join('');
    return `<button type="button" class="preset" data-act="colourPreset" data-preset="${id}" aria-pressed="${sameColours(cur, c)}"><span class="preset-dots" aria-hidden="true">${dots}</span><span>${esc(label)}</span></button>`;
  }).join('');
  const rows = colourLevels().map(([k, label, when]) => `<div class="colour-row"><label for="col-${k}"><b>${label}</b> <span class="muted" data-range="${k}">${when}</span></label><span class="colour-in"><input type="color" id="col-${k}" data-colour="${k}" value="${cur[k] || COLOUR_DEFAULTS[k]}"><code id="colv-${k}">${cur[k] || 'default'}</code></span></div>`).join('');
  return card('Bar colours' + newTag('bar-colours'), `
    ${row('Presets', 'One click, then fine-tune below. The levels also differ by shape (dot, half dot, triangle, square), so colour is never the only signal.', `<div class="presets" role="group" aria-label="Colour presets">${presets}</div>`, 'stack')}
    ${row('Your own colours', 'Pick any colour for each level of the bar and the details panel. The ranges follow your notification thresholds (Settings > Notifications).', `<div class="colours">${rows}</div><div class="row"><button class="btn sm" type="button" data-act="colourReset">Back to the default colours</button></div>`, 'stack')}`, { icon: 'gauge', sub: 'The usage bar and its panel, on every site.' });
}

function meterPage() {
  // [redesign] a small window that shows the bar on the chosen edge (pure CSS: it follows the radio buttons through :has)
  const demo = '<div class="edge-demo" aria-hidden="true"><div class="ed-win"><s></s><s class="r"></s><s></s><b class="ed-bar"><i></i></b></div></div>';
  return `${head(PAGES[1])}
  ${grid(
    card('The bar', `${demo}
      ${row('Show the meter', 'Point at the bar for the percentage and when it resets, click it for the details.', sw('widget', 'On', S.widget))}
      ${row('Position', 'Which edge of the page the bar sits on. You can also drag the bar to another edge.', seg('meterStyle', [['bar-top', 'Top'], ['bar-bottom', 'Bottom'], ['bar-left', 'Left'], ['bar-right', 'Right']], S.meterStyle, 'Bar position'))}`, { icon: 'gauge', cls: 'meter-card' }),
    colourCard(),
    fxCard(),
    card('Details panel', `
      ${row('Close the panel by itself', 'Closes the details panel after 10 seconds without any use of it (moving the pointer over it, clicking, typing or scrolling all count as use). Turn it off to keep the panel open until you close it.', sw('panelAutoClose', 'On', S.panelAutoClose))}
      ${row('Reset time shows', 'How the bar, the panel and the alerts say when a limit frees up: the time it happens (resets at 5:23 PM) or how long is left (resets in 3h 20m).', seg('resetFormat', [['clock', 'Clock time'], ['left', 'Time left']], S.resetFormat, 'Reset time format'))}
      ${row('Chat details', 'Show the length of the open chat, the cache timer and the cost of your next message in the details panel (Claude, ChatGPT, Gemini).', sw('chatStats', 'On', S.chatStats))}`, { icon: 'info', sub: 'Opens when you click the bar.' }),
  )}`;
}
function alertsPage() {
  // [redesign] a sample notice beside the settings (decoration only)
  const sample = '<div class="notif-demo" aria-hidden="true"><div class="nd"><img src="../../icons/icon48.png" alt="" width="28" height="28"><div><b>Headroom</b><span>Messages at 90%. Resets at 5:23 PM.</span></div></div></div>';
  return `${head(PAGES[3])}
  ${grid(
    card('Alerts', `
      ${row('Desktop notifications', 'A notice when a limit crosses a threshold, and when it resets. They contain only the service, the meter and the percentage.', sw('notify', 'On', S.notify))}
      ${row('<i class="lvl-dot lvl-close" aria-hidden="true"></i> Getting close', 'Alert, and the bar turns to its "getting close" colour, at this percent used.', `<span class="pct-in"><input class="num" type="number" inputmode="numeric" min="1" max="98" step="1" id="thr-close" data-thr="close" value="${AM.levelBounds(S.thresholds).close}" aria-label="Getting close, percent used"><span>%</span></span>`)}
      ${row('<i class="lvl-dot lvl-crit" aria-hidden="true"></i> Nearly out', 'Alert, and the bar turns to its "nearly out" colour, at this percent used.', `<span class="pct-in"><input class="num" type="number" inputmode="numeric" min="2" max="99" step="1" id="thr-crit" data-thr="crit" value="${AM.levelBounds(S.thresholds).crit}" aria-label="Nearly out, percent used"><span>%</span></span>`)}
      ${row('<i class="lvl-dot lvl-empty" aria-hidden="true"></i> Limit reached', 'Always at 100%. It cannot be changed.', '<span class="pct-in fixed">100 %</span>')}`, { icon: 'bell' }),
    card('What a notice looks like', sample, { icon: 'info', sub: 'Only the service, the meter and the percentage.' }),
  )}`;
}

// ---------- limits ----------
const editable = () => [
  ...AM.PROVIDERS.filter((p) => p.id !== 'claude').map((p) => ({ id: p.id, name: `${p.name}: ${p.source}` })),
  ...S.customSites.map((s) => ({ id: 'site:' + s.host, name: `${s.host}: estimate` })),
];
function limitsPage() {
  // [redesign] each service is its own card (.prov), and #quotas is the grid that holds them
  const blocks = editable().map(({ id, name }) => {
    const rules = S.quotas[id] || AM.defaultQuotasFor(id, S);
    return `<section class="card prov" data-provider="${esc(id)}"><header class="card-h"><div><h2 class="card-t">${esc(name)}</h2></div></header><div class="tbl-wrap" tabindex="0" role="region" aria-label="Table"><table class="tbl" aria-label="${esc(name)} estimate rules">
      <thead><tr><th>Label</th><th>Model pattern (regex)</th><th>Limit</th><th>Window (h)</th><th><span class="sr-only">Remove</span></th></tr></thead><tbody>
      ${rules.map((r) => ruleRow(r)).join('')}
      </tbody></table></div><div class="prov-foot"><button class="btn sm" type="button" data-add-rule="${esc(id)}">+ Add rule</button></div></section>`;
  }).join('');
  return `${head(PAGES[2], ' These are published figures that change often: set them to match your plan.')}<div class="grid limits" id="quotas">${blocks}</div>`;
}
function ruleRow(r) {
  return `<tr data-id="${esc(r.id)}"><td><input type="text" data-f="label" value="${esc(r.label)}" aria-label="${esc(r.label)} label"></td><td><input type="text" data-f="pattern" value="${esc(r.pattern)}" aria-label="${esc(r.label)} model pattern"></td><td class="num"><input type="number" min="0" data-f="limit" value="${esc(r.limit)}" aria-label="${esc(r.label)} limit"></td><td class="num"><input type="number" min="0.1" step="0.5" data-f="windowHours" value="${esc(r.windowHours)}" aria-label="${esc(r.label)} window in hours"></td><td><button class="x" type="button" data-del-rule title="Remove rule" aria-label="Remove ${esc(r.label)}">×</button></td></tr>`;
}
function readQuotas() {
  const quotas = {};
  for (const box of document.querySelectorAll('#quotas .prov')) {
    const rules = [];
    for (const tr of box.querySelectorAll('tr[data-id]')) {
      const get = (f) => tr.querySelector(`[data-f="${f}"]`).value;
      const pattern = get('pattern') || '.*';
      try { new RegExp(pattern); } catch { throw new Error(`"${pattern}" is not a valid pattern`); }
      rules.push({ id: tr.dataset.id, label: get('label') || 'Rule', pattern, limit: Math.max(0, Number(get('limit')) || 0), windowHours: Math.max(0.1, Number(get('windowHours')) || 24) });
    }
    quotas[box.dataset.provider] = rules;
  }
  return quotas;
}

// ---------- other sites ----------
const scriptIds = (host) => ['headroom-main-' + host, 'headroom-iso-' + host];
function sitesPage() {
  const list = S.customSites.length
    ? `<ul class="sites">${S.customSites.map((s) => `<li><b>${esc(s.host)}</b><span class="muted">${s.limit ? `${esc(s.limit)} per ${esc(s.windowHours)}h` : `counting, ${esc(s.windowHours)}h window`}</span><button class="x" type="button" data-rm-site="${esc(s.host)}" title="Remove site" aria-label="Remove ${esc(s.host)}">×</button></li>`).join('')}</ul>`
    : '<div class="muted">No extra sites yet.</div>';
  return `${head(PAGES[4], ' Chrome asks for access to <b>that one site only</b>.')}
  ${grid(
    card('Add a site', `
      ${row('Site address', 'Headroom counts your sends there and watches for the site\'s own limit notices.', `
        <input class="wide" id="siteHost" type="text" placeholder="chat.example.com" aria-label="Site address">
        <div class="row"><input class="num" id="siteLimit" type="number" min="0" placeholder="Limit" aria-label="Limit"><input class="num" id="siteWindow" type="number" min="0.1" step="0.5" placeholder="Hours" aria-label="Window in hours"><button class="btn primary" type="button" data-act="addSite">Add site</button></div>
        <div class="muted" id="smsg" role="status"></div>`, 'stack')}`, { icon: 'globe' }),
    card('Your sites', `${row('', '', list, 'stack')}`, { icon: 'box' }),
  )}`;
}
async function addSite() {
  const host = $('#siteHost').value.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/?#].*$/, '');
  const msg = (t) => { $('#smsg').textContent = t; };
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return msg('Enter a hostname like chat.example.com');
  if (AM.providerForHost(host, S)) return msg(`${host} is already tracked.`);
  const granted = await chrome.permissions.request({ origins: [`https://${host}/*`] }); // first await: still a user gesture
  if (!granted) return msg('Chrome access to that site was not granted.');
  try {
    await chrome.scripting.unregisterContentScripts({ ids: scriptIds(host) }).catch(() => {});
    await chrome.scripting.registerContentScripts(AM.siteScripts(host));
  } catch (e) { return msg('Could not register: ' + e.message); }
  S.customSites = [...S.customSites, { host, limit: Math.max(0, Number($('#siteLimit').value) || 0), windowHours: Math.max(0.1, Number($('#siteWindow').value) || 24) }];
  await saveNow();
  status(`Added ${host}. Reload its tab to start tracking.`, 6000);
  render();
}
async function removeSite(host) {
  await chrome.scripting.unregisterContentScripts({ ids: scriptIds(host) }).catch(() => {});
  await chrome.permissions.remove({ origins: [`https://${host}/*`] }).catch(() => {});
  const quotas = { ...S.quotas };
  delete quotas['site:' + host];
  S.quotas = quotas;
  S.customSites = S.customSites.filter((s) => s.host !== host);
  await saveNow();
  await chrome.storage.local.remove(['usage.site:' + host, 'events.site:' + host]);
  status(`Removed ${host}.`);
  render();
}

// ---------- backup and data ----------
function dataPage() {
  return `${head(PAGES[5])}
  ${grid(
    card('Backup', `
      ${row('Back up your settings', 'A file with your limits, thresholds and meter and weather options. Never usage data, the debug log, or your weather place.', `<div class="row"><button class="btn" type="button" data-act="export">Export settings</button><button class="btn" type="button" data-act="import">Import settings</button></div>`)}`, { icon: 'box' }),
    card('Start fresh', `
      ${row('Restore defaults', 'Puts every setting back as it was on install. Your added sites stay.', `<div><button class="btn" type="button" data-act="defaults">Restore defaults</button></div>`)}
      ${row('Clear usage data', 'Forgets the usage numbers, message counts and alert history. Settings stay.', `<div><button class="btn danger" type="button" data-act="clearData">Clear usage data</button></div>`)}`, { icon: 'sliders' }),
  )}`;
}
async function doImport(file) {
  const parsed = AM.parseImport(await file.text());
  if (!parsed.ok) return status(parsed.error, 8000);
  if (!confirm('Replace your current settings with the ones in this file? Your usage numbers are not touched.')) return;
  const have = new Set(S.customSites.map((x) => x.host));
  const skipped = [];
  const sites = [...S.customSites];
  for (const site of parsed.sites) {
    if (have.has(site.host)) continue;
    if (await chrome.permissions.contains({ origins: ['https://' + site.host + '/*'] })) sites.push(site); else skipped.push(site.host);
  }
  S = AM.mergeSettings({ ...S, ...parsed.settings, quotas: { ...S.quotas, ...(parsed.settings.quotas || {}) }, customSites: sites, weatherPlace: S.weatherPlace });
  await saveNow();
  status(skipped.length ? 'Imported. Add these sites again to track them: ' + skipped.join(', ') : 'Settings imported.', skipped.length ? 12000 : 4000);
  render();
}

// ---------- help ----------
async function helpPage() {
  const { 'debug.log': log = [] } = await chrome.storage.local.get('debug.log');
  const text = log.length ? log.map((e) => `${new Date(e.t).toLocaleTimeString()}  ${e.provider}  ${e.kind}  ${e.method || ''} ${e.status || ''}  ${e.url}${e.body ? '\n    ' + e.body : ''}`).join('\n') : 'Nothing logged yet.';
  return `${head(PAGES[6])}
  ${grid(
    card('About', `
      ${row('Version', '', `<div>Headroom ${esc(chrome.runtime.getManifest().version)}</div>`)}
      ${row('Privacy', 'Everything stays on your computer. No account, no server, message text is never stored.', `<div><a href="https://github.com/devshrawin/Headroom/blob/main/docs/privacy.md" target="_blank" rel="noopener noreferrer">Read the privacy policy</a></div>`)}`, { icon: 'help' }),
    card('Page report', `
      ${row('Copy page report', 'If the background looks wrong on a site (a pale strip, a stray line), keep that site open in another tab and press this. It copies only the layout around the message box (tag and class names, colours, sizes; never any text) and sends nothing anywhere. Then paste it where you were asked for it. The background must be on.', `<div class="row"><button class="btn" type="button" data-act="pageReport">Copy page report</button></div><div id="rmsg" class="muted" role="status"></div>`, 'stack')}`, { icon: 'info', sub: 'For tracing a display problem.' }),
    card('Debug log', `
      ${row('Recording', 'Records the shape of the usage requests (never message text) so a wrong number can be traced. Off by default.', sw('debug', 'Record the debug log', S.debug))}
      <div class="set-row stack"><div class="set-c"><pre class="log" id="log" tabindex="0" aria-label="Debug log">${esc(text)}</pre><div class="row"><button class="btn sm" type="button" data-act="copyLog">Copy</button><button class="btn sm" type="button" data-act="clearLog">Clear</button></div></div></div>`, { icon: 'sliders', cls: 'grow' }),
  )}
  <div class="fine-w"><p class="muted fine">Headroom is an independent project. It is not affiliated with, endorsed by or sponsored by Anthropic, OpenAI, Google, xAI, Perplexity, Moonshot AI, DeepSeek, Alibaba, Mistral AI, Microsoft, Meta or Quora. Names are trademarks of their owners.</p></div>`;
}

// ---------- shell ----------
// [redesign] The sidebar: sections in three groups, each with a one-line summary of its current state, and a privacy note.
const GROUPS = [['Look', ['weather', 'meter']], ['Usage', ['stats', 'limits', 'alerts', 'sites']], ['Manage', ['data', 'help']]];
const EDGE = { 'bar-top': 'Top edge', 'bar-bottom': 'Bottom edge', 'bar-left': 'Left edge', 'bar-right': 'Right edge' };
function navStatus(id) {
  if (!S) return '';
  try {
    switch (id) {
      case 'weather': return !S.weather ? 'Off' : bgOf() !== 'sky' ? bgName(bgOf()) : S.weatherPlace ? 'Weather sky · ' + String(S.weatherPlace.name || 'your place').split(',')[0] : 'Weather sky · no place yet';
      case 'meter': return S.widget ? (EDGE[S.meterStyle] || 'Top edge') + (S.barEffect && S.barEffect !== 'none' ? ' \u00B7 ' + fxName(S.barEffect) : '') : 'Off';
      case 'stats': return 'Sites, hours, models';
      case 'new': return WN.pending.length ? WN.pending.length + ' new' : 'Everything seen';
      case 'limits': { const n = editable().reduce((a, { id: q }) => a + (S.quotas[q] || AM.defaultQuotasFor(q, S)).length, 0); return n + ' rule' + (n === 1 ? '' : 's'); }
      case 'alerts': return S.notify ? 'At ' + S.thresholds.map((x) => x + '%').join(', ') : 'Off';
      case 'sites': return S.customSites.length ? S.customSites.length + ' added' : 'None added';
      case 'data': return 'Export, import, reset';
      case 'help': return S.debug ? 'Debug log on' : 'Version ' + chrome.runtime.getManifest().version;
    }
  } catch { /* a summary is a nicety: never let it break the page */ }
  return '';
}
function navListHtml() {
  const q = query.trim().toLowerCase();
  const groups = WN.pending.length ? [['New', ['new']], ...GROUPS] : GROUPS.map(([g, ids]) => (g === 'Manage' ? [g, [...ids, 'new']] : [g, ids]));
  return groups.map(([g, ids]) => `<div class="nav-g"><div class="nav-gh" aria-hidden="true">${g}</div>${ids.map((id) => {
    const p = PAGES.find((x) => x.id === id);
    const st = navStatus(id);
    return `<a href="#${p.id}" ${page === p.id && !q ? 'aria-current="page"' : ''}>${ic(p.icon)}<span class="nav-tx"><span class="nav-l">${esc(p.label)}${pagePill(p.id)}</span>${st ? `<span class="nav-s">${esc(st)}</span>` : ''}</span></a>`;
  }).join('')}</div>`).join('');
}
function navHtml() {
  return `<div class="search">${ic('search')}<input id="nav-q" type="search" placeholder="Search settings" aria-label="Search settings" value="${esc(query)}"></div>` +
    `<div class="nav-list">${navListHtml()}</div>`;
}
// [redesign] refresh just the summaries after a save (the search box keeps its focus and text)
// (a section link that has keyboard focus keeps it: the link is found again by its href)
const navFocus = () => { const a = document.activeElement; return a && a.closest && a.closest('#nav .nav-list') ? a.getAttribute('href') : null; };
const refocusNav = (href) => { const a = href && $(`#nav .nav-list a[href="${href}"]`); if (a) a.focus({ preventScroll: true }); };
function refreshNav() { const l = $('#nav .nav-list'); if (!l) return; const f = navFocus(); l.innerHTML = navListHtml(); refocusNav(f); }
// [redesign] the section list scrolls (down the sidebar on a short window, sideways under 720 px): keep the current one in view
function revealCurrent() {
  const l = $('#nav .nav-list'), a = l && l.querySelector('[aria-current]');
  if (!a) return;
  const lr = l.getBoundingClientRect(), ar = a.getBoundingClientRect();
  if (ar.top < lr.top) l.scrollTop += ar.top - lr.top - 8; else if (ar.bottom > lr.bottom) l.scrollTop += ar.bottom - lr.bottom + 8;
  if (ar.left < lr.left) l.scrollLeft += ar.left - lr.left - 8; else if (ar.right > lr.right) l.scrollLeft += ar.right - lr.right + 8;
}
function resultsHtml() {
  // [redesign] results grouped by page, in the same card grid as the pages
  const q = query.trim().toLowerCase();
  const hits = INDEX.filter(([t, id]) => (t + ' ' + id).toLowerCase().includes(q));
  const groups = PAGES.map((p) => [p, hits.filter(([, id]) => id === p.id)]).filter(([, h]) => h.length);
  const cards = groups.map(([p, h]) => card(esc(p.label), h.map(([t, id]) => `<a class="lrow" href="#${id}" data-result="${id}"><span class="lrow-t">${esc(t)}</span>${ic('chev')}</a>`).join(''), { icon: p.icon }));
  return `<header class="page-head"><h1 class="page-h">Results for “${esc(query)}”</h1><p class="page-d">${hits.length} setting${hits.length === 1 ? ' matches' : 's match'}.</p></header>` +
    (cards.length ? grid(...cards) : grid(card('', '<div class="set-row"><div class="muted">Nothing matches. Try “weather”, “limit” or “bar”.</div></div>')));
}
let renderSeq = 0;
function flash(sel) {
  const e = document.querySelector(sel);
  if (!e) return;
  e.scrollIntoView({ block: 'center' });
  e.classList.add('hl');
  setTimeout(() => e.classList.remove('hl'), 3600);
}
async function render() {
  if (snakeGame) { snakeGame.destroy(); snakeGame = null; }
  stopPreviews();
  const keepSearch = document.activeElement && document.activeElement.id === 'nav-q' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const keepNav = navFocus(); // [redesign] keep keyboard focus on the sidebar link
  $('#nav').innerHTML = navHtml();
  revealCurrent(); // [redesign]
  refocusNav(keepNav); // [redesign]
  if (keepSearch) { const n = $('#nav-q'); n.focus(); n.setSelectionRange(...keepSearch); }
  const pages = { new: newPage, weather: weatherPage, meter: meterPage, stats: statsPage, limits: limitsPage, alerts: alertsPage, sites: sitesPage, data: dataPage, help: helpPage };
  const my = ++renderSeq;
  try { WN = await AM.whatsNew.load(); } catch { /* the page still works without it */ }
  const html = query.trim() ? resultsHtml() : await pages[page]();
  if (my === renderSeq) {
    main.innerHTML = html; // a slower, older render must never overwrite a newer one
    // looking at a page is what makes its new features 'seen' (the tags stay on this view, and are gone the next time)
    const looked = query.trim() ? [] : AM.WHATS_NEW.filter((x) => x.page === page && x.page !== 'new' && pending(x.id)).map((x) => x.id);
    if (looked.length) AM.whatsNew.markSeen(looked).catch(() => {});
    if (page === 'new' && !query.trim() && pending('whats-new')) AM.whatsNew.markSeen(['whats-new']).catch(() => {});
    if (highlightNext) { const sel = highlightNext; highlightNext = null; flash(sel); }
    if (page === 'weather') mountPreviews();
  }
}
function go(id) { query = ''; page = PAGES.some((p) => p.id === id) ? id : 'weather'; history.replaceState(null, '', '#' + page); render(); scrollTo(0, 0); }

// ---------- events ----------
document.addEventListener('click', async (e) => {
  const a = e.target.closest('.nav a[href^="#"], a[data-result]');
  if (a) { e.preventDefault(); return go(a.getAttribute('href').slice(1)); }
  const pick = e.target.closest('[data-pick]');
  if (pick) { const box = $('#found'); const r = box._list[+pick.dataset.pick]; return setPlace({ name: r.name + (r.country ? ', ' + r.country : ''), lat: r.latitude, lon: r.longitude }); }
  const rm = e.target.closest('[data-rm-site]');
  if (rm) return removeSite(rm.dataset.rmSite);
  const delRule = e.target.closest('[data-del-rule]');
  if (delRule) { delRule.closest('tr').remove(); return commitQuotas(); }
  const addRule = e.target.closest('[data-add-rule]');
  if (addRule) {
    const tbody = addRule.closest('.prov').querySelector('tbody');
    tbody.insertAdjacentHTML('beforeend', ruleRow({ id: 'rule-' + Date.now(), label: 'New rule', pattern: '', limit: 0, windowHours: 24 }));
    return commitQuotas();
  }
  const act = e.target.closest('[data-act]');
  if (!act) return;
  switch (act.dataset.act) {
    case 'locate': return useLocation();
    case 'focusCity': return focusCity();
    case 'search': return searchCity();
    case 'refresh': { status('Refreshing…'); try { await chrome.runtime.sendMessage({ type: 'headroom:weatherNow' }); } catch {} return render(); }
    case 'pageReport': return pageReport();
    case 'colourPreset': { const p = BAR_PRESETS.find((x) => x[0] === act.dataset.preset); if (!p) return; S.barColours = AM.cleanBarColours(p[2]); await saveNow(); status('Bar colours: ' + p[1]); return render(); }
    case 'bgPreset': { const p = BG_PRESETS.find((x) => x[0] === act.dataset.preset); if (!p) return; S.bgColours = AM.cleanBgColours(p[2]); await saveNow(); status('Colours: ' + p[1]); return render(); }
    case 'bgImagePick': { const f = $('#bg-file'); if (f) f.click(); return; }
    case 'bgImageRemove': await chrome.storage.local.remove('bg.image'); if (bgOf() === 'image') { S[BG_KEY] = 'gradient'; await saveNow(); } status('Picture removed'); return render();
    case 'colourReset': S.barColours = {}; await saveNow(); status('Default bar colours'); return render();
    case 'claudeImport': return claudeImport();
    case 'newGo': { const it = AM.whatsNew.byId(act.dataset.id); if (!it) return; highlightNext = it.where || null; AM.whatsNew.markSeen([it.id]).catch(() => {}); return go(it.page); }
    case 'newAllSeen': await AM.whatsNew.markAllSeen(); return render();
    case 'snakePlay': return snakeToggle();
    case 'statsRange': statsRange = Number(act.dataset.v) || 30; return render();
    case 'statsExport': {
      const url = URL.createObjectURL(new Blob([AM.stats.csv(await AM.stats.read())], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url; link.download = 'headroom-stats-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return status('Stats exported.');
    }
    case 'statsClear': if (!confirm('Delete your usage history? The counts and charts start again from zero. Your settings are not touched.')) return; await AM.stats.clear(); status('Usage stats cleared.'); return render();
    case 'live': S.weatherForce = null; await saveNow(); status('Showing the live weather'); return render();
    case 'addSite': return addSite();
    case 'export': {
      const file = AM.buildExport(S, chrome.runtime.getManifest().version);
      const url = URL.createObjectURL(new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url; link.download = 'headroom-settings-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return status('Settings exported.');
    }
    case 'import': return $('#importFile').click();
    case 'defaults': S = { ...AM.mergeSettings(null), customSites: S.customSites, weatherPlace: S.weatherPlace }; await saveNow(); status('Defaults restored.'); return render();
    case 'clearData': {
      const all = await chrome.storage.local.get(null);
      await chrome.storage.local.remove(Object.keys(all).filter((k) => /^(usage|events)\./.test(k) || k === 'notified'));
      return status('Usage data cleared.');
    }
    case 'copyLog': { const logEl = $('#log'); if (!logEl) return; try { await navigator.clipboard.writeText(logEl.textContent); return status('Log copied.'); } catch { return status('Chrome did not allow copying. Select the text and press Ctrl+C.', 6000); } }
    case 'clearLog': await chrome.storage.local.remove('debug.log'); return render();
  }
});
$('#importFile').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) doImport(f); });

// Getting close / Nearly out: whole percents, 1..98 and (close+1)..99, so there are always exactly three alert levels (the last is 100).
// While typing only a valid pair is applied; on leaving the field a bad value is put back to the nearest valid one.
function applyThresholds(commit) {
  const cEl = $('#thr-close'), rEl = $('#thr-crit');
  if (!cEl || !rEl) return;
  const cur = AM.levelBounds(S.thresholds);
  let close = Math.round(Number(cEl.value)), crit = Math.round(Number(rEl.value));
  const okPair = cEl.value !== '' && rEl.value !== '' && close >= 1 && close <= 98 && crit <= 99 && crit > close;
  if (!okPair) {
    if (!commit) return;
    if (!isFinite(close) || cEl.value === '') close = cur.close;
    close = Math.min(98, Math.max(1, close));
    if (!isFinite(crit) || rEl.value === '') crit = cur.crit;
    crit = Math.min(99, Math.max(close + 1, crit));
  }
  if (commit) { cEl.value = close; rEl.value = crit; }
  const next = [close, crit, 100];
  if (JSON.stringify(next) === JSON.stringify(S.thresholds)) return;
  S.thresholds = next; syncLevelLabels(); save(); refreshNav();
}

function commitQuotas() {
  try { S.quotas = { ...S.quotas, ...readQuotas() }; save(); } catch (err) { status(err.message, 6000); }
}
document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.closest('#quotas') && t.dataset.f) return commitQuotas();
  if (t.id === 'f-w' || t.id === 'f-s' || t.id === 'f-t') return pickForce();
  if (t.id === 'bg-file') { const f = t.files && t.files[0]; t.value = ''; return f && bgImageSet(f); }
  if (t.dataset && t.dataset.bgcol != null) { setBgColour(Number(t.dataset.bgcol), t.value); return render(); }
  if (t.dataset && t.dataset.colour) { setColour(t.dataset.colour, t.value); return render(); } // the picker has closed: refresh the presets' pressed state
  if (t.dataset && t.dataset.thr) return applyThresholds(true);
  const k = t.dataset && t.dataset.k;
  if (!k) return;
  let v;
  if (t.type === 'checkbox') v = t.checked;
  else if (t.type === 'range') v = Number(t.value) / Number(t.dataset.div || 1);
  else v = t.value;
  S[k] = v;
  // [redesign] switching the background shows or hides the sky-only cards in place (no re-render, focus stays put)
  if (k === BG_KEY) { const wx = t.closest('.wx'); if (wx) wx.dataset.bg = bgOf(); }
  save();
  if ((k === BG_KEY || k === 'weather') && page === 'weather' && needPlace()) render().then(focusCity); else if ((k === BG_KEY || k === 'weather') && page === 'weather') render();
});
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'react-level') { const v = $('#react-v'); if (v) v.textContent = t.value + '%'; return previewSet({ level: Number(t.value) / 100 }, true); }
  if (t.dataset && t.dataset.bgcol != null) { setBgColour(Number(t.dataset.bgcol), t.value); const v = $('#bgcv-' + t.dataset.bgcol); if (v) v.textContent = t.value; return previewSet({ colours: AM.cleanBgColours(S.bgColours) }); } // live: the tiles and open tabs follow while you drag
  if (t.dataset && t.dataset.colour) { setColour(t.dataset.colour, t.value); const v = $('#colv-' + t.dataset.colour); if (v) v.textContent = t.value; return; } // live: open tabs follow while you drag
  if (t.dataset && t.dataset.thr) return applyThresholds(false); // live: the bar colours and their ranges follow every valid edit
  if (t.dataset && t.dataset.k === 'weatherStrength') {
    $('#strv').textContent = t.value + '%';
    S.weatherStrength = Number(t.value) / 100;
    save();
  } else if (t.dataset && t.dataset.k === 'bgSpeed') {
    $('#spdv').textContent = speedLabel(Number(t.value) / 100);
    S.bgSpeed = Number(t.value) / 100;
    save();
  } else if (t.id === 'nav-q') { query = t.value; render(); }
  else if (t.closest && t.closest('#quotas') && t.dataset.f) commitQuotas();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'city') { e.preventDefault(); searchCity(); } });
// closing the tab inside the 300 ms save delay must not lose the last change
addEventListener('pagehide', () => { if (dirty && S) saveNow(); });
addEventListener('hashchange', () => { if (location.hash.slice(1) !== page) go(location.hash.slice(1)); });
// Is the person typing in a field on this page? Then a re-render would wipe what they are typing: wait.
const typing = () => { const a = document.activeElement; return !!a && a.closest && a.closest('#main') && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /^(text|search|number)$/.test(a.type))); };
let logRenderT = 0, statsT = 0;
chrome.storage.onChanged.addListener((c, area) => {
  if (area !== 'local') return;
  if (c[AM.whatsNew.KEY]) { WN = AM.whatsNew.clean(c[AM.whatsNew.KEY].newValue); refreshNav(); if (page === 'new' && !query) render(); }
  // Settings changed somewhere else (the bar dragged to another edge, "Turn off background" in the on-page panel, a second
  // Settings tab). Take over just the keys that changed there, so this page never writes an old value back on its next save.
  if (c.settings && S && !written.includes(canon(c.settings.newValue))) {
    const nv = c.settings.newValue || {}, ov = c.settings.oldValue || {};
    const keys = Object.keys(nv).filter((k) => JSON.stringify(nv[k]) !== JSON.stringify(ov[k]) && JSON.stringify(nv[k]) !== JSON.stringify(S[k]));
    if (keys.length) {
      for (const k of keys) S[k] = nv[k];
      S = AM.mergeSettings(S);
      if (!typing()) render(); else refreshNav(); // [redesign] while typing, update only the sidebar
    }
  }
  if ((c['weather.data'] || c['weather.error']) && page === 'weather' && !query && !typing()) render();
  if (c['claude.import'] && c['claude.import'].newValue && page === 'stats') { const m = $('#cimp'), v = c['claude.import'].newValue; if (m) m.textContent = 'Reading your recent chats… ' + v.done + ' of ' + v.total; }
  if (c[AM.stats.KEY] && page === 'stats' && !query && !typing() && !statsT && !(snakeGame && snakeGame.active())) statsT = setTimeout(() => { statsT = 0; if (page === 'stats' && !query) render(); }, 1500);
  // a busy site writes the debug log many times a second: refresh the view at most every 2 s
  if (c['debug.log'] && page === 'help' && !query && !logRenderT) {
    logRenderT = setTimeout(() => { logRenderT = 0; if (page === 'help' && !query && !typing() && $('#log')) render(); }, 2000);
  }
});

(async () => {
  const { settings: s } = await chrome.storage.local.get('settings');
  S = AM.mergeSettings(s);
  page = PAGES.some((p) => p.id === location.hash.slice(1)) ? location.hash.slice(1) : 'weather';
  try { WN = await AM.whatsNew.load(); } catch { /* none yet */ }
  render();
})();

try { $('#ver').textContent = 'v' + chrome.runtime.getManifest().version; } catch (_) { /* preview */ }
