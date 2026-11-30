// Paste this into the DevTools Console (F12) on the chat page where the pale strip beside the message box is visible, with the
// Headroom background ON, press Enter, then paste the result (it is copied to your clipboard) back to the developer.
// It records only the SHAPE of the page: tag names, id/class names, colours, sizes, positions, our own data-hr-* marks.
// It never reads page text, messages or inputs, and it sends nothing anywhere.
(() => {
  const vw = innerWidth, vh = innerHeight;
  const short = (v, n = 90) => String(v == null ? '' : v).slice(0, n);
  const rect = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
  const pseudo = (e, p) => { const s = getComputedStyle(e, p); return s.content !== 'none' && s.content !== 'normal' ? { bg: s.backgroundColor, img: short(s.backgroundImage), pos: s.position, size: s.width + ' x ' + s.height, shadow: short(s.boxShadow, 60) } : null; };
  const desc = (e) => {
    const cs = getComputedStyle(e);
    const o = {
      tag: e.tagName.toLowerCase(), id: e.id || undefined, cls: short(e.getAttribute('class'), 110), role: e.getAttribute('role') || undefined,
      live: e.getAttribute('aria-live') || undefined, hr: [...e.attributes].filter((a) => a.name.indexOf('data-hr-') === 0).map((a) => a.name).join(',') || undefined,
      rect: rect(e), bg: cs.backgroundColor, img: short(cs.backgroundImage), shadow: short(cs.boxShadow, 70),
      outline: cs.outlineStyle !== 'none' ? cs.outlineWidth + ' ' + cs.outlineColor : undefined, borderB: cs.borderBottomStyle !== 'none' ? cs.borderBottomWidth + ' ' + cs.borderBottomColor : undefined,
      radius: cs.borderTopLeftRadius, pos: cs.position, z: cs.zIndex, op: cs.opacity, pe: cs.pointerEvents,
      bf: cs.backdropFilter !== 'none' ? cs.backdropFilter : undefined, filter: cs.filter !== 'none' ? cs.filter : undefined,
      mask: (cs.maskImage && cs.maskImage !== 'none') || (cs.webkitMaskImage && cs.webkitMaskImage !== 'none') ? 'yes' : undefined,
      overflowY: cs.overflowY !== 'visible' ? cs.overflowY : undefined, contain: cs.contain !== 'none' ? cs.contain : undefined, isolation: cs.isolation !== 'auto' ? cs.isolation : undefined,
      before: pseudo(e, '::before') || undefined, after: pseudo(e, '::after') || undefined,
    };
    return o;
  };
  const out = {
    vw, vh, dpr: devicePixelRatio, scheme: matchMedia('(prefers-color-scheme: dark)').matches ? 'os-dark' : 'os-light',
    htmlClass: short(document.documentElement.className), htmlAttrs: [...document.documentElement.attributes].map((a) => a.name + '=' + short(a.value, 30)).slice(0, 12),
    htmlBg: getComputedStyle(document.documentElement).backgroundColor, bodyBg: getComputedStyle(document.body).backgroundColor, bodyClass: short(document.body.className),
    canvases: [...document.querySelectorAll('canvas[data-headroom]')].map((c) => ({ kind: c.dataset.headroom, z: c.style.zIndex, opacity: c.style.opacity, parent: c.parentElement && c.parentElement.tagName })),
    iframes: [...document.querySelectorAll('iframe')].map((f) => rect(f)),
    shadowHosts: [...document.querySelectorAll('*')].filter((e) => e.shadowRoot).map((e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '')).slice(0, 20),
    version: (document.querySelector('[data-headroom]:not(canvas):not(style)') ? 'bar present' : 'no bar'),
  };
  // the message box and its ancestor chain up to <html> (crossing shadow roots)
  const edit = document.querySelector('textarea, [contenteditable="true"], [contenteditable=""], [role=textbox]');
  out.edit = edit ? desc(edit) : null;
  const chain = [];
  for (let a = edit, i = 0; a && i < 18; i++) { chain.push(desc(a)); a = a.parentElement || (a.getRootNode && a.getRootNode().host) || null; }
  out.ancestorChain = chain;
  // everything whose box touches the pale area (left and right margins of the bottom 150 px), pointer-events:none included
  const xs = [50, 110, 180, vw - 180, vw - 110, vw - 50], ys = [vh - 140, vh - 100, vh - 60, vh - 20];
  const hit = (r) => xs.some((x) => ys.some((y) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom));
  const cands = [];
  for (const el of document.querySelectorAll('body *')) {
    const r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || !hit(r)) continue;
    cands.push(desc(el));
  }
  out.boxesOnTheStrip = cands.slice(-40);
  out.stacks = {};
  for (const [name, x, y] of [['left', 90, vh - 60], ['right', vw - 90, vh - 60], ['leftHigh', 90, vh - 110]]) {
    out.stacks[name] = document.elementsFromPoint(x, y).slice(0, 10).map((e) => e.tagName.toLowerCase() + '.' + short(e.getAttribute('class'), 50) + ' ' + (e.hasAttribute('data-hr-sky') ? '[sky]' : '') + (e.hasAttribute('data-hr-halo') ? '[halo]' : ''));
  }
  const text = JSON.stringify(out);
  try { copy(text); console.log('Copied ' + text.length + ' characters. Paste them back to the developer.'); } catch (e) { console.log(text); }
  return out;
})();
