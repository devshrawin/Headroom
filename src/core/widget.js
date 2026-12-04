// The on-page meter: a thin bar along any of the four edges of the page (drag it to move it), isolated in a shadow root so site CSS can't
// touch it. Hover or focus shows the label; click opens the details panel.
// Look and tokens: the Headroom meter redesign (levels = glyph + colour + bar pattern, source tags = three shapes).
(() => {
  const AM = globalThis.Headroom;
  const SVG_NS = 'http://www.w3.org/2000/svg';

  // Dark tokens. The meter follows the PAGE's look (a light claude.ai on a dark-mode OS gets the light meter), and only
  // falls back to the OS setting when the page's look cannot be read.
  const DARK = `--hr-bg: #14121c; --hr-surf: #1e1b29; --hr-text: #eeebf7; --hr-muted: #aaa5c0; --hr-accent: #bba8ff;
        --hr-line: #34304a; --hr-edge: #6a6585; --hr-track: #2c283d; --hr-chip: #2c283d;
        --hr-ok: #4fd18b; --hr-close: #f5b544; --hr-crit: #ff7b7b; --hr-crit-2: #ffb3b3; --hr-empty: #ff9fc0; --hr-unk: #9a96b0;
        --hr-real-bg: #d9d0ff; --hr-real-fg: #14121c; --hr-ban-bg: #3a2a12; --hr-ban-fg: #ffd9a3; --hr-ban-line: #f5b544; --hr-prob-bg: #2a2216;
        --hr-shadow: 0 0 0 1px rgba(255,255,255,.06), 0 8px 22px -6px rgba(0,0,0,.65);`;
  const CSS = `
    :host { all: initial; }
    * { box-sizing: border-box; font-family: inherit; }
    .wrap { --hr-bg: #f7f6fc; --hr-surf: #ffffff; --hr-text: #1f1d2b; --hr-muted: #5c5873; --hr-accent: #5b3fbf;
      --hr-line: #d9d6e6; --hr-edge: #8e8aa3; --hr-track: #e8e5f2; --hr-chip: #efedf7;
      --hr-ok: #16794a; --hr-close: #a85a00; --hr-crit: #c42b2b; --hr-crit-2: #8f1d1d; --hr-empty: #7d1d3f; --hr-unk: #6b6880;
      --hr-real-bg: #3d3566; --hr-real-fg: #ffffff; --hr-ban-bg: #fff1dc; --hr-ban-fg: #7a3d00; --hr-ban-line: #a85a00; --hr-prob-bg: #fff6e8;
      --hr-shadow: 0 0 0 1px rgba(31,29,43,.04), 0 6px 18px -6px rgba(60,48,120,.30);
      --hr-font: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      --hr-bar-h: 6px; --hr-bar-h-hover: 10px;
      --hr-dur-fast: 120ms; --hr-dur-med: 200ms; --hr-dur-fill: 600ms; --hr-ease: cubic-bezier(.2,.8,.2,1);
      display: flex; flex-direction: column-reverse; align-items: flex-end; gap: 6px; color: var(--hr-text); font-family: var(--hr-font); }
    .wrap.tone-dark { ${DARK} }
    @media (prefers-color-scheme: dark) { .wrap:not(.tone-light):not(.tone-dark) { ${DARK} } }
    @media (prefers-reduced-motion: reduce) { .wrap { --hr-dur-fast: 0ms; --hr-dur-med: 0ms; --hr-dur-fill: 0ms; } }
    .lv-ok { color: var(--hr-ok); } .lv-close { color: var(--hr-close); } .lv-crit { color: var(--hr-crit); }
    .lv-empty { color: var(--hr-empty); } .lv-unk { color: var(--hr-unk); }
    .g { width: 12px; height: 12px; flex: none; display: block; }
    .glyph { display: inline-flex; flex: none; }

    /* The label chip and the bar */
    .pill { position: relative; display: inline-flex; align-items: center; gap: 7px; height: 28px; padding: 0 12px 0 10px; border-radius: 999px;
      background: var(--hr-surf); border: 1px solid var(--hr-line); box-shadow: var(--hr-shadow); color: var(--hr-text);
      font-size: 12.5px; font-weight: 600; line-height: 1; cursor: pointer; user-select: none; white-space: nowrap; }
    .pill:focus-visible, .btn:focus-visible { outline: 2px solid var(--hr-accent); outline-offset: 2px; }
    .info { display: inline-flex; align-items: center; gap: 7px; }
    .pct { font-variant-numeric: tabular-nums; font-weight: 700; }
    .sub { color: var(--hr-muted); font-weight: 500; }
    .sep { width: 1px; height: 14px; background: var(--hr-line); }
    .cache { display: inline-flex; align-items: center; gap: 3px; color: var(--hr-accent); font-weight: 600; }

    /* Source tags: three shapes, never colour alone */
    .tag { display: inline-flex; align-items: center; gap: 3px; height: 18px; padding: 0 6px; border-radius: 5px; font-size: 10.5px; font-weight: 700;
      letter-spacing: .02em; white-space: nowrap; }
    .t-real { background: var(--hr-real-bg); color: var(--hr-real-fg); }
    .t-est { border: 1px dashed var(--hr-edge); color: var(--hr-muted); }
    .t-ban { background: var(--hr-ban-bg); color: var(--hr-ban-fg); border: 1px solid var(--hr-ban-line); }

    /* The panel */
    .panel { width: 280px; background: var(--hr-surf); border: 1px solid var(--hr-line); border-radius: 14px; box-shadow: var(--hr-shadow);
      padding: 14px 14px 12px; font-size: 12.5px; line-height: 1.4; color: var(--hr-text); text-align: left; }
    .ph { display: flex; justify-content: space-between; align-items: center; margin: 0 0 10px; }
    .nm { font-size: 14px; font-weight: 700; }
    .phr { display: inline-flex; align-items: center; gap: 8px; }
    .xbtn { display: inline-flex; align-items: center; justify-content: center; width: 26px; height: 26px; padding: 0; margin: -3px -4px -3px 0; border-radius: 999px; border: 0;
      background: var(--hr-chip); color: var(--hr-muted); cursor: pointer; }
    .xbtn:hover { color: var(--hr-text); background: var(--hr-track); }
    .xbtn:focus-visible { outline: 2px solid var(--hr-accent); outline-offset: 2px; }
    .brand { font-size: 11.5px; font-weight: 700; color: var(--hr-accent); }
    .sec { font-size: 10.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--hr-muted); margin: 0 0 4px; }
    .kv { display: flex; justify-content: space-between; gap: 8px; margin: 2px 0; }
    .kv span:last-child { text-align: right; }
    .k { color: var(--hr-muted); white-space: nowrap; }
    .hint { color: var(--hr-muted); font-size: 11.5px; margin: 4px 0 0; }
    .rule { height: 1px; background: var(--hr-line); margin: 11px 0; }
    .empty { color: var(--hr-muted); }
    .row { margin: 0 0 11px; }
    .rt { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-weight: 600; }
    .v { display: inline-flex; align-items: center; gap: 5px; font-variant-numeric: tabular-nums; font-weight: 700; }
    .bar { position: relative; height: 6px; border-radius: 3px; background: var(--hr-track); margin: 6px 0 5px; overflow: hidden; }
    /* the notches (where the level changes: 75% and 90% by default, set from the notification thresholds) are gaps cut out of the bar, so the page behind shows through */
    .notched { -webkit-mask-image: linear-gradient(90deg, #000 calc(var(--hr-n1, 75%) - 1px), transparent calc(var(--hr-n1, 75%) - 1px), transparent calc(var(--hr-n1, 75%) + 1px), #000 calc(var(--hr-n1, 75%) + 1px), #000 calc(var(--hr-n2, 90%) - 1px), transparent calc(var(--hr-n2, 90%) - 1px), transparent calc(var(--hr-n2, 90%) + 1px), #000 calc(var(--hr-n2, 90%) + 1px));
      mask-image: linear-gradient(90deg, #000 calc(var(--hr-n1, 75%) - 1px), transparent calc(var(--hr-n1, 75%) - 1px), transparent calc(var(--hr-n1, 75%) + 1px), #000 calc(var(--hr-n1, 75%) + 1px), #000 calc(var(--hr-n2, 90%) - 1px), transparent calc(var(--hr-n2, 90%) - 1px), transparent calc(var(--hr-n2, 90%) + 1px), #000 calc(var(--hr-n2, 90%) + 1px)); }
    .fill { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 3px; transition: width var(--hr-dur-fill) var(--hr-ease); }
    .f-ok { background: var(--hr-ok); } .f-close { background: var(--hr-close); } .f-empty { background: var(--hr-empty); }
    .f-crit { background: repeating-linear-gradient(135deg, var(--hr-crit) 0 3px, var(--hr-crit-2) 3px 6px); }
    .f-unk { background: repeating-linear-gradient(90deg, var(--hr-unk) 0 8px, transparent 8px 16px); }
    .rm { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 11.5px; color: var(--hr-muted); }
    .btn { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; padding: 0 12px; border-radius: 999px; border: 1px solid var(--hr-edge);
      background: var(--hr-bg); color: var(--hr-text); font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
    .btn:hover { border-color: var(--hr-accent); }
    .foot { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
    .foot .btn { margin-left: auto; }
    .wn { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; margin: 10px 0 0; padding: 8px 10px; border-radius: 10px; background: var(--hr-chip); border: 1px solid var(--hr-line); font-size: 12.5px; line-height: 1.35; }
    .wn-t { flex: 1 1 100%; color: var(--hr-text); }
    .wn-go { min-height: 26px; padding: 0 10px; }
    .wn-x { margin-left: auto; width: 26px; height: 26px; border: 0; border-radius: 99px; background: transparent; color: var(--hr-muted); cursor: pointer; font: inherit; }
    .wn-x:hover { color: var(--hr-text); } .wn-x:focus-visible, .wn-go:focus-visible { outline: 2px solid var(--hr-accent); outline-offset: 2px; }
    .gear { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border-radius: 999px; border: 1px solid var(--hr-edge);
      background: transparent; color: var(--hr-muted); cursor: pointer; }
    .gear:hover { color: var(--hr-accent); border-color: var(--hr-accent); }
    .gear:focus-visible { outline: 2px solid var(--hr-accent); outline-offset: 2px; }
    .prob { border: 1px solid var(--hr-ban-line); background: var(--hr-prob-bg); border-radius: 10px; padding: 10px 12px; }
    .pt { display: flex; align-items: center; gap: 6px; font-weight: 700; margin: 0 0 2px; }
    .prob p { margin: 0 0 8px; color: var(--hr-muted); font-size: 11.5px; word-break: break-word; }
    .prob .btn { background: var(--hr-surf); }

    /* Bar style: a thin bar along any of the four edges (full width on top/bottom, full height on left/right); the label chip shows on hover or focus */
    .wrap.edge { width: 100%; gap: 0; }
    .wrap.edge .pbox { margin: 8px 12px; }
    .wrap.edge.top { flex-direction: column; } /* bar on top: the panel drops down from it */
    .wrap.edge .panel { max-height: calc(100vh - 56px); overflow-y: auto; }
    .pbox:empty { display: none; }
    /* Bar on the left or right edge: a thin vertical bar that fills upward, with the panel beside it */
    .wrap.edge.left, .wrap.edge.right { width: auto; height: 100vh; align-items: center; gap: 0; }
    .wrap.edge.left { flex-direction: row; } .wrap.edge.right { flex-direction: row-reverse; }
    .wrap.edge.left .pill.edge, .wrap.edge.right .pill.edge { flex: none; align-self: stretch; width: var(--hr-bar-h); height: auto; transition: width var(--hr-dur-fast); }
    .wrap.edge.left .pill.edge:hover, .wrap.edge.left .pill.edge:focus-visible,
    .wrap.edge.right .pill.edge:hover, .wrap.edge.right .pill.edge:focus-visible { width: var(--hr-bar-h-hover); height: auto; }
    .wrap.edge.left .pill.edge::after, .wrap.edge.right .pill.edge::after { top: 0; bottom: 0; width: var(--hr-bar-h); height: auto; } /* only as thick as the bar; it is thin, but it can still overlap a right-edge scrollbar, so Settings → Position lets you pick another edge */
    .wrap.edge.left .pill.edge::after { left: 0; right: auto; } .wrap.edge.right .pill.edge::after { right: 0; left: auto; }
    .wrap.edge.left .pill.edge:focus-visible { box-shadow: 2px 0 0 0 var(--hr-accent); }
    .wrap.edge.right .pill.edge:focus-visible { box-shadow: -2px 0 0 0 var(--hr-accent); }
    .wrap.edge.left .pill.edge .fill, .wrap.edge.right .pill.edge .fill { top: auto; bottom: 0; left: 0; right: 0; width: auto; }
    .wrap.edge.left .pill.edge .f-unk, .wrap.edge.right .pill.edge .f-unk { height: 100% !important; width: auto !important; top: 0; bottom: 0; left: 2px; right: 2px;
      background: repeating-linear-gradient(0deg, var(--hr-unk) 0 8px, transparent 8px 16px); }
    .wrap.edge.left .trk.notched, .wrap.edge.right .trk.notched { -webkit-mask-image: linear-gradient(0deg, #000 calc(var(--hr-n1, 75%) - 1px), transparent calc(var(--hr-n1, 75%) - 1px), transparent calc(var(--hr-n1, 75%) + 1px), #000 calc(var(--hr-n1, 75%) + 1px), #000 calc(var(--hr-n2, 90%) - 1px), transparent calc(var(--hr-n2, 90%) - 1px), transparent calc(var(--hr-n2, 90%) + 1px), #000 calc(var(--hr-n2, 90%) + 1px));
      mask-image: linear-gradient(0deg, #000 calc(var(--hr-n1, 75%) - 1px), transparent calc(var(--hr-n1, 75%) - 1px), transparent calc(var(--hr-n1, 75%) + 1px), #000 calc(var(--hr-n1, 75%) + 1px), #000 calc(var(--hr-n2, 90%) - 1px), transparent calc(var(--hr-n2, 90%) - 1px), transparent calc(var(--hr-n2, 90%) + 1px), #000 calc(var(--hr-n2, 90%) + 1px)); }
    .wrap.edge.left .pill.edge .info, .wrap.edge.right .pill.edge .info { top: 50%; bottom: auto; transform: translateY(-50%); margin: 0; }
    .wrap.edge.left .pill.edge .info { left: 100%; right: auto; margin-left: 10px; }
    .wrap.edge.right .pill.edge .info { right: 100%; left: auto; margin-right: 10px; }
    .wrap.edge.dragging .pill.edge { cursor: grabbing; }
    .pill.edge { align-self: stretch; display: block; width: 100%; height: var(--hr-bar-h); padding: 0; border: 0; border-radius: 0; background: transparent;
      box-shadow: none; cursor: pointer; overflow: visible; touch-action: none; transition: height var(--hr-dur-fast); }
    .pill.edge::after { content: ""; position: absolute; left: 0; right: 0; height: 12px; }
    .wrap.edge.bottom .pill.edge::after { bottom: 0; } .wrap.edge.top .pill.edge::after { top: 0; }
    .pill.edge:hover, .pill.edge:focus-visible { height: var(--hr-bar-h-hover); }
    .pill.edge:focus-visible { outline: 0; }
    .wrap.edge.bottom .pill.edge:focus-visible { box-shadow: 0 -2px 0 0 var(--hr-accent); }
    .wrap.edge.top .pill.edge:focus-visible { box-shadow: 0 2px 0 0 var(--hr-accent); }
    .trk { position: absolute; left: 0; right: 0; top: 0; bottom: 0; background: var(--hr-track); overflow: hidden; }
    .pill.edge .fill { border-radius: 0; }
    .pill.edge .f-unk { width: 100% !important; top: 2px; bottom: 2px; }
    .pill.edge .info { position: absolute; left: 50%; transform: translateX(-50%); height: 28px; padding: 0 12px 0 10px; border-radius: 999px; background: var(--hr-surf);
      border: 1px solid var(--hr-line); box-shadow: var(--hr-shadow); pointer-events: none; opacity: 0; transition: opacity var(--hr-dur-fast); }
    .wrap.edge.bottom .pill.edge .info { bottom: 100%; margin-bottom: 10px; }
    .wrap.edge.top .pill.edge .info { top: 100%; margin-top: 10px; }
    .pill.edge:hover .info, .pill.edge:focus-visible .info { opacity: 1; }
    .pill.edge[aria-expanded="true"] .info { opacity: 0; }
  `;

  let host = null;
  let root = null;
  let wrap = null;
  let panelBox = null;
  let pill = null;
  let info = null;
  let barMode = 'bottom'; // 'top' | 'bottom' | 'left' | 'right'
  let barFill = null;
  let barTrack = null;
  let styleEl = null;
  let lastSettings = {};
  let expanded = false;
  let last = { name: 'Headroom', meters: [], chat: null, problem: null };
  let ticker = null;

  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };

  // ---- glyphs (SVG built node by node; no innerHTML) ----
  const node = (tag, attrs) => {
    const n = document.createElementNS(SVG_NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };
  const svgOf = (cls, w, h, vb, kids) => {
    const s = node('svg', { viewBox: vb, 'aria-hidden': 'true' });
    if (cls) s.setAttribute('class', cls);
    if (w) { s.setAttribute('width', w); s.setAttribute('height', h); }
    kids.forEach((k) => s.append(k));
    return s;
  };
  const CUR = 'currentColor';
  const GLYPHS = {
    ok: () => [node('circle', { cx: 6, cy: 6, r: 5, fill: CUR })],
    close: () => [node('circle', { cx: 6, cy: 6, r: 4.6, fill: 'none', stroke: CUR, 'stroke-width': 1.6 }), node('path', { d: 'M6 1.4a4.6 4.6 0 0 1 0 9.2z', fill: CUR })],
    crit: () => [node('path', { d: 'M6 .8 11.4 10.6H.6z', fill: CUR })],
    empty: () => [node('rect', { x: 1.2, y: 1.2, width: 9.6, height: 9.6, rx: 1.6, fill: CUR })],
    unk: () => [node('circle', { cx: 6, cy: 6, r: 4.6, fill: 'none', stroke: CUR, 'stroke-width': 1.6, 'stroke-dasharray': '2.4 2' })],
    problem: () => [node('circle', { cx: 6, cy: 6, r: 4.8, fill: 'none', stroke: CUR, 'stroke-width': 1.5 }),
      node('path', { d: 'M6 3.3v3.4', stroke: CUR, 'stroke-width': 1.6, 'stroke-linecap': 'round' }), node('circle', { cx: 6, cy: 8.7, r: 0.9, fill: CUR })],
  };
  const glyph = (kind) => svgOf('g', null, null, '0 0 12 12', GLYPHS[kind]());
  const clock = () => svgOf(null, 11, 11, '0 0 12 12', [node('circle', { cx: 6, cy: 6, r: 4.8, fill: 'none', stroke: CUR, 'stroke-width': 1.4 }),
    node('path', { d: 'M6 3.4V6l1.8 1.2', fill: 'none', stroke: CUR, 'stroke-width': 1.4, 'stroke-linecap': 'round' })]);
  const tick = () => svgOf(null, 9, 9, '0 0 10 10', [node('path', { d: 'M1.5 5.2 4 7.6 8.6 2.6', fill: 'none', stroke: CUR, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })]);
  const flag = () => svgOf(null, 9, 9, '0 0 10 10', [node('path', { d: 'M2 1v8.4', stroke: CUR, 'stroke-width': 1.4, 'stroke-linecap': 'round' }), node('path', { d: 'M2.6 1.2h5.6L6.9 3.3l1.3 2.1H2.6z', fill: CUR })]);
  const gearIcon = () => svgOf(null, 16, 16, '0 0 24 24', [
    node('circle', { cx: 12, cy: 12, r: 3, fill: 'none', stroke: CUR, 'stroke-width': 1.8 }),
    node('path', { d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z', fill: 'none', stroke: CUR, 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })]);
  const closeIcon = () => svgOf(null, 14, 14, '0 0 24 24', [node('path', { d: 'M6 6l12 12M18 6 6 18', fill: 'none', stroke: CUR, 'stroke-width': 2.2, 'stroke-linecap': 'round' })]);
  const glyphBox = (kind, level) => {
    const b = el('span', 'glyph lv-' + (level || 'unk'));
    b.setAttribute('aria-hidden', 'true');
    b.append(glyph(kind));
    return b;
  };

  // usage levels: ok under 75, close 75-89, crit 90-99, empty 100 (or a banner hit), unk = no number
  const levelOf = (m, pct) => AM.usageLevel(m, pct, AM.levelBounds(lastSettings.thresholds));
  const LEVEL_WORDS = { ok: 'plenty left', close: 'getting close', crit: 'nearly out', empty: 'limit reached', unk: '' };
  const problemKind = (p) => (p && p.kind === 'signin' ? 'unk' : 'problem');

  const tagEl = (source) => {
    if (source === 'real') { const t = el('span', 'tag t-real'); t.append(tick(), 'real'); return t; }
    if (source === 'estimate') return el('span', 'tag t-est', '≈ estimate');
    if (source === 'banner') { const t = el('span', 'tag t-ban'); t.append(flag(), 'banner'); return t; }
    return null;
  };

  function mount() {
    if (host || !document.body) return;
    host = document.createElement('div');
    host.setAttribute('data-headroom', '');
    root = host.attachShadow({ mode: 'open' });
    const style = el('style');
    style.textContent = CSS + (AM.BAR_FX_CSS || '');
    styleEl = style;
    wrap = el('div', 'wrap edge');
    appliedColours = '';
    for (const t of ['pointermove', 'pointerdown', 'keydown', 'focusin', 'wheel', 'touchstart']) wrap.addEventListener(t, () => { if (expanded) armIdle(); }, { passive: true });
    panelBox = el('div', 'pbox');
    panelBox.addEventListener('pointerenter', () => { hovering = true; clearIdle(); });
    panelBox.addEventListener('pointerleave', () => { hovering = false; armIdle(); });
    pill = el('div', 'pill edge');
    pill.title = 'Headroom — click for details';
    pill.setAttribute('role', 'button');
    pill.tabIndex = 0;
    pill.setAttribute('aria-expanded', 'false');
    info = el('span', 'info');
    barFill = null;
    barTrack = null;
    barTrack = el('span', 'trk'); barFill = el('span', 'fill'); barTrack.append(barFill); pill.append(barTrack);
    pill.append(info);
    attachClick(pill);
    attachKeys(pill);
    attachDrag(pill);
    attachEscape(wrap);
    wrap.append(pill, panelBox);
    root.append(style, wrap);
    applyEdge(edgeOfStyle(lastSettings.meterStyle));
    document.documentElement.appendChild(host);
    ticker = AM.every(render, 30000);
  }

  const edgeOfStyle = (s) => { const m = /^bar-(bottom|left|right)$/.exec(s || ''); return m ? m[1] : 'top'; };
  const isVertical = () => barMode === 'left' || barMode === 'right';
  // Fixed to a screen edge, and hung off <html> (not <body>) so a page that shifts or transforms its body cannot offset the bar.
  function applyEdge(mode) {
    barMode = mode;
    const pos = { top: 'left:0;right:0;top:0;bottom:auto', bottom: 'left:0;right:0;bottom:0;top:auto', left: 'top:0;bottom:0;left:0;right:auto', right: 'top:0;bottom:0;right:0;left:auto' }[mode];
    host.style.cssText = `position:fixed;${pos};margin:0;padding:0;transform:none;z-index:2147483646;`;
    wrap.className = 'wrap edge ' + mode + (dragging ? ' dragging' : '') + (tone ? ' tone-' + tone : '');
  }

  // The details panel closes by itself after 10 seconds without any use (Settings > Meter > "Close the panel by itself"). Any pointer
  // movement, click, key press, focus or scroll on the widget counts as use, and so does resting the pointer over the panel.
  let idleT = 0, hovering = false;
  const clearIdle = () => { if (idleT) { clearTimeout(idleT); idleT = 0; } };
  function armIdle() {
    clearIdle();
    if (!expanded || hovering || AM.dead || lastSettings.panelAutoClose === false) return;
    idleT = setTimeout(() => { idleT = 0; if (expanded && !hovering && !dragging) { expanded = false; render(); } }, AM.PANEL_IDLE_MS || 10000);
  }

  // Custom level colours (Settings > Appearance > Bar colours): set on the wrap, so the bar, the glyphs and the panel all follow them.
  // The shape of each level stays (dot, half dot, triangle, square), so the colour is never the only signal.
  const BAR_VARS = { ok: '--hr-ok', close: '--hr-close', crit: '--hr-crit', empty: '--hr-empty' };
  const darker = (hex, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');
  let appliedColours = '';
  function applyBarColours() {
    if (!wrap) return;
    const c = AM.cleanBarColours ? AM.cleanBarColours(lastSettings.barColours) : {};
    const sig = JSON.stringify(c);
    // where the levels change (the notches on the bar) follows the notification thresholds
    const lb = AM.levelBounds(lastSettings.thresholds);
    wrap.style.setProperty('--hr-n1', lb.close + '%'); wrap.style.setProperty('--hr-n2', lb.crit + '%');
    if (sig === appliedColours) return;
    appliedColours = sig;
    for (const k of Object.keys(BAR_VARS)) { if (c[k]) wrap.style.setProperty(BAR_VARS[k], c[k]); else wrap.style.removeProperty(BAR_VARS[k]); }
    if (c.crit) wrap.style.setProperty('--hr-crit-2', darker(c.crit, .62)); else wrap.style.removeProperty('--hr-crit-2'); // the second stripe of the "nearly out" pattern
  }

  // Bar effect (Settings > Meter > Bar effect): the wrapper says which one, and --hr-k shortens every animation as the usage level rises.
  const FX_K = { ok: 1, close: .8, crit: .6, empty: .45 };
  function applyBarEffect(level) {
    if (!wrap) return;
    const fx = AM.BAR_EFFECTS && AM.BAR_EFFECTS.includes(lastSettings.barEffect) ? lastSettings.barEffect : 'none';
    if (fx !== 'none') wrap.setAttribute('data-fx', fx); else wrap.removeAttribute('data-fx');
    wrap.style.setProperty('--hr-k', String(FX_K[level] || 1));
    if (fx === 'heartbeat' && typeof getComputedStyle === 'function') { // each level's own colour decides which way its beat goes (see AM.beatFilter)
      const cs = getComputedStyle(wrap);
      for (const k of Object.keys(BAR_VARS)) wrap.style.setProperty('--hr-bf-' + k, AM.beatFilter(cs.getPropertyValue(BAR_VARS[k])));
    }
  }

  // The page's look ('light' | 'dark' | null when unknown), re-read on every render: sites switch themes, and the
  // weather sky can flip a light page dark at night.
  let tone = null;
  function applyTone() {
    const t = AM.pageTone ? AM.pageTone() : null;
    if (t === tone || !wrap) return;
    tone = t;
    wrap.classList.remove('tone-light', 'tone-dark');
    if (t) wrap.classList.add('tone-' + t);
  }

  // Drag the bar to any screen edge: it snaps to the nearest one while you drag, and the choice is saved.
  let dragging = false, dragMoved = false, pendingStyle = null;
  const nearestEdge = (x, y) => {
    const d = { left: x, right: window.innerWidth - x, top: y, bottom: window.innerHeight - y };
    return Object.keys(d).reduce((a, b) => (d[b] < d[a] ? b : a));
  };
  function attachDrag(target) {
    target.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const sx = e.clientX, sy = e.clientY;
      try { target.setPointerCapture(e.pointerId); } catch {}
      let ended = false;
      const move = (m) => {
        if (m.pointerId !== e.pointerId) return;
        if (!host) { up(); return; } // the widget was removed mid-drag
        if (m.buttons === 0) { up(); return; } // the button was released somewhere we never heard about
        if (!dragging) {
          if (Math.hypot(m.clientX - sx, m.clientY - sy) < 8) return;
          dragging = true; dragMoved = true; expanded = false;
          applyEdge(barMode); render();
        }
        m.preventDefault();
        const edge = nearestEdge(m.clientX, m.clientY);
        if (edge !== barMode) { applyEdge(edge); render(); }
      };
      const up = () => {
        if (ended) return;
        ended = true;
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
        target.removeEventListener('lostpointercapture', up);
        try { target.releasePointerCapture(e.pointerId); } catch {}
        if (!dragging) return;
        dragging = false;
        if (host) applyEdge(barMode);
        const s = 'bar-' + barMode;
        lastSettings = { ...lastSettings, meterStyle: s };
        pendingStyle = { style: s, until: Date.now() + 3000 }; // until the saved setting comes back, older settings must not snap the bar back
        if (AM.setSetting) Promise.resolve(AM.setSetting('meterStyle', s)).catch(() => {});
        setTimeout(() => { dragMoved = false; }, 0); // the click that follows a drag must not open the panel
      };
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', up, true);
      window.addEventListener('pointercancel', up, true);
      target.addEventListener('lostpointercapture', up);
    });
  }

  function unmount() {
    clearIdle(); hovering = false;
    if (host) host.remove();
    host = root = wrap = panelBox = pill = info = barFill = barTrack = null;
    clearInterval(ticker);
  }

  function attachClick(target) {
    target.addEventListener('click', () => { if (dragMoved) return; expanded = !expanded; render(); });
  }

  function attachKeys(target) {
    target.addEventListener('keydown', (e) => {
      if (e.target !== target) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        expanded = !expanded;
        render();
      }
    });
  }

  // Escape closes the panel from anywhere inside it (the gear, the weather button), and puts focus back on the bar.
  function attachEscape(target) {
    target.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !expanded) return;
      e.preventDefault();
      if (e.stopPropagation) e.stopPropagation(); // the site's own Escape handler must not also fire
      expanded = false;
      render();
      try { if (pill) pill.focus(); } catch {}
    });
  }

  function cacheState(chat, now) {
    const left = chat.cachedUntil ? chat.cachedUntil - now : null;
    if (left == null) return { cls: 'off', dur: '', long: 'Not cached' };
    if (left <= 0) return { cls: 'off', dur: '', long: 'Expired — next message re-reads the whole chat' };
    const d = AM.formatDuration(left);
    return { cls: left < 10 * 60e3 ? 'soon' : 'on', dur: d, long: `Cached for ${d}` };
  }
  // Only Claude has a cache model; other sites leave cachedUntil undefined.
  const hasCache = (chat) => chat && chat.cachedUntil !== undefined;
  const cacheChip = (text) => {
    const c = el('span', 'cache');
    c.append(clock(), text);
    return c;
  };

  function chatSection(chat, now) {
    const box = el('div', 'chat');
    box.append(el('p', 'sec', 'This chat'));
    const line = (k, v) => {
      const r = el('div', 'kv');
      r.append(el('span', 'k', k), typeof v === 'string' ? el('span', null, v) : v);
      box.append(r);
    };
    line('Length', `≈ ${chat.tokens.toLocaleString()} tokens · ${chat.messages} ${chat.messages === 1 ? 'msg' : 'msgs'}`);
    let cachedNow = false;
    if (hasCache(chat)) {
      const c = cacheState(chat, now);
      cachedNow = c.cls !== 'off';
      line('Cache', cachedNow ? cacheChip(c.long) : el('span', 'k', c.long));
    }
    // with a known cache window, the cost follows the clock: the newest reply while cached, the whole chat after
    const next = hasCache(chat) && chat.cachedCost != null && chat.cachedUntil ? (cachedNow ? chat.cachedCost : chat.tokens) : chat.nextCost;
    if (next != null) line('Next message', `≈ ${next.toLocaleString()} tokens${cachedNow ? ' (rest cached)' : ''}`);
    if (chat.note) box.append(el('p', 'hint', chat.note));
    box.append(el('div', 'rule'));
    return box;
  }

  function problemBox(p) {
    const d = AM.describeProblem(p);
    const box = el('div', 'prob');
    box.setAttribute('role', 'status');
    const title = el('p', 'pt');
    title.append(glyphBox(problemKind(p)), d.title);
    box.append(title, el('p', null, d.detail));
    if (AM.copyDiagnostics) {
      const btn = el('button', 'btn', 'Copy debug log');
      btn.type = 'button';
      btn.title = 'Copies what Headroom saw on this page (request addresses and shapes, never message text)';
      btn.setAttribute('aria-live', 'polite');
      btn.addEventListener('click', async () => {
        const ok = await AM.copyDiagnostics();
        btn.textContent = ok ? 'Copied ✓' : 'Copy failed';
        setTimeout(() => { btn.textContent = 'Copy debug log'; }, 2000);
      });
      box.append(btn);
    }
    return box;
  }

  function limitRow(m, now) {
    const pct = AM.pctOf(m);
    const level = levelOf(m, pct);
    const value = AM.meterValue(m);
    const row = el('div', 'row');
    const rt = el('div', 'rt');
    const v = el('span', pct != null ? 'v lv-' + level : 'v');
    if (pct != null) v.append(glyph(level), Math.round(pct) + '%');
    else v.textContent = value;
    rt.append(el('span', null, m.label), v);
    row.append(rt);
    const reset = AM.resetText(m, now, lastSettings.resetFormat);
    if (pct != null) {
      const bar = el('div', level === 'empty' ? 'bar' : 'bar notched');
      bar.setAttribute('role', 'progressbar');
      bar.setAttribute('aria-label', m.label);
      bar.setAttribute('aria-valuemin', '0');
      bar.setAttribute('aria-valuemax', '100');
      bar.setAttribute('aria-valuenow', String(Math.round(pct)));
      bar.setAttribute('aria-valuetext', value + (reset ? ', ' + reset : ''));
      const fill = el('i', 'fill f-' + level);
      fill.style.width = pct + '%';
      bar.append(fill);
      row.append(bar);
    }
    // "3 / 160" style counts stay visible when the headline is a percentage
    const lead = pct != null && !/%$/.test(value) ? value : '';
    const rm = el('div', 'rm');
    rm.style.marginTop = pct != null ? '' : '4px';
    rm.append(el('span', null, [lead, reset].filter(Boolean).join(' · ')));
    const tag = tagEl(m.source);
    if (tag) rm.append(tag);
    row.append(rm);
    return row;
  }

  function renderPanel(meters, now) {
    panelBox.textContent = '';
    if (!expanded) { clearIdle(); hovering = false; return; }
    const panel = el('div', 'panel');
    panel.setAttribute('role', 'region');
    panel.setAttribute('aria-label', last.name + ' usage details');
    const h = el('div', 'ph');
    h.setAttribute('role', 'heading');
    h.setAttribute('aria-level', '2');
    const right = el('span', 'phr');
    const x = el('button', 'xbtn');
    x.type = 'button';
    x.title = 'Close';
    x.setAttribute('aria-label', 'Close details');
    x.append(closeIcon());
    x.addEventListener('click', () => { expanded = false; render(); try { if (pill) pill.focus(); } catch {} });
    right.append(el('span', 'brand', 'Headroom'), x);
    h.append(el('span', 'nm', last.name), right);
    panel.append(h);
    if (last.chat) panel.append(chatSection(last.chat, now));
    if (last.problem) panel.append(problemBox(last.problem));
    else if (!meters.length) panel.append(el('div', 'empty', 'No usage data yet. Send a message or open usage settings.'));
    for (const m of meters) panel.append(limitRow(m, now));
    // One click to turn the weather background off (or back on), without a trip to Settings.
    panel.append(el('div', 'rule'));
    const wn = AM.whatsNewState;
    if (wn && Array.isArray(wn.pending) && wn.pending.length && !wn.panelDismissed) {
      const note = el('div', 'wn');
      note.setAttribute('role', 'status');
      const tx = el('span', 'wn-t');
      tx.append(el('b', null, 'New in Headroom: '), (wn.titles && wn.titles.length ? wn.titles.join(', ') : wn.pending.length + ' new') + '.');
      const go = el('button', 'btn sm wn-go', "See what's new");
      go.type = 'button';
      go.addEventListener('click', () => { try { chrome.runtime.sendMessage({ type: 'headroom:openSettings', page: 'new' }); } catch {} });
      const x = el('button', 'wn-x', '\u2715');
      x.type = 'button';
      x.title = 'Dismiss'; x.setAttribute('aria-label', "Dismiss what's new");
      x.addEventListener('click', () => { try { AM.storage.set({ whatsnew: { ...wn, panelDismissed: true } }); } catch {} });
      note.append(tx, go, x);
      panel.append(note);
    }
    const foot = el('div', 'foot');
    const gear = el('button', 'gear');
    gear.type = 'button';
    gear.title = 'Open Headroom settings';
    gear.setAttribute('aria-label', 'Open Headroom settings');
    gear.append(gearIcon());
    gear.addEventListener('click', () => { try { chrome.runtime.sendMessage({ type: 'headroom:openSettings' }); } catch {} });
    foot.append(gear);
    if (AM.setSetting && lastSettings.weatherPlace) {
      const on = lastSettings.weather !== false;
      const wb = el('button', 'btn weather-btn', on ? 'Turn off weather' : 'Turn on weather');
      wb.type = 'button';
      wb.title = on ? 'Hide the weather background on the page' : 'Show the weather background on the page';
      wb.addEventListener('click', () => AM.setSetting('weather', !on));
      foot.append(wb);
    }
    else if (AM.setSetting && lastSettings.weather !== false && (lastSettings.weatherStyle || 'sky') === 'sky' && !lastSettings.weatherForce) {
      // the weather sky is on but has no place, so it shows nothing: say so, and take the person to Settings
      const pb = el('button', 'btn place-btn', 'Choose your place');
      pb.type = 'button';
      pb.title = 'The weather background needs to know where you are. Opens Settings.';
      pb.addEventListener('click', () => { try { chrome.runtime.sendMessage({ type: 'headroom:openSettings' }); } catch {} });
      foot.append(pb);
    }
    panel.append(foot);
    panelBox.append(panel);
    if (!idleT && !hovering) armIdle(); // (a data refresh re-renders the panel: it must not restart the countdown)
  }

  const lowerFirst = (s) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

  function render() {
    if (!root) return;
    applyTone();
    applyBarColours();
    const meters = AM.sortMeters(last.meters);
    const now = Date.now();
    const top = AM.primaryMeter(meters);
    const topPct = top ? AM.pctOf(top) : null;
    const level = top ? levelOf(top, topPct) : 'unk';
    applyBarEffect(level);
    const desc = last.problem ? AM.describeProblem(last.problem) : null;
    renderPanel(meters, now);

    // spoken summary
    pill.setAttribute('aria-expanded', String(expanded));
    {
      let say;
      if (!top) say = desc ? lowerFirst(desc.title) : 'no usage data yet';
      else {
        say = topPct != null ? Math.round(topPct) + '% used' + (LEVEL_WORDS[level] ? ', ' + LEVEL_WORDS[level] : '') : AM.meterValue(top);
        const left = top.resetAt ? AM.resetWhen(top.resetAt, now, lastSettings.resetFormat) : '';
        if (left) say += ', resets ' + left;
        if (desc) say += '. ' + desc.title;
      }
      const act = expanded ? 'Close details.' : 'Open details.';
      pill.setAttribute('aria-label', `Headroom: ${last.name} ${say}. ${act}`);
    }

    // the bar itself
    if (barFill) {
      const unk = topPct == null;
      barFill.className = 'fill f-' + (unk ? 'unk' : level);
      const amount = (unk ? 100 : topPct) + '%';
      if (isVertical()) { barFill.style.height = amount; barFill.style.width = ''; } else { barFill.style.width = amount; barFill.style.height = ''; }
      barTrack.className = !unk && level !== 'empty' ? 'trk notched' : 'trk';
    }

    // pill content / bar label chip
    info.textContent = '';
    const gKind = !top ? (desc ? problemKind(last.problem) : 'unk') : level === 'unk' ? 'unk' : level;
    info.append(glyphBox(gKind, level));
    info.append(el('span', null, last.name));
    if (!top) {
      info.append(el('span', 'sub', desc ? desc.pill : 'no data yet'));
    } else if (topPct != null) {
      info.append(el('span', 'pct lv-' + level, Math.round(topPct) + '%'));
    } else {
      info.append(el('span', 'pct', AM.meterValue(top)));
    }
    if (top && topPct != null) {
      const rt = top.resetAt ? AM.resetWhen(top.resetAt, now, lastSettings.resetFormat) : '';
      if (rt) info.append(el('span', 'sub', '· resets ' + rt));
    }
    if (desc && top) {
      const flagBox = glyphBox('problem', 'unk');
      flagBox.title = desc.title;
      info.append(flagBox);
    }
    if (!top && desc) info.lastChild.textContent = lowerFirst(desc.title);
    const tag = top && topPct != null ? tagEl(top.source) : null;
    if (tag) info.append(tag);
  }

  let waitingBody = false;
  // the OS theme can change while the page keeps its own: follow it when the page's look is unknown
  try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { tone = undefined; render(); }); } catch {}
  AM.widget = {
    destroy: unmount,
    retone() { render(); },
    update(name, meters, settings, chat, problem) {
      if (AM.dead) return;
      last = { name, meters, chat: chat || null, problem: problem || null };
      if (pendingStyle && (settings.meterStyle === pendingStyle.style || Date.now() > pendingStyle.until)) pendingStyle = null;
      if (pendingStyle) settings = { ...settings, meterStyle: pendingStyle.style };
      lastSettings = settings; // before the "off" check, so a pending DOMContentLoaded mount sees the meter was switched off
      if (!settings.widget) return unmount();
      if (host && !dragging && edgeOfStyle(settings.meterStyle) !== barMode) { applyEdge(edgeOfStyle(settings.meterStyle)); expanded = false; }
      if (!host) {
        if (!document.body) {
          // one listener, however many updates arrive before the body exists; it mounts with the latest state
          if (!waitingBody) {
            waitingBody = true;
            document.addEventListener('DOMContentLoaded', () => { waitingBody = false; AM.widget.update(last.name, last.meters, lastSettings, last.chat, last.problem); }, { once: true });
          }
          return;
        }
        mount();
      } else if (!host.isConnected && document.body) {
        document.documentElement.appendChild(host);
      }
      render();
    },
  };
})();
