// Pure buddy allocator (no DOM). Sizes and addresses are in KB.
(function (root) {
  const isPow2 = n => Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
  const node = (addr, size) => ({ addr, size, pid: null, req: 0, left: null, right: null });
  const leaves = n => n.left ? [...leaves(n.left), ...leaves(n.right)] : [n];

  class Buddy {
    constructor(total = 1024, min = 16) {
      if (!isPow2(total) || !isPow2(min)) throw new Error('Total and minimum sizes must be powers of two.');
      if (min > total || total / min > 128) throw new Error('Minimum block must be between total/128 and total.');
      this.total = total; this.min = min; this.root = node(0, total); this.steps = [];
    }
    record(kind, msg, mark = []) {
      this.steps.push({ kind, msg, mark: mark.map(n => n.addr + ':' + n.size), tree: structuredClone(this.root) });
    }
    blockSize(req) { let s = this.min; while (s < req) s *= 2; return s; }
    // Walk from the root to the block with this address and size.
    find(addr, size) {
      let n = this.root, parent = null;
      while (n && n.size > size) { parent = n; n = n.left && (addr < n.right.addr ? n.left : n.right); }
      return n && n.addr === addr && n.size === size ? { n, parent } : null;
    }
    allocate(pid, req) {
      if (!/^[A-Za-z0-9_-]{1,8}$/.test(pid)) throw new Error('Process ID: 1–8 letters, digits, _ or -.');
      if (!Number.isInteger(req) || req < 1) throw new Error('Requested memory must be a whole number of at least 1 KB.');
      if (leaves(this.root).some(b => b.pid === pid)) throw new Error(pid + ' already holds a block.');
      this.steps = [];
      const need = this.blockSize(req);
      let block = leaves(this.root).filter(b => !b.pid && b.size >= need)
        .sort((a, b) => a.size - b.size || a.addr - b.addr)[0];
      if (!block) {
        const free = leaves(this.root).filter(b => !b.pid).reduce((s, b) => s + b.size, 0);
        this.record('fail', `Cannot allocate ${req} KB to ${pid}: it needs one free ${need} KB block. Total free is ${free} KB, but no single block is large enough.`);
        return { ok: false, steps: this.steps };
      }
      this.record('search', `${pid} asks for ${req} KB. Round up to ${need} KB. The smallest free block that fits is ${block.size} KB at address ${block.addr}.`, [block]);
      while (block.size > need) {
        const half = block.size / 2;
        block.left = node(block.addr, half);
        block.right = node(block.addr + half, half);
        this.record('split', `Split ${block.size} KB at ${block.addr} into two ${half} KB buddies at ${block.addr} and ${block.addr + half}.`, [block.left, block.right]);
        block = block.left;
      }
      block.pid = pid; block.req = req;
      this.record('alloc', `Give the ${need} KB block at ${block.addr} to ${pid}. Internal fragmentation: ${need} − ${req} = ${need - req} KB.`, [block]);
      return { ok: true, addr: block.addr, size: need, steps: this.steps };
    }
    free(pid) {
      let block = leaves(this.root).find(b => b.pid === pid);
      if (!block) throw new Error(pid + ' is not allocated.');
      this.steps = [];
      block.pid = null; block.req = 0;
      this.record('free', `${pid} releases the ${block.size} KB block at ${block.addr}.`, [block]);
      while (block.size < this.total) {
        const addr = block.addr ^ block.size, { parent } = this.find(block.addr, block.size);
        const buddy = parent.left === block ? parent.right : parent.left;
        const calc = `Buddy address = ${block.addr} XOR ${block.size} = ${addr}.`;
        if (buddy.left || buddy.pid) {
          this.record('keep', `${calc} The buddy is ${buddy.left ? 'split into smaller blocks' : 'used by ' + buddy.pid}, so merging stops.`, [block, buddy]);
          break;
        }
        parent.left = parent.right = null;
        this.record('merge', `${calc} It is free, so merge into one ${parent.size} KB block at ${parent.addr}.`, [parent]);
        block = parent;
      }
      return { ok: true, steps: this.steps };
    }
    static stats(tree) {
      const all = leaves(tree), used = all.filter(b => b.pid);
      const sum = (a, f) => a.reduce((s, b) => s + f(b), 0);
      const allocated = sum(used, b => b.size), requested = sum(used, b => b.req);
      return { total: tree.size, allocated, free: tree.size - allocated, fragmentation: allocated - requested,
        utilization: 100 * requested / tree.size, freeBlocks: all.length - used.length, usedBlocks: used.length,
        largestFree: Math.max(0, ...all.filter(b => !b.pid).map(b => b.size)) };
    }
  }
  Buddy.leaves = leaves;
  if (typeof module !== 'undefined') module.exports = Buddy; else root.Buddy = Buddy;
})(this);
