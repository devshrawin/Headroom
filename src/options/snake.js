// A small game on the "When you use AI" heatmap in Settings > Stats for nerds: the snake eats the busy cells (the dark ones), picks up gifts
// that turn up now and then, and goes out with a bang. The rules are plain functions (create, turn, step), so they can be tested on their own;
// mount() draws them on the real heatmap cells.
(() => {
  const AM = globalThis.Headroom || (globalThis.Headroom = {});
  const DIRS = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
  const OPPOSITE = { up: 'down', down: 'up', left: 'right', right: 'left' };

  // gifts: they appear on an empty cell, wait a while (blinking at the end), and do something good when the head reaches them
  const GIFTS = {
    star: { icon: '⭐', say: 'Star! 25 bonus points.' },
    diamond: { icon: '💎', say: 'Diamond! Double points for the next 12 moves.' },
    freeze: { icon: '❄️', say: 'Snowflake! Slow motion for 12 moves.' },
    ghost: { icon: '👻', say: 'Ghost! You can pass through yourself for 10 moves.' },
    scissors: { icon: '✂️', say: 'Scissors! The snake is half as long.' },
  };
  const GIFT_ODDS = [['star', 30], ['diamond', 20], ['freeze', 20], ['ghost', 15], ['scissors', 15]];
  const GIFT_TTL = 28, FX_STEPS = { diamond: 12, freeze: 12, ghost: 10 };

  // matrix: rows of message counts. A cell with a count is food worth that many points; the snake starts in the middle row, heading right.
  // rng is injectable so the gifts can be tested.
  const create = (matrix, rng = Math.random) => {
    const rows = matrix.length, cols = matrix[0].length;
    const food = matrix.map((r) => r.map((v) => (v > 0 ? v : 0)));
    const total = food.reduce((a, r) => a + r.filter((v) => v > 0).length, 0);
    const r0 = Math.floor(rows / 2);
    return {
      rows, cols, food, total, rng, snake: [{ r: r0, c: 2 }, { r: r0, c: 1 }, { r: r0, c: 0 }], dir: 'right', lastDir: 'right',
      score: 0, eaten: 0, alive: true, won: false, steps: 0,
      gift: null, spawnIn: 7 + Math.floor(rng() * 6), fx: { x2: 0, slow: 0, ghost: 0 }, event: null,
    };
  };
  // a turn is queued for the next step; turning straight back into yourself is ignored
  const turn = (s, d) => { if (DIRS[d] && d !== OPPOSITE[s.lastDir]) s.dir = d; return s; };

  const pickKind = (rng) => { let x = rng() * 100; for (const [k, w] of GIFT_ODDS) { if (x < w) return k; x -= w; } return 'star'; };
  const spawnGift = (s) => {
    const taken = new Set(s.snake.map((p) => p.r * s.cols + p.c)), free = [];
    for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) if (s.food[r][c] === 0 && !taken.has(r * s.cols + c)) free.push([r, c]);
    if (!free.length) return;
    const [r, c] = free[Math.floor(s.rng() * free.length)];
    s.gift = { r, c, kind: pickKind(s.rng), ttl: GIFT_TTL };
  };
  const applyGift = (s, kind) => {
    if (kind === 'star') s.score += 25;
    else if (kind === 'diamond') s.fx.x2 = FX_STEPS.diamond;
    else if (kind === 'freeze') s.fx.slow = FX_STEPS.freeze;
    else if (kind === 'ghost') s.fx.ghost = FX_STEPS.ghost;
    else if (kind === 'scissors') s.snake.length = Math.max(3, Math.min(s.snake.length, Math.ceil(s.snake.length / 2)));
  };

  // one move: the edges wrap round, running into yourself ends the game (unless you are a ghost), eating a cell scores it and grows the
  // snake by one, and gifts come and go. s.event says what just happened, for the screen.
  const step = (s) => {
    if (!s.alive || s.won) return s;
    s.event = null;
    s.lastDir = s.dir;
    const [dr, dc] = DIRS[s.dir], h = s.snake[0];
    const nr = (h.r + dr + s.rows) % s.rows, nc = (h.c + dc + s.cols) % s.cols;
    const ate = s.food[nr][nc] > 0;
    const body = ate ? s.snake : s.snake.slice(0, -1); // the tail moves out of the way unless the snake is growing
    if (!s.fx.ghost && body.some((p) => p.r === nr && p.c === nc)) { s.alive = false; s.event = { type: 'dead' }; return s; }
    for (const k of Object.keys(s.fx)) if (s.fx[k] > 0) s.fx[k]--;
    s.snake.unshift({ r: nr, c: nc });
    if (ate) { s.score += s.food[nr][nc] * (s.fx.x2 > 0 ? 2 : 1); s.food[nr][nc] = 0; s.eaten++; } else s.snake.pop();
    s.steps++;
    if (s.gift && s.gift.r === nr && s.gift.c === nc) { const kind = s.gift.kind; s.gift = null; applyGift(s, kind); s.event = { type: 'gift', kind }; s.spawnIn = 8 + Math.floor(s.rng() * 8); }
    else if (s.gift) { if (--s.gift.ttl <= 0) { s.gift = null; s.spawnIn = 8 + Math.floor(s.rng() * 8); } }
    else if (--s.spawnIn <= 0) { spawnGift(s); s.spawnIn = 8 + Math.floor(s.rng() * 8); }
    if (s.eaten >= s.total) s.won = true;
    return s;
  };
  const delay = (s) => { const base = Math.max(70, 170 - s.eaten * 3); return s.fx.slow > 0 ? Math.round(base * 1.7) : base; }; // it speeds up as it eats

  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', W: 'up', s: 'down', S: 'down', a: 'left', A: 'left', d: 'right', D: 'right' };
  const bestKey = 'headroom.snake.best';
  const getBest = () => { try { return Number(localStorage.getItem(bestKey)) || 0; } catch { return 0; } };
  const setBest = (n) => { try { localStorage.setItem(bestKey, String(n)); } catch { /* a remembered score is a nicety */ } };

  // root: the .heat element holding the real heatmap rows; ui: { score, best, live, fx } elements; onEnd: called after stop().
  const mount = (root, matrix, ui = {}, onEnd = () => {}) => {
    const rows = [...root.querySelectorAll('.hm-r:not(.hm-h)')];
    const cells = rows.map((r) => [...r.querySelectorAll('.hm-c')]);
    if (cells.length !== matrix.length || cells.some((r) => r.length !== matrix[0].length)) return null;
    const base = cells.map((r) => r.map((c) => ({ cls: c.className, style: c.getAttribute('style') || '' })));
    const reduced = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    let s = create(matrix), timer = 0, paused = false, dying = false, over = false, destroyed = false, best = getBest(), tx = 0, ty = 0, overlay = null;
    const anim = new Set();
    const later = (fn, ms) => { const t = setTimeout(() => { anim.delete(t); fn(); }, ms); anim.add(t); return t; };
    const clearAnim = () => { for (const t of anim) clearTimeout(t); anim.clear(); };
    const say = (t) => { if (ui.live) ui.live.textContent = t; };
    const fxText = () => [s.fx.x2 > 0 && GIFTS.diamond.icon + ' ×2 (' + s.fx.x2 + ')', s.fx.slow > 0 && GIFTS.freeze.icon + ' slow (' + s.fx.slow + ')', s.fx.ghost > 0 && GIFTS.ghost.icon + ' ghost (' + s.fx.ghost + ')'].filter(Boolean).join('   ');
    const hud = () => { if (ui.score) ui.score.textContent = 'Score ' + s.score + ' · length ' + s.snake.length; if (ui.best) ui.best.textContent = 'Best ' + best; if (ui.fx) ui.fx.textContent = fxText(); };
    // the board: every cell as it should look, then the gift, then the snake (a list of cells, so a dying snake can be drawn shrinking)
    const draw = (snake = s.snake, mode = '') => {
      for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) {
        const el = cells[r][c], b = base[r][c];
        el.className = b.cls; if (b.style) el.setAttribute('style', b.style); else el.removeAttribute('style');
        el.removeAttribute('data-gift');
        if (matrix[r][c] > 0 && s.food[r][c] === 0) { el.className = 'hm-c z sn-eaten'; el.removeAttribute('style'); }
      }
      if (s.gift) { const el = cells[s.gift.r][s.gift.c]; el.removeAttribute('style'); el.className = 'hm-c sn-gift' + (s.gift.ttl <= 6 ? ' sn-blink' : ''); el.setAttribute('data-gift', GIFTS[s.gift.kind].icon); }
      snake.forEach((p, i) => { const el = cells[p.r][p.c]; el.removeAttribute('style'); el.removeAttribute('data-gift'); el.className = 'hm-c ' + (i === 0 ? 'sn-h' : 'sn-b') + (s.fx.ghost > 0 ? ' sn-ghost' : '') + (mode === 'dead' ? ' sn-dead' : ''); });
      hud();
    };
    const showOverlay = (title, detail, cls) => {
      overlay = document.createElement('div');
      overlay.className = 'sn-over ' + cls; overlay.setAttribute('aria-hidden', 'true');
      overlay.innerHTML = '<b></b><span></span><em></em>';
      overlay.children[0].textContent = title; overlay.children[1].textContent = detail; overlay.children[2].textContent = 'Enter to play again · Esc to close';
      root.appendChild(overlay);
    };
    const hideOverlay = () => { if (overlay) { overlay.remove(); overlay = null; } };
    const finish = (won) => {
      over = true; dying = false;
      showOverlay(won ? 'You cleared every busy hour!' : 'Game over', 'Score ' + s.score + (s.score >= best && s.score > 0 ? ' · new best!' : ' · best ' + best), won ? 'win' : 'lose');
      say((won ? 'You ate every busy hour. ' : 'Game over. ') + 'Score ' + s.score + '. Press Enter to play again, or Escape to stop.');
    };
    // dying: the board shakes, the snake flashes red, then falls away from the tail to the head
    const die = () => {
      dying = true; clearTimeout(timer); timer = 0;
      if (s.score > best) { best = s.score; setBest(best); }
      hud();
      if (reduced) { draw(s.snake, 'dead'); later(() => { draw([]); finish(false); }, 350); return; }
      root.classList.add('sn-shake'); later(() => root.classList.remove('sn-shake'), 520);
      let n = 0;
      const flash = () => { draw(s.snake, n % 2 === 0 ? 'dead' : ''); if (++n < 6) later(flash, 110); else fall(s.snake.slice()); };
      const fall = (rest) => { if (!rest.length) return finish(false); rest.pop(); draw(rest, 'dead'); later(() => fall(rest), 55); };
      flash();
    };
    // winning: a wave of gold runs across the board
    const celebrate = () => {
      dying = true; clearTimeout(timer); timer = 0;
      if (s.score > best) { best = s.score; setBest(best); }
      draw(s.snake);
      if (reduced) return later(() => finish(true), 300);
      for (let c = 0; c < s.cols; c++) later(() => { for (let r = 0; r < s.rows; r++) { cells[r][c].classList.add('sn-party'); } }, c * 45);
      later(() => finish(true), s.cols * 45 + 500);
    };
    const tick = () => {
      if (destroyed) return;
      step(s);
      if (!s.alive) return die();
      draw();
      if (s.event && s.event.type === 'gift') { say(GIFTS[s.event.kind].say); const hd = cells[s.snake[0].r][s.snake[0].c]; hd.classList.add('sn-pop'); }
      if (s.won) return celebrate();
      timer = setTimeout(tick, delay(s));
    };
    const run = () => { if (!timer && !over && !dying && !paused && !destroyed) timer = setTimeout(tick, delay(s)); };
    const pause = (on) => { paused = on; if (on) { clearTimeout(timer); timer = 0; say('Paused. Press Space to continue.'); } else { say(''); run(); } };
    const restart = () => { clearTimeout(timer); timer = 0; clearAnim(); hideOverlay(); root.classList.remove('sn-shake'); s = create(matrix); over = false; dying = false; paused = false; say('Go.'); draw(); run(); };
    const stop = () => { if (destroyed) return; destroy(); onEnd(); };
    const onKey = (e) => {
      if (destroyed || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target && e.target.tagName) || '';
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(tag)) return;
      if (e.key === 'Escape') { e.preventDefault(); return stop(); }
      if (dying) return;
      if (over) { if (e.key === 'Enter') { e.preventDefault(); restart(); } return; }
      const d = KEYS[e.key];
      if (d) { e.preventDefault(); if (paused) pause(false); turn(s, d); return; }
      if (e.key === ' ' && !/^(BUTTON|A)$/.test(tag)) { e.preventDefault(); pause(!paused); }
    };
    const onHide = () => { if (!destroyed && !over && !dying && !paused) pause(true); };
    const onVis = () => { if (document.hidden) onHide(); };
    const onTouchStart = (e) => { const t = e.touches[0]; tx = t.clientX; ty = t.clientY; };
    const onTouchEnd = (e) => {
      if (dying) return;
      const t = e.changedTouches[0], dx = t.clientX - tx, dy = t.clientY - ty;
      if (over && Math.max(Math.abs(dx), Math.abs(dy)) < 24) return restart();
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      if (paused) pause(false);
      turn(s, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    };
    function destroy() {
      destroyed = true; clearTimeout(timer); timer = 0; clearAnim(); hideOverlay();
      document.removeEventListener('keydown', onKey); window.removeEventListener('blur', onHide); document.removeEventListener('visibilitychange', onVis);
      root.removeEventListener('touchstart', onTouchStart); root.removeEventListener('touchend', onTouchEnd);
      root.classList.remove('sn-on', 'sn-shake');
    }
    document.addEventListener('keydown', onKey); window.addEventListener('blur', onHide); document.addEventListener('visibilitychange', onVis);
    root.addEventListener('touchstart', onTouchStart, { passive: true }); root.addEventListener('touchend', onTouchEnd, { passive: true });
    root.classList.add('sn-on');
    say('Snake started. Arrow keys or W A S D to steer, Space to pause, Escape to stop. Gifts turn up now and then.');
    draw(); run();
    return { stop, destroy, active: () => !destroyed, state: () => s };
  };

  AM.Snake = { create, turn, step, delay, mount, DIRS, GIFTS };
})();
