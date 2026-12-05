# Ready for the next store update (2.2.0)

Everything below is prepared. Nothing here is live until it is pasted into the Chrome Web Store dashboard and the GitHub repo settings.

## Chrome Web Store
- **Package:** `npm run store-zip` -> `release/<date>/headroom-2.2.0.zip`
- **Screenshots (1280x800, `docs/store/assets/`):** `1-clear-day.png`, `2-sunset-details.png`, `3-aurora.png`, `4-usage-reactive.png`, `5-settings-backgrounds.png` (rebuild: `node tools/store-shots/shots.mjs`)
- **Promo tile / marquee:** `promo-tile-440x280.png`, `marquee-1400x560.png` (unchanged)
- **Description:** `docs/store/paste-ready.txt` (a new "A background that fits your mood" paragraph is added)
- **Short description:** still the one in `manifest.json` (weather only). To mention the new backgrounds, change it with the next package, e.g. "See your AI usage limit as a thin bar on the chat sites you use, with a live background behind the chat." (under 132 characters)

## GitHub "About" (repo Settings, the gear next to About)
- **Description:** A thin usage bar on Claude, ChatGPT, Gemini and more, plus fourteen live backgrounds, private stats and no account. Chrome extension.
- **Website:** https://chromewebstore.google.com/detail/headroom/omnaoikjfiodkffgjdkkepcgocnpdjcb
- **Topics:** chrome-extension, manifest-v3, ai, usage-limits, claude, chatgpt, gemini, weather, privacy, javascript
- README screenshots: `docs/screenshots/` (rebuild: `node tools/readme-shots/shots.mjs`)
