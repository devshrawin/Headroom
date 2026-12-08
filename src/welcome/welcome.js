// Welcome page, step 4: pick a live background and, for the weather sky, say where you are. Without a place the sky shows nothing,
// so it is asked for here, not left for the person to find in Settings. Everything is saved straight away, like Settings does.
(() => {
  const AM = globalThis.Headroom;
  const $ = (s) => document.querySelector(s);
  let S = null;

  const merged = (raw) => AM.mergeSettings(raw);
  const write = async (patch) => {
    const { settings } = await chrome.storage.local.get('settings');
    const next = { ...(settings || {}), ...patch };
    await chrome.storage.local.set({ settings: next });
    S = merged(next);
    paint();
  };
  const bgNow = () => (!S.weather ? 'off' : AM.BG_IDS.includes(S.weatherStyle) ? S.weatherStyle : 'sky');
  const say = (t) => { const m = $('#wmsg'); if (m) m.textContent = t; };

  function paint() {
    const bg = bgNow();
    for (const b of document.querySelectorAll('[data-bg]')) b.setAttribute('aria-pressed', String(b.dataset.bg === bg));
    $('#place').hidden = bg !== 'sky';
    const cur = $('#place-cur');
    cur.textContent = S.weatherPlace ? '✓ ' + (S.weatherPlace.name || 'Your place') : 'No place yet';
    cur.className = 'pill ' + (S.weatherPlace ? 'ok' : 'warn');
    const warn = $('#done-warn');
    if (warn) warn.hidden = !(bg === 'sky' && !S.weatherPlace);
  }

  async function setPlace(p) {
    await write({ weather: true, weatherStyle: 'sky', weatherPlace: { name: p.name, lat: Math.round(p.lat * 100) / 100, lon: Math.round(p.lon * 100) / 100 } });
    const f = $('#found'); if (f) { f.hidden = true; f.textContent = ''; }
    say('Saved. Open an AI site and the sky will be behind your chat.');
    try { await chrome.runtime.sendMessage({ type: 'headroom:weatherNow' }); } catch { /* the background fetches on its own alarm too */ }
  }
  function locate() {
    if (!navigator.geolocation) return say('This browser cannot give a location. Type a city instead.');
    say('Asking Chrome for your location… look for a prompt near the address bar.');
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => setPlace({ name: 'Your location', lat: pos.coords.latitude, lon: pos.coords.longitude }),
        (e) => say(e && e.code === 1
          ? 'Chrome did not give access. Allow location for this page (the icon at the left of the address bar), or type a city instead.'
          : 'Location was not available. Check that Windows location is on, or type a city instead.'),
        { timeout: 20000, maximumAge: 600000 });
    } catch { say('Location failed. Type a city instead.'); }
  }
  async function search() {
    const q = ($('#city').value || '').trim();
    if (!q) return say('Type a city name.');
    say('Searching…');
    try {
      const j = await (await fetch(AM.geocodeUrl(q))).json();
      const list = (j && j.results) || [];
      const box = $('#found'); box.textContent = '';
      if (!list.length) { box.hidden = true; return say('No match. Try the city name in English, or use your location.'); }
      list.forEach((r) => {
        const li = document.createElement('li'), b = document.createElement('button');
        b.type = 'button'; b.textContent = r.name + (r.admin1 ? ', ' + r.admin1 : '') + (r.country ? ', ' + r.country : '');
        b.addEventListener('click', () => setPlace({ name: r.name + (r.country ? ', ' + r.country : ''), lat: r.latitude, lon: r.longitude }));
        li.append(b); box.append(li);
      });
      box.hidden = false; say('Pick yours:');
    } catch (e) { say('Search failed (' + ((e && e.message) || 'offline') + '). Try again, or use your location.'); }
  }

  document.addEventListener('click', async (e) => {
    const bgBtn = e.target.closest('[data-bg]');
    if (bgBtn) {
      const v = bgBtn.dataset.bg;
      await write(v === 'off' ? { weather: false } : { weather: true, weatherStyle: v });
      if (v === 'sky' && !S.weatherPlace) { say('The weather sky needs a place: use your location or type a city.'); $('#city').focus(); } else say('');
      return;
    }
    const act = e.target.closest('[data-act]');
    if (act && act.dataset.act === 'locate') return locate();
    if (act && act.dataset.act === 'search') return search();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.id === 'city') { e.preventDefault(); search(); } });

  // each tile is a small live preview (Scenes.preview), animated while on screen
  if (AM.Scenes) for (const cv of document.querySelectorAll('canvas[data-scene]')) AM.Scenes.preview(cv, cv.dataset.scene, { autoLevel: true, colours: AM.DEFAULT_BG_COLOURS });
  chrome.storage.local.get('settings').then(({ settings }) => { S = merged(settings); paint(); });
  // a place chosen in Settings in another tab shows up here too
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c.settings) { S = merged(c.settings.newValue); paint(); } });
})();
