import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const AM = {};
vm.runInNewContext(readFileSync(new URL('../src/options/snake.js', import.meta.url), 'utf8'), { globalThis: { Headroom: AM }, Math, Number, Object, Array, setTimeout, clearTimeout });
const S = AM.Snake;
const grid = (rows, cols, cells = {}) => Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => cells[r + ',' + c] || 0));
const plain = (v) => JSON.parse(JSON.stringify(v));
const head = (s) => plain(s.snake[0]);

test('the snake starts in the middle row, three long, heading right', () => {
  const s = S.create(grid(7, 24, { '0,0': 3 }));
  assert.deepEqual(plain(s.snake), [{ r: 3, c: 2 }, { r: 3, c: 1 }, { r: 3, c: 0 }]);
  assert.equal(s.dir, 'right'); assert.equal(s.total, 1); assert.equal(s.alive, true);
});

test('it moves one cell a step, keeps its length, and the edges wrap round', () => {
  const s = S.create(grid(7, 24, { '0,0': 1 }));
  S.step(s); assert.deepEqual(head(s), { r: 3, c: 3 }); assert.equal(s.snake.length, 3);
  S.turn(s, 'up'); for (let i = 0; i < 4; i++) S.step(s);
  assert.deepEqual(head(s), { r: 6, c: 3 }, 'up from row 0 comes out at the bottom');
  const w = S.create(grid(7, 24, { '0,0': 1 })); w.snake = [{ r: 3, c: 23 }, { r: 3, c: 22 }, { r: 3, c: 21 }];
  S.step(w); assert.deepEqual(head(w), { r: 3, c: 0 }, 'right from the last column comes out at the first');
});

test('eating a cell scores its message count, empties the cell and grows the snake by one', () => {
  const s = S.create(grid(7, 24, { '3,3': 5, '0,0': 1 }));
  S.step(s);
  assert.equal(s.score, 5); assert.equal(s.eaten, 1); assert.equal(s.food[3][3], 0); assert.equal(s.snake.length, 4);
  S.step(s); assert.equal(s.snake.length, 4, 'it only grows when it eats');
});

test('turning straight back is ignored; other turns apply on the next step', () => {
  const s = S.create(grid(7, 24, { '0,0': 1 }));
  S.turn(s, 'left'); S.step(s); assert.deepEqual(head(s), { r: 3, c: 3 }, 'still going right');
  S.turn(s, 'down'); S.step(s); assert.deepEqual(head(s), { r: 4, c: 3 });
  S.turn(s, 'up'); S.step(s); assert.deepEqual(head(s), { r: 5, c: 3 }, 'up is the opposite of down: ignored');
  S.turn(s, 'bogus'); assert.equal(s.dir, 'down');
});

test('running into its own body ends the game; following its own tail does not', () => {
  const s = S.create(grid(7, 24, { '0,0': 1 }));
  s.snake = [{ r: 3, c: 5 }, { r: 3, c: 4 }, { r: 4, c: 4 }, { r: 4, c: 5 }, { r: 4, c: 6 }, { r: 3, c: 6 }]; s.dir = 'down'; s.lastDir = 'right';
  S.step(s); assert.equal(s.alive, false, 'down from (3,5) hits (4,5), part of its body');
  const t = S.create(grid(7, 24, { '0,0': 1 }));
  t.snake = [{ r: 3, c: 5 }, { r: 3, c: 6 }, { r: 4, c: 6 }, { r: 4, c: 5 }]; t.dir = 'down'; t.lastDir = 'left';
  S.step(t); assert.equal(t.alive, true, 'it moves into the cell its tail just left');
});

test('eating the last busy cell wins; a finished game stops moving', () => {
  const s = S.create(grid(7, 24, { '3,3': 2 }));
  S.step(s); assert.equal(s.won, true); assert.equal(s.score, 2);
  const at = JSON.stringify(s.snake); S.step(s); assert.equal(JSON.stringify(s.snake), at);
});

