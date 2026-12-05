importScripts('core/quotas.js', 'core/common.js', 'core/stats.js', 'core/whatsnew.js', 'core/weather-data.js');

const AM = globalThis.Headroom;
const COLORS = { low: '#16a34a', mid: '#d97706', high: '#dc2626', none: '#78716c' };
const ICON = chrome.runtime.getURL('icons/icon128.png');

async function getSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  return AM.mergeSettings(settings);
}

function setBadge(tabId, meters) {
  const top = AM.primaryMeter(meters);
  const pct = top ? AM.pctOf(top) : null;
  const text = pct != null ? String(Math.round(pct)) : top ? '•' : '';
  chrome.action.setBadgeText({ tabId, text }).catch(() => {});
  chrome.action.setBadgeBackgroundColor({ tabId, color: COLORS[AM.level(pct)] }).catch(() => {});
}

async function checkThresholds(entry, settings) {
  const { notified = {} } = await chrome.storage.local.get('notified');
  const thresholds = [...settings.thresholds].sort((a, b) => a - b);
  let changed = false;

  for (const m of entry.meters) {
    const pct = AM.pctOf(m);
    if (pct == null) continue;
    const key = `${entry.provider}|${m.id}`;
    const prev = notified[key] || 0;
    const reached = thresholds.filter((t) => pct >= t).pop() || 0;
    if (reached < prev) {
      notified[key] = reached;
      changed = true;
    } else if (reached > prev) {
      notified[key] = reached;
      changed = true;
      if (AM.stats) AM.stats.hit(entry.provider, m.label, reached); // for the limit pressure view in Settings > Stats
      const reset = AM.resetText(m, Date.now(), settings.resetFormat);
      chrome.notifications.create(`headroom|${key}|${reached}|${Date.now()}`, {
        type: 'basic',
        iconUrl: ICON,
        title: `${entry.name}: ${m.label} at ${Math.round(pct)}%`,
        message: reset ? reset[0].toUpperCase() + reset.slice(1) : 'Usage limit getting close.',
        priority: reached >= 100 ? 2 : 1,
      });
    }
    if (pct >= 90 && m.resetAt && m.resetAt > Date.now() + 30e3) {
      chrome.alarms.create(['reset', entry.provider, m.id, entry.name, m.label].map(encodeURIComponent).join('|'), { when: m.resetAt });
    }
  }
  if (changed) await chrome.storage.local.set({ notified });
}

let queue = Promise.resolve();
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'headroom:loadWeather') {
    // The weather sky's renderer (or the sky plus the fluid renderer, or plus the 2D scenes), injected into the asking frame like the
    // rest of the content scripts. The file lists are fixed here: a page can never choose what gets injected.
    if (!sender.tab || sender.tab.id == null) { sendResponse({ ok: false, error: 'no tab' }); return; }
    chrome.scripting.executeScript({ target: { tabId: sender.tab.id, frameIds: [sender.frameId || 0] }, files: (msg.style === 'fluid' || msg.style === 'fluidlight') ? AM.FLUID_FILES : AM.BG_SCENES.includes(msg.style) ? AM.SCENE_FILES : AM.WEATHER_FILES })
      .then(() => sendResponse({ ok: true }))
      .catch((e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
    return true;
  }
  if (msg && msg.type === 'headroom:openSettings') {
    // The on-page panel's gear: content scripts cannot open the options page themselves. With a page (the "See what's new" line), Settings opens there.
    (msg.page ? openSettingsAt(String(msg.page)) : chrome.runtime.openOptionsPage()).then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }
  if (msg && msg.type === 'headroom:weatherNow') {
    // The Settings page just chose a place: fetch now instead of waiting for the next alarm.
    refreshWeather().then((r) => sendResponse(r)).catch(() => sendResponse({ ok: false }));
    return true;
  }
  if (!msg || msg.type !== 'headroom:usage') return;
  const report = AM.validateUsageMessage(msg);
  if (!report) { console.warn('[Headroom] ignored a malformed usage report'); return; }
  // One at a time: two tabs reporting together would otherwise both read "notified" before either wrote it back.
  queue = queue.then(async () => {
    const entry = { provider: report.provider, name: report.name, meters: report.meters, problem: report.problem, updatedAt: Date.now() };
    await chrome.storage.local.set({ ['usage.' + report.provider]: entry });
    if (sender.tab && sender.tab.id != null) setBadge(sender.tab.id, entry.meters);
    const settings = await getSettings();
    if (settings.notify) await checkThresholds(entry, settings);
  }).catch((e) => console.warn('[Headroom]', e));
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (!alarm.name.startsWith('reset|')) return;
  const [, provider, id, name, label] = alarm.name.split('|').map(decodeURIComponent);
  queue = queue.then(async () => {
    const settings = await getSettings();
    const { notified = {} } = await chrome.storage.local.get('notified');
    delete notified[`${provider}|${id}`];
    await chrome.storage.local.set({ notified });
    if (!settings.notify) return;
    chrome.notifications.create(`headroom|reset|${provider}|${id}|${Date.now()}`, {
      type: 'basic',
      iconUrl: ICON,
      title: `${name}: ${label} has reset`,
      message: 'You should be good to go again.',
    });
  }).catch((e) => console.warn('[Headroom]', e));
});

