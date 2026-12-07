<p align="center"><img src="icons/icon128.png" alt="Headroom" width="96" height="96"></p>

# Headroom

**See how much AI you have left without leaving the chat.** A thin usage bar on Claude, ChatGPT, Gemini and a dozen more AI sites, an optional live background behind your chat, and private stats on how you use them.

<p align="center"><a href="https://chromewebstore.google.com/detail/headroom/omnaoikjfiodkffgjdkkepcgocnpdjcb"><img alt="Add to Chrome: Headroom on the Chrome Web Store" src="https://img.shields.io/badge/Add%20to%20Chrome-Headroom-5b3fbf?style=for-the-badge&logo=googlechrome&logoColor=white" height="44"></a></p>

<p align="center">Version 2.2.1 · MIT · no account, no server, nothing leaves your computer except an optional weather lookup</p>

[**Install from the Chrome Web Store**](https://chromewebstore.google.com/detail/headroom/omnaoikjfiodkffgjdkkepcgocnpdjcb) · [Changelog](CHANGELOG.md) · [Privacy](docs/privacy.md)

<p align="center"><img src="docs/screenshots/hero.jpg" alt="Headroom on an AI chat page: the usage bar along the top edge, with its label showing 52 percent used and when it resets, over a live weather sky" width="100%"></p>

## What you get

- **A usage bar on every AI site you use.** It fills as you use your limit. Point at it for the number, click it for every limit and when each one resets.
- **Alerts before you hit a limit.** A desktop notice when a limit gets close, when it is nearly out, and when it resets.
- **A bar that looks the way you want.** Your own colours for each level, and six animated effects: rainbow, nuclear, pulse, scanner, heartbeat and sparkle.
- **A live background, if you like.** Seventeen to choose from, each with a live preview: the real weather, the time of day, an aurora, stars, rain, snow, desert dunes (dusk, sandstorm, black and white), a gradient, a fluid that follows your cursor (dark, light, or black and white only), your own colour or picture, and one that turns from calm blue to red as you near a limit.
- **Stats for nerds.** Which AI you use, on which model, when you are busiest and how close you get to your limits. Counted on your computer, numbers only, never any text.
- **Private by design.** No account, no server, no analytics. Message text is never stored.

## Features

### The usage bar and its details

A thin bar sits on any edge of the page (drag it to the top, bottom, left or right; it remembers). It fills as you use your limit and changes colour and shape as you get close. **Point at it** for the percentage and when it resets. **Click it** (or press Enter) for the details panel.

<p align="center"><img src="docs/screenshots/panel.jpg" alt="The details panel open on a golden-hour sky: one limit at 70 percent with a progress bar, the reset time, an estimate tag, a settings gear and a Turn off background button" width="100%"></p>

The panel shows every limit for that site with its own bar and reset time, and tags where each number came from: **real** (read from the site's own usage data), **estimate** (counted from your sends against a limit you set) or **banner** (the site itself said you hit a limit). On Claude, ChatGPT and Gemini it also shows how long the open chat is, how long the prompt cache stays warm and what your next message will cost. Reset times read as a clock time ("resets at 5:23 PM") or as time left ("resets in 3h 20m"), your choice. The panel closes by itself after 10 seconds of no use, and everything works from the keyboard.

Works on **Claude, ChatGPT, Gemini, Grok, Perplexity, Kimi, DeepSeek, Qwen, Le Chat, Copilot, Meta AI, Poe**, and any other AI chat site you add under *Other AI sites*.

### Make the bar yours

Everything about how the bar looks is in **Settings → Meter**.

<p align="center">
  <img src="docs/screenshots/settings-bar-colours.png" alt="Settings, Bar colours: presets (Default, Pink, Neon green, Ocean, Sunset, Mono) and a colour picker for each level: plenty left, getting close, nearly out, limit reached" width="49%">
  <img src="docs/screenshots/settings-bar-effects.png" alt="Settings, Bar effect: Off, Rainbow, Nuclear, Pulse, Scanner, Heartbeat and Sparkle, each with a live animated preview" width="49%">
</p>

- **Bar colours:** pick a preset (pink, neon green, ocean, sunset, mono) or any colour for each of the four levels. The levels also differ by shape (dot, half dot, triangle, square), so colour is never the only signal.
- **Where the levels change** follows your notification thresholds, so the colours and the alerts never disagree.
- **Bar effects:** *Rainbow* runs a seamless RGB colour flow along the bar. *Nuclear* glows neon green and flickers, turning yellow-green, orange and red as the level rises. *Pulse* breathes. *Scanner* sweeps a light along the bar. *Heartbeat* gives a double beat (a bright colour dips to a darker shade of itself, a dark one flashes lighter). *Sparkle* sends glints along it. Every effect gets faster as you get closer to a limit, and stays still if your system asks for reduced motion.

<p align="center"><img src="docs/screenshots/bar-rainbow.jpg" alt="The rainbow bar effect along the top of a chat page" width="100%"></p>

### Alerts

**Settings → Notifications** sets two fixed levels, *Getting close* and *Nearly out* (75% and 90% by default); the last level, *Limit reached*, is always 100%. You get a desktop notice as a limit crosses each one, and another when it resets. A notice holds only the service, the meter and the percentage.

<p align="center"><img src="docs/screenshots/settings-alerts.png" alt="Settings, Notifications: Getting close at 75 percent, Nearly out at 90 percent, Limit reached fixed at 100 percent" width="70%"></p>

### Live backgrounds

Behind the chat, if you want it. **Settings → Appearance** (and the first-run guide) shows every background as a **live preview**, in four groups: pick one and it is on, on every AI site.

<p align="center"><img src="docs/screenshots/backgrounds.jpg" alt="Nine of the backgrounds on a chat page: time of day, aurora, starfield, gradient, rain, snow, usage-reactive, a solid colour and your own image" width="100%"></p>

<p align="center"><img src="docs/screenshots/settings-appearance.png" alt="Settings, Appearance: the backgrounds as a gallery of live previews in four groups, Live, Calm, Smart and Yours" width="100%"></p>

- **Live.** **Weather sky** follows the real weather where you are (clear, partly cloudy, overcast, drizzle, rain, thunderstorm, snow, fog; the sun and moon at the real hour; clouds that move with the real wind) and needs one thing: **where you are**. **Time of day** is the same sky following only your computer's clock: dawn, noon, sunset, stars. No place, no network.
- **Calm.** **Aurora** (slow northern lights), **Starfield** (twinkling stars and the odd shooting star), **Gradient** (soft colours drifting into each other; you pick the three, or use a preset), **Rain**, **Snow**, the **Desert** (dark dunes under a huge dim sun with sand blowing off the crests; also as a **Sandstorm** that builds and fades, and a black-and-white **Desert, mono** with a black sun), and the **Fluid** (empty until you move the cursor, then smoke follows it and fades), in four looks: dark, **light** (white page, dark text), **mono** and **light mono** (black and white only).
- **Smart.** **Usage-reactive** is calm blue and teal while you have plenty left, amber when you are close and red at the limit, and it moves faster the closer you get. It follows the fullest meter on the site you are looking at, so the background and the bar tell the same story. At the limit it only breathes slowly; it never flashes.
- **Yours.** **Solid colour**, or **Your image**: a picture from your computer, shrunk to fit, shaded so the text stays readable, and kept on your computer only.
- All of them leave the page readable: every background is kept dark (a bright colour is pulled down, a picture is shaded), so the text on it is white, and a clean strip is kept around the message box. **Sky strength** dims any of them. Still when your system asks for reduced motion. One click turns it off from the panel on the page.

### Stats for nerds

**Settings → Stats for nerds** shows how you use your AI sites. It is a small history kept on your computer: per day, per site, how many messages, in which hour and on which model, plus when a limit reached one of your alert levels. Never any text, never sent anywhere.

<p align="center"><img src="docs/screenshots/stats.png" alt="Stats for nerds: tiles for messages, active days, busiest hour, streak and most used site, a stacked bar chart of messages per day coloured by site, and a weekday-by-hour heatmap" width="100%"></p>

- **Messages over time** per day (per week for a year), coloured by site, with a table view for screen readers. 7 days, 30 days, 90 days or a year.
- **When you use AI:** a weekday-by-hour heatmap of your busy hours.
- **Which AI and which model**, by name: `claude-sonnet-4-5-20250929` reads as "Sonnet 4.5", and Claude gets a Sonnet / Opus / Haiku share.
- **Limit pressure:** how often each limit reached each alert level.
- **Import your Claude history** (one time, on request): Claude keeps no counter of its own, so this reads *when* you sent messages in your 100 most recent chats, through an open claude.ai tab, and adds them. Only the time and the model are kept.
- **Export as CSV**, or clear it all.

<p align="center">
  <img src="docs/screenshots/stats-models.png" alt="Which AI and Which model: share of messages per site, and models by name with a Sonnet, Opus and Haiku share for Claude" width="49%">
  <img src="docs/screenshots/snake.png" alt="A snake game played on the heatmap: the snake eats the busy hours, with a diamond gift on the board and double points active" width="49%">
</p>

And because a heatmap is begging for it: press **Play snake** under it. The snake eats your busiest hours (a cell is worth its message count), picks up gifts (a star, a diamond for double points, a snowflake for slow motion, a ghost to pass through yourself, scissors), and goes out with a bang.

### First-run guide and Settings

A short, picture-led guide opens on first install. Its step 4 lets you pick a background and, for the weather sky, say where you are, right there.

<p align="center">
  <img src="docs/screenshots/welcome-location.png" alt="The first-run guide, step 4: choose Weather sky, Fluid or no background, and for the sky use your location or type a city" width="100%">
</p>
<p align="center">
  <img src="docs/screenshots/settings-appearance.png" alt="Settings, Appearance: the background choice, your place, the weather right now and the look controls" width="100%">
</p>

Settings is one page at a time with a left nav that shows a live summary of each section, search, and everything saves as you change it. It also has **Export / Import settings** (a backup of your limits, thresholds and options, never your usage, your debug log or your place).

## Install

**From the Chrome Web Store (recommended):** [Add Headroom to Chrome](https://chromewebstore.google.com/detail/headroom/omnaoikjfiodkffgjdkkepcgocnpdjcb). A short, picture-led guide opens on first install. Open any supported AI site and the bar appears along the top of the page.

**From source (unpacked), for development:**

1. Clone or download this repo.
2. Open `chrome://extensions`, turn on **Developer mode**.
3. Click **Load unpacked** and pick the repo folder (the one with `manifest.json`).
4. A short "how it works" page opens on first install. Open any supported site: a thin bar appears along the top of the page (point at it for the percentage, click or press Enter for details; drag it to the bottom, left or right edge if you prefer, and use the gear in the details panel to open Settings). Open **Settings → Weather** to choose your place and switch the sky on.


## How each provider is measured

Every meter is tagged with where its number came from:

| Tag | Meaning |
|---|---|
| `real` | Read from the provider's own usage data |
| `estimate` | Counted locally from your sends, compared against limits you set |
| `banner` | Picked up from the site's own "limit reached" / "N messages left" notice |

| Provider | Source | How | Verified live |
|---|---|---|---|
| Claude | `real` | `GET /api/organizations/{org}/usage` — the endpoint behind Settings › Usage. Session (5h) + weekly utilization and reset times. | yes |
| ChatGPT | `estimate` + `real` | Chat caps aren't exposed anywhere, so sends are counted per model (defaults: 160 / 3h, Thinking 3000 / week). Real Codex 5h / weekly windows from `GET /backend-api/wham/usage` (Bearer from `/api/auth/session`, kept in memory only), plus `limits_progress` feature counters. | no |
| Gemini | `real` | Replays the `jSf9Qc` batchexecute RPC behind gemini.google.com/usage → 5h + weekly usage. Falls back to counting prompts. | yes (2026-10-17) |
| Grok | `real` | Per-model chat limits from `POST /rest/rate-limits` (`remainingQueries` / `totalQueries` over a 24h window on the free tier; counts down as you chat). The gRPC-web `GrokBuildBilling/GetGrokCreditsConfig` weekly pool is the separate Grok Build credit pool and is shown only if it reports usage. Sends detected on the `/ws/mgw` WebSocket. | yes (2026-10-17) |
| Perplexity | `real` | `GET /rest/rate-limit/all` → remaining Pro searches / research / labs. | no |
| Kimi | `real` | `MembershipService/GetSubscription` → `balances[].amountUsedRatio`. | no |
| DeepSeek, Qwen, Le Chat, Copilot (copilot.com, formerly copilot.microsoft.com), Meta AI, Poe | `estimate` | None of these expose usage; sends are counted (Le Chat default 25 / day). | no |
| Any site you add | `estimate` | Settings → Other AI sites. Sends detected heuristically (chat-like POST or WebSocket text frame). | — |

Every site also gets two free signals: the site's own limit notices (banner watcher) and HTTP 429 responses (with `Retry-After` as the reset time).

Estimate limits change often and differ by plan — set yours in **Settings → Limits**.

## Weather

Settings → **Appearance**. Choose where you are with **Use my location** (Chrome asks once) or by typing a city. From then on every AI site you use gets a sky behind the chat that follows the real weather.

- **What it shows.** Clear, partly cloudy, overcast, drizzle, rain, thunderstorm, snow and fog, with the sun and moon at the real hour (from the real sunrise and sunset), clouds that move the way the real wind blows, and falling leaves (autumn) or petals (spring). India gets a monsoon, not four temperate seasons.
- **Backgrounds.** Settings → Appearance → **Background** picks the real-weather sky, the clock-only sky, one of the 2D backgrounds (see Live backgrounds above) or a **fluid** (dark, light, or black and white only) that swirls and follows your cursor (it needs no place and no forecast, and only moves when you move the mouse). Both sit behind the page, never block clicks, pause in hidden tabs and honour reduced motion; text on top turns white or near-black on its own. The fluid is a trimmed port of Pavel Dobryakov's MIT-licensed WebGL Fluid Simulation (see `THIRD_PARTY_NOTICES.md`); a standalone demo is `tools/fluid-demo/index.html`.
- **How it is drawn.** One WebGL fragment shader in `src/core/weather-sky.js`, no images, no downloads. It sits behind the page (the page's big opaque backgrounds are made transparent while it is on), so text and images keep their own colours by day. The text on top turns near-black or white by itself, whichever is easier to read on the sky of the moment, and anything with its own paint (cards, code blocks, inputs) keeps its own colours; **Sky strength** in Settings turns the background up or down. It never blocks the page or your clicks (`pointer-events: none`), draws at most 30 frames a second, at the screen's pixel density (capped) and steps its resolution down by itself on a slow graphics card, pauses when the tab is hidden, stays still if your system asks for reduced motion, and its code is injected into a tab only when the weather is on.
- **Where the data comes from.** The background script asks [Open-Meteo](https://open-meteo.com) (free, no key, no account) for the forecast every 20 minutes and keeps it in `chrome.storage.local`; tabs only read it. Only the place's **coordinates rounded to two decimals** (about 1 km) are sent, to `api.open-meteo.com`. The place is stored on your computer and is never part of a settings backup.
- **One click off.** The details panel on the page has **Turn off background** and a settings gear that opens Settings. Settings → Appearance → **Try a look** shows any weather, season or hour for testing.
- Preview with controls: `node tools/weather-preview/serve.mjs` and open http://localhost:8802. This dev page still shows the pre-1.4 sky; the current design reference is `docs/sky-redesign/live-sky.html`.

## Adding any AI site

Settings → **Other AI sites** → enter the hostname (e.g. `chat.example.com`), optional limit + window → **Add site**. Chrome asks for access to that one site only (`optional_host_permissions`); Headroom then registers its scripts there with `chrome.scripting.registerContentScripts`. Remove the site to revoke access.

## Privacy

The full policy is in [`docs/privacy.md`](docs/privacy.md). The short version:


- Everything stays in `chrome.storage.local` on your machine. No servers, no analytics.
- Sign-in, password, OAuth, MFA, checkout and payment requests are never read by the page hook, and secret-looking fields are masked in any body it does forward; the debug log masks emails, tokens and ids. Security review: [`docs/security-review-2026-10-31.md`](docs/security-review-2026-10-31.md).
- A page-world script mirrors network calls to the extension so it can spot sends and usage responses. Adapters only extract the **model name**; prompt text is never stored.
- The page-world script talks to the extension over a private `MessageChannel` (not `window.postMessage`, which every script on the page can read and forge), and every message is schema-validated. The bodies of sign-in, session, token, account and profile requests and responses are never forwarded. Tokens needed for a usage call (ChatGPT, Kimi) stay in memory and are sent only back to that provider's own domain.
- The debug log stores request bodies as key names only, full response bodies only for usage/limit endpoints, and just the JSON *shape* (keys and types) of anything else.
- The other backgrounds are drawn locally and fetch nothing; your own picture is stored in `chrome.storage.local` only, never uploaded. The weather sky is injected into a tab only when the weather is on. Its only network call is the background script asking Open-Meteo for the forecast, with the rounded coordinates of the place you chose.
- Usage requests are made from your own logged-in tab, to the provider's own domain, exactly as the site's settings page would.

## Not affiliated

Headroom is an independent project. It is not affiliated with, endorsed by or sponsored by Anthropic, OpenAI, Google, xAI, Perplexity, Moonshot AI, DeepSeek, Alibaba, Mistral AI, Microsoft, Meta or Quora. Claude, ChatGPT, Gemini, Grok, Perplexity, Kimi, DeepSeek, Qwen, Le Chat, Copilot, Meta AI and Poe, and all related names and logos, are trademarks of their respective owners. They are used here only to identify the services Headroom works with.

## Store listing

Headroom is on the Chrome Web Store: **[chromewebstore.google.com/detail/headroom](https://chromewebstore.google.com/detail/headroom/omnaoikjfiodkffgjdkkepcgocnpdjcb)**. The store copy, permission justifications and screenshot list are in [`docs/store/listing.md`](docs/store/listing.md). What only the publisher can do to submit it: [`docs/store/submit-checklist.md`](docs/store/submit-checklist.md).

## Debugging endpoints

Providers change internal APIs without notice. If a meter stops updating:

1. Settings → Help and debug → enable logging, then reload the site's tab.
2. Use the site normally (send a message, open its usage/settings page).
3. Back in Settings, **Copy log**. It shows whether the network hook is active, every POST / WebSocket send (body keys only), full usage/limit responses, the shape of other JSON responses, and adapter errors.
4. Update the matching file in `src/adapters/` (parsers live in `src/core/parsers.js` with tests in `test/`).

## Credits

Endpoint shapes for ChatGPT `wham/usage`, Gemini `jSf9Qc`, Grok credits protobuf and Kimi were learned from the MIT-licensed [RateBucket](https://github.com/Chihiro521/RateBucket-rate-limit-bucket), [claudetuner](https://github.com/chaehyun2/claudetuner) and [CodexBar](https://github.com/steipete/CodexBar). Parsers here are independent JS implementations.

## Project layout

```
manifest.json
src/
  inject.js            page-world fetch/XHR hook → postMessage
  content.js           picks the adapter for this site, wires events, publishes meters
  background.js        badge, threshold + reset notifications, the 20-minute weather fetch
  core/
    quotas.js          providers, default estimate rules, settings merge
    common.js          pure helpers: limit parsing, rolling counts, reset-time parsing
    parsers.js         pure provider parsers (ChatGPT, Gemini, Grok protobuf, Kimi)
    store.js           chrome.storage helpers, local send counter
    banner.js          watches for the site's own limit notices
    widget.js          on-page meter bar (shadow DOM)
    weather-data.js    weather codes, seasons, sun times, the look of the sky (pure functions)
    sky-palette.js     hour x season x weather to sky colours and amounts (pure functions)
    stats.js           the local usage history behind Settings > Stats for nerds (pure functions + storage)
    weather-sky.js     the weather sky renderer (WebGL), injected on demand; also clears the page backdrops and picks the text colour
    fluid-sim.js       the optional "Fluid" background (WebGL fluid simulation that follows the cursor), injected on demand
    scenes.js          the 2D backgrounds (aurora, stars, gradient, rain, snow, solid, image, usage-reactive) and the live previews in Settings; every frame is a pure function of the time
    whatsnew.js        the list of features that announce themselves after an update (Settings "What's new", tags, the panel line, the toolbar badge)
  adapters/            one file per provider; generic.js = counting sites + user-added sites
  options/             settings page (options.js, snake.js = the game on the heatmap)
  welcome/             first-run guide (welcome.js: pick a background and a place)
  (no images: the weather sky is drawn by one shader)
scripts/build-store-zip.mjs   builds the Web Store zip into release/<date>/ (npm run store-zip)
tools/                        preview pages for the weather, and the site smoke test
test/                         node:test suites (settings, background worker and weather fetch, weather data, widget, content, hooks, parsers)
docs/                         privacy policy, store listing and checklist, security and accessibility reviews
```

## Development

```bash
npm test            # node --test, no dependencies to install
(cd e2e && npm ci && node run-all.mjs)   # end-to-end: the unpacked extension in real Chromium against a mocked claude.ai (needs Playwright's Chromium)
(cd e2e && node pages.mjs .. )          # Settings and Welcome at 6 widths in light and dark: errors, overflow, axe accessibility scan, functional checks
npm run store-zip   # release/<date>/headroom-<version>.zip, the file you upload to the Web Store
```

Bump `manifest.json`, `package.json` and `CHANGELOG.md` together. One dated release folder, one zip.

**Adding a feature people should notice?** Add one entry at the top of `AM.WHATS_NEW` in `src/core/whatsnew.js` (id, `since` = the version that adds it, a title, one plain line, the Settings page it lives on and, optionally, a selector to highlight). Everything else follows: after an update, Settings shows a dot and "New" tags (put `newTag('<id>')` on the card title), the details panel shows one line, the toolbar icon says NEW, and a minor update opens the What's new page in a background tab. A new fresh install shows none of it.

## Adding a provider

Create `src/adapters/<name>.js`:

```js
Headroom.register({
  id: 'example', name: 'Example', hosts: ['example.com'],
  init(ctx) {
    ctx.onResponse((d) => { /* d.url, d.status, d.body, d.reqBody */ });
    ctx.onRequest((d) => { /* d.url, d.method, d.body */ });
    ctx.report('real', [{ id: 'daily', label: 'Daily', used: 3, limit: 50, resetAt: Date.now() + 3600e3, source: 'real' }]);
  },
  refresh() {},
});
```

Then add it to `content_scripts` + `host_permissions` in `manifest.json` and to `AM.PROVIDERS` in `src/core/quotas.js`.

## Smoke-testing every site

`tools/site-smoke/` injects the extension's real scripts into a live page with an in-memory `chrome.*` stub, for checking that it mounts, picks the right adapter, hooks the network and finds the chat box and header selectors, without installing the extension. Run `node tools/site-smoke/build.mjs 8801`, serve the repo root with any static file server on port 8801 (for example `npx http-server -p 8801`), and open `http://localhost:8801/tools/site-smoke/loader.html?to=https://grok.com` in a browser (the bundle rides along in `window.name`; sites that isolate tabs, like ChatGPT, clear it and only the selector checks can run). Signed-out only: usage endpoints need a login. Last run 2026-10-27: see `docs/site-smoke-2026-10-27.md`.

## License

MIT