test('it speeds up as it eats, down to a floor', () => {
  const s = S.create(grid(7, 24, { '0,0': 1 }));
  assert.equal(S.delay(s), 170); s.eaten = 10; assert.equal(S.delay(s), 140); s.eaten = 500; assert.equal(S.delay(s), 70);
});

// a tiny seeded random source, so the gift tests are the same every time
const seeded = (seq) => { let i = 0; return () => seq[i++ % seq.length]; };

test('gifts turn up after a few moves, on an empty cell, and disappear when nobody takes them', () => {
  const s = S.create(grid(7, 24, { '0,0': 1 }), seeded([0, 0.5]));
  assert.equal(s.gift, null);
  for (let i = 0; i < 8 && !s.gift; i++) S.step(s);
  assert.ok(s.gift, 'a gift appeared');
  assert.ok(s.gift.r >= 0 && s.gift.c >= 0 && s.food[s.gift.r][s.gift.c] === 0, 'never on a busy cell');
  assert.ok(!s.snake.some((p) => p.r === s.gift.r && p.c === s.gift.c), 'never under the snake');
  const ttl = s.gift.ttl; S.step(s); assert.ok(!s.gift || s.gift.ttl === ttl - 1 || s.event.type === 'gift', 'it counts down');
});

test('each gift does its thing when the head reaches it', () => {
  const put = (kind) => { const s = S.create(grid(7, 24, { '0,0': 1, '0,1': 4 }), seeded([0.5])); s.gift = { r: 3, c: 3, kind, ttl: 20 }; return s; };
  let s = put('star'); S.step(s); assert.equal(s.score, 25); assert.equal(s.gift, null); assert.equal(s.event.kind, 'star');
  s = put('diamond'); S.step(s); assert.equal(s.fx.x2, 12, 'x2 for 12 moves');
  s.food[3][4] = 5; S.step(s); assert.equal(s.score, 10, 'a busy cell is worth double while it lasts');
  s = put('freeze'); const before = S.delay(s); S.step(s); assert.ok(S.delay(s) > before * 1.5, 'slow motion');
  s = put('ghost'); S.step(s); assert.equal(s.fx.ghost, 10);
  s = put('scissors'); s.snake = Array.from({ length: 9 }, (_, i) => ({ r: 3, c: 2 - (i % 3) })); S.step(s); assert.equal(s.snake.length, 5, 'half of 9, rounded up');
  const short = put('scissors'); S.step(short); assert.equal(short.snake.length, 3, 'never shorter than three');
});

test('effects run out; a ghost can go through itself, a normal snake cannot', () => {
  const mk = (ghost) => { const s = S.create(grid(7, 24, { '0,0': 1 }), seeded([0.9])); s.snake = [{ r: 3, c: 5 }, { r: 3, c: 4 }, { r: 4, c: 4 }, { r: 4, c: 5 }, { r: 4, c: 6 }, { r: 3, c: 6 }]; s.dir = 'down'; s.lastDir = 'right'; s.fx.ghost = ghost; return s; };
  assert.equal(S.step(mk(0)).alive, false);
  const g = S.step(mk(3)); assert.equal(g.alive, true, 'a ghost passes through its own body'); assert.equal(g.fx.ghost, 2);
  const e = S.create(grid(7, 24, { '0,0': 1 }), seeded([0.9])); e.fx.x2 = 1; S.step(e); assert.equal(e.fx.x2, 0); S.step(e); assert.equal(e.fx.x2, 0);
});

test('an unclaimed gift goes away after its time', () => {
  const s = S.create(grid(7, 24, { '0,0': 1 }), seeded([0.9]));
  s.gift = { r: 0, c: 5, kind: 'star', ttl: 2 };
  S.step(s); assert.ok(s.gift); S.step(s); assert.equal(s.gift, null);
});