// ---- weather: one fetch every 20 minutes, kept in storage, read by every tab ----
// Only the rounded coordinates of the chosen place go to the weather service (Open-Meteo), nothing else.
const WEATHER_ALARM = 'weather|refresh';
async function refreshWeather() {
  const settings = await getSettings();
  const place = settings.weatherPlace;
  if (!settings.weather || !place) { await chrome.storage.local.remove(['weather.data', 'weather.error']); return { ok: false, error: 'off' }; }
  try {
    const res = await fetch(AM.weatherUrl(place.lat, place.lon));
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = AM.WEATHER.parseForecast(await res.json(), place.lat, place.lon);
    if (!data) throw new Error('the weather service sent something unexpected');
    await chrome.storage.local.set({ 'weather.data': data });
    await chrome.storage.local.remove('weather.error');
    return { ok: true, data };
  } catch (e) {
    const error = String((e && e.message) || e).slice(0, 160);
    await chrome.storage.local.set({ 'weather.error': { error, t: Date.now() } });
    return { ok: false, error };
  }
}
async function syncWeatherAlarm() {
  const settings = await getSettings();
  if (settings.weather && settings.weatherPlace) {
    const existing = await chrome.alarms.get(WEATHER_ALARM);
    if (!existing) chrome.alarms.create(WEATHER_ALARM, { periodInMinutes: 20, delayInMinutes: 1 });
  } else await chrome.alarms.clear(WEATHER_ALARM);
}
chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === WEATHER_ALARM) refreshWeather().catch(() => {}); });
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes[AM.whatsNew.KEY]) syncNewBadge(); // the person looked: the NEW badge goes
  if (area !== 'local' || !changes.settings) return;
  const a = AM.mergeSettings(changes.settings.oldValue), b = AM.mergeSettings(changes.settings.newValue);
  const samePlace = JSON.stringify(a.weatherPlace) === JSON.stringify(b.weatherPlace);
  if (a.weather !== b.weather || !samePlace) syncWeatherAlarm().then(() => (b.weather && b.weatherPlace ? refreshWeather() : undefined)).catch(() => {});
});

// Keep dynamic content scripts for user-added sites in step with settings (they can be dropped on update).
// A registration whose file list is out of date (an update added or renamed a script) is replaced, so added sites
// never run an old bundle that misses a file.
async function syncSites() {
  const settings = await getSettings();
  const registered = new Map((await chrome.scripting.getRegisteredContentScripts()).map((s) => [s.id, s]));
  for (const site of settings.customSites) {
    const origins = [`https://${site.host}/*`];
    if (!(await chrome.permissions.contains({ origins }))) continue;
    const want = AM.siteScripts(site.host);
    const stale = want.filter((s) => registered.has(s.id) && JSON.stringify(registered.get(s.id).js) !== JSON.stringify(s.js)).map((s) => s.id);
    if (stale.length) await chrome.scripting.unregisterContentScripts({ ids: stale }).catch((e) => console.warn('[Headroom]', e));
    const missing = want.filter((s) => !registered.has(s.id) || stale.includes(s.id));
    if (missing.length) await chrome.scripting.registerContentScripts(missing).catch((e) => console.warn('[Headroom]', e));
  }
}
// Settings, opened at a page: an already open Settings tab is reused and moved there.
async function openSettingsAt(page) {
  const url = chrome.runtime.getURL('src/options/options.html');
  const open = await chrome.tabs.query({ url: [url + '*'] });
  const tab = open && open[0];
  if (tab && tab.id != null) {
    await chrome.tabs.update(tab.id, { url: url + '#' + page, active: true });
    if (tab.windowId != null) await chrome.windows.update(tab.windowId, { focused: true });
  } else await chrome.tabs.create({ url: url + '#' + page });
}

