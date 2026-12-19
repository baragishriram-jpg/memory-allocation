const assert = require('assert'), Buddy = require('../js/buddy.js');
const sizes = b => Buddy.leaves(b.root).map(x => x.size);
const b = new Buddy(1024, 16);
// splitting and different sizes
let r = b.allocate('A', 100);
assert.deepStrictEqual([r.addr, r.size, sizes(b)], [0, 128, [128, 128, 256, 512]]);
assert.strictEqual(r.steps.filter(s => s.kind === 'split').length, 3);
assert.strictEqual(b.allocate('B', 1).size, 16);
assert.strictEqual(b.allocate('C', 256).addr, 256);
assert.strictEqual(Buddy.stats(b.root).fragmentation, 28 + 15);
// insufficient memory leaves the tree unchanged
const before = JSON.stringify(b.root);
assert.strictEqual(b.allocate('D', 600).ok, false);
assert.strictEqual(JSON.stringify(b.root), before);
// recursive merging in any order
b.free('A'); b.free('C'); b.free('B');
assert.deepStrictEqual(sizes(b), [1024]);
// exact fit
assert.strictEqual(b.allocate('F', 1024).ok, true);
// recorded states are independent snapshots (previous/next)
const c = new Buddy(64, 8), s = c.allocate('X', 8).steps;
assert.deepStrictEqual(s.map(x => Buddy.leaves(x.tree).length), [1, 2, 3, 4, 4]);
// invalid input
for (const [p, n] of [['', 5], ['<x>', 5], ['Y', 0], ['Y', -1], ['Y', 2.5], ['Y', NaN], ['X', 4]]) assert.throws(() => c.allocate(p, n));
assert.throws(() => c.free('nobody'));
assert.throws(() => new Buddy(1000, 16));
assert.throws(() => new Buddy(64, 128));
// randomized invariants: alignment, full coverage, full merge
const d = new Buddy(512, 4), live = [];
for (let i = 0; i < 2000; i++) {
  if (live.length && Math.random() < .45) d.free(live.splice(Math.random() * live.length | 0, 1)[0]);
  else if (d.allocate('p' + i, 1 + (Math.random() * 90 | 0)).ok) live.push('p' + i);
  const l = Buddy.leaves(d.root);
  assert(l.every(x => x.addr % x.size === 0));
  assert.strictEqual(l.reduce((t, x) => t + x.size, 0), 512);
}
live.forEach(p => d.free(p));
assert.deepStrictEqual(sizes(d), [512]);
console.log('All algorithm tests passed');