// "What's new": features added since the version a person had are pending until they have looked (see core/whatsnew.js). The toolbar icon says NEW meanwhile
// (a tab that has a usage percentage shows that instead).
async function syncNewBadge() {
  try {
    const s = await AM.whatsNew.load();
    await chrome.action.setBadgeText({ text: s.pending.length ? 'NEW' : '' });
    if (s.pending.length) await chrome.action.setBadgeBackgroundColor({ color: '#5b3fbf' });
  } catch { /* a badge is a nicety */ }
}
chrome.runtime.onInstalled.addListener((details) => {
  syncSites().catch(() => {});
  syncWeatherAlarm().catch(() => {});
  if (details && details.reason === 'install') {
    // First install only: show the short "how it works" page. A new install has nothing "new" to be told about.
    chrome.tabs.create({ url: chrome.runtime.getURL('src/welcome/welcome.html') }).catch(() => {});
    AM.whatsNew.onInstall().then(syncNewBadge).catch(() => {});
  } else if (details && details.reason === 'update') {
    AM.whatsNew.onUpdate(details.previousVersion).then(async (s) => {
      await syncNewBadge();
      // a new minor or major version gets its own tab, in the background so nothing jumps in front of what they are doing; a patch only gets the dot
      let cur = ''; try { cur = chrome.runtime.getManifest().version; } catch {}
      if (s.pending.length && AM.whatsNew.minorChanged(details.previousVersion, cur)) chrome.tabs.create({ url: chrome.runtime.getURL('src/options/options.html') + '#new', active: false }).catch(() => {});
    }).catch(() => {});
  }
});
chrome.runtime.onStartup.addListener(() => { syncSites().catch(() => {}); syncWeatherAlarm().catch(() => {}); refreshWeather().catch(() => {}); syncNewBadge(); });

// Clicking an alert takes you to that service: focus its tab if one is open, otherwise open it.
// Notification ids are 'headroom|<provider>|<meter>|<percent>|<time>' or 'headroom|reset|<provider>|<meter>|<time>'.
async function openProvider(notificationId) {
  const parts = String(notificationId).split('|');
  if (parts[0] !== 'headroom') return;
  const id = parts[1] === 'reset' ? parts[2] : parts[1];
  let hosts;
  if (id && id.startsWith('site:')) hosts = [id.slice(5)];
  else { const p = AM.PROVIDERS.find((x) => x.id === id); hosts = p ? p.hosts : null; }
  if (!hosts || !hosts.length) return;
  const found = await chrome.tabs.query({ url: hosts.flatMap((h) => [`https://${h}/*`, `https://*.${h}/*`]) });
  const tab = found && found[0];
  if (tab && tab.id != null) {
    await chrome.tabs.update(tab.id, { active: true });
    if (tab.windowId != null) await chrome.windows.update(tab.windowId, { focused: true });
  } else await chrome.tabs.create({ url: 'https://' + hosts[0] + '/' });
}
chrome.notifications.onClicked.addListener((nid) => {
  openProvider(nid).catch((e) => console.warn('[Headroom]', e));
  chrome.notifications.clear(nid);
});

// No popup: the toolbar icon only carries the percentage badge; clicking it opens Settings.
chrome.action.onClicked.addListener(() => { chrome.runtime.openOptionsPage().catch(() => {}); });

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  try {
    const tab = await chrome.tabs.get(tabId);
    const provider = tab.url && AM.providerForHost(new URL(tab.url).hostname, await getSettings());
    if (!provider) return;
    const key = 'usage.' + provider.id;
    const got = await chrome.storage.local.get(key);
    if (got[key]) setBadge(tabId, got[key].meters);
  } catch {}
});
