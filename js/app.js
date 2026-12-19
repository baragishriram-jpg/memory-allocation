const $ = id => document.getElementById(id);
const EXAMPLE = [['P1', 100], ['P2', 240], ['P3', 64], ['P4', 256]];
let config = { total: 1024, min: 16, queue: EXAMPLE.map(x => [...x]) };
let sim, frames, cursor, timer = null;

function build() {
  pause();
  sim = new Buddy(config.total, config.min);
  sim.record('init', `Memory starts as one free ${config.total} KB block at address 0. Press Start or Next.`);
  frames = [...sim.steps];
  config.queue.forEach(([p, r]) => frames.push(...sim.allocate(p, r).steps));
  cursor = 0; render();
}
function go(i) { cursor = Math.max(0, Math.min(frames.length - 1, i)); render(); }
function pause() { clearInterval(timer); timer = null; }
function play() {
  pause();
  if (cursor === frames.length - 1) cursor = 0;
  timer = setInterval(() => { go(cursor + 1); if (cursor === frames.length - 1) { pause(); render(); } }, +$('speed').value);
  render();
}
// New operations always apply to the latest state, then replay only the new steps.
function operate(fn) {
  try {
    const { steps } = fn();
    pause(); const first = frames.length; frames.push(...steps);
    $('error').textContent = ''; go(first);
    if (steps.length > 1) play();
    return true;
  } catch (e) { $('error').textContent = e.message; return false; }
}

function drawTree(tree, mark, kind) {
  let slot = 0, depth = 0, out = '';
  (function walk(n, d) {
    depth = Math.max(depth, d);
    const y = d * 70 + 4;
    let x;
    if (n.left) {
      const a = walk(n.left, d + 1), b = walk(n.right, d + 1);
      x = (a + b) / 2;
      out = `<path d="M${a} ${y + 70}L${x} ${y + 44}L${b} ${y + 70}"/>` + out;
    } else x = slot++ * 82 + 41;
    const state = n.left ? 'parent' : n.pid ? 'used' : 'free';
    const hit = mark.includes(n.addr + ':' + n.size) ? 'hit ' + kind : '';
    out += `<g class="${state} ${hit}"><rect x="${x - 37}" y="${y}" width="74" height="44" rx="6"/><text x="${x}" y="${y + 18}">${n.size} KB</text><text x="${x}" y="${y + 34}">${n.left ? 'split' : n.pid || 'free'} @${n.addr}</text></g>`;
    return x;
  })(tree, 0);
  const w = slot * 82, h = depth * 70 + 54;
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Binary buddy tree">${out}</svg>`;
}
const bar = (blocks, mark = [], kind = '') => blocks.map(b =>
  `<div class="block ${b.pid ? 'used' : 'free'} ${mark.includes(b.addr + ':' + b.size) ? 'hit ' + kind : ''}" style="flex:${b.size} 1 0" title="${b.pid || 'Free'}: ${b.size} KB at address ${b.addr}"><b>${b.pid || 'free'}</b><span>${b.size}</span><small>@${b.addr}</small></div>`).join('');

function render() {
  const f = frames[cursor], leaves = Buddy.leaves(f.tree), s = Buddy.stats(f.tree);
  $('step').textContent = `Step ${cursor} of ${frames.length - 1}`;
  $('message').textContent = f.msg;
  $('message').className = f.kind;
  $('map').innerHTML = bar(leaves, f.mark, f.kind);
  $('tree').innerHTML = drawTree(f.tree, f.mark, f.kind);
  $('prev').disabled = cursor === 0;
  $('next').disabled = cursor === frames.length - 1;
  $('pause').disabled = !timer;
  // Process list reflects the latest state, so Free always acts on what is really allocated.
  const live = Buddy.leaves(sim.root).filter(b => b.pid);
  $('procs').innerHTML = live.map(b => `<tr><td>${b.pid}</td><td>${b.req} KB</td><td>${b.size} KB</td><td>${b.addr}</td><td>${b.size - b.req} KB</td><td><button data-free="${b.pid}">Free ${b.pid}</button></td></tr>`).join('') || '<tr><td colspan="6">No processes allocated. Add one above.</td></tr>';
  $('stats').innerHTML = [['Total memory', s.total + ' KB'], ['Allocated', s.allocated + ' KB'], ['Free', s.free + ' KB'], ['Internal fragmentation', s.fragmentation + ' KB'], ['Utilization (requested ÷ total)', s.utilization.toFixed(1) + '%'], ['Free blocks', s.freeBlocks], ['Allocated blocks', s.usedBlocks], ['Largest free block', s.largestFree + ' KB']]
    .map(([k, v]) => `<div class="card"><strong>${v}</strong>${k}</div>`).join('');
  const pts = frames.map((x, i) => `${frames.length > 1 ? i * 600 / (frames.length - 1) : 0},${105 - Buddy.stats(x.tree).utilization}`);
  $('chart').innerHTML = `<polyline points="${pts.join(' ')}"/><circle r="5" cx="${pts[cursor].split(',')[0]}" cy="${pts[cursor].split(',')[1]}"/>`;
  $('log').innerHTML = frames.slice(0, cursor + 1).map((x, i) => `<li><button data-step="${i}">Step ${i}</button> ${x.msg}</li>`).reverse().join('');
}

function renderQueue() {
  $('queue').innerHTML = config.queue.map(([p, r], i) => `<li>${p}: ${r} KB <button data-drop="${i}">Delete ${p}</button></li>`).join('') || '<li>No processes yet. Add one above or restore the examples.</li>';
  renderTheory();
}
function renderTheory() {
  const b = new Buddy(config.total, config.min);
  $('theorytable').innerHTML = config.queue.map(([p, r]) => { const s = b.blockSize(r), fits = s <= config.total;
    return fits ? `<tr><td>${p}</td><td>${r} KB</td><td>${s} KB</td><td>${Math.log2(config.total / s)}</td><td>${s - r} KB</td></tr>` : `<tr><td>${p}</td><td>${r} KB</td><td colspan="3">Larger than total memory, so allocation fails</td></tr>`;
  }).join('') || '<tr><td colspan="5">No processes in the list.</td></tr>';
}
function queueAdd() {
  const p = $('qpid').value.trim(), r = Number($('qreq').value);
  try {
    const check = new Buddy(); check.allocate(p, r);
    if (config.queue.some(q => q[0] === p)) throw new Error(p + ' is already queued.');
    config.queue.push([p, r]); $('qpid').value = $('qreq').value = ''; $('qerror').textContent = ''; renderQueue();
  } catch (e) { $('qerror').textContent = e.message; }
}
function apply() {
  const total = Number($('total').value), min = Number($('min').value);
  try { new Buddy(total, min); } catch (e) { $('qerror').textContent = e.message; return; }
  config.total = total; config.min = min; renderTheory(); $('qerror').textContent = ''; build(); location.hash = 'simulator';
}

const LESSONS = [
  ['Start with one block', 'Memory is one free block whose size is a power of two.', [[256]]],
  ['Round up', 'A 40 KB request needs a 64 KB block, the next power of two. The unused 24 KB is internal fragmentation.', [[256]]],
  ['Split until it fits', '256 splits into 128 + 128, then the left 128 splits into 64 + 64. P1 takes the first 64.', [[64, 'P1'], [64], [128]]],
  ['Find the buddy', 'A block of size s at address a has its buddy at a XOR s. For P1: 0 XOR 64 = 64. For the 128 block: 0 XOR 128 = 128.', [[64, 'P1'], [64], [128]]],
  ['Merge on release', 'Free P1. Its buddy at 64 is free, so they form 128. That block’s buddy is free too, so memory is 256 again.', [[256]]]
];
let lesson = 0;
function renderLesson() {
  const [title, text, parts] = LESSONS[lesson]; let addr = 0;
  $('ltitle').textContent = `Lesson ${lesson + 1} of ${LESSONS.length}: ${title}`;
  $('ltext').textContent = text;
  $('lmap').innerHTML = bar(parts.map(([size, pid]) => { const b = { size, pid, addr }; addr += size; return b; }));
  $('lprev').disabled = !lesson; $('lnext').disabled = lesson === LESSONS.length - 1;
}
function route() {
  const id = location.hash.slice(1), page = document.querySelector(`main > section#${CSS.escape(id || 'setup')}`) || $('setup');
  document.querySelectorAll('main > section').forEach(s => s.hidden = s !== page);
  document.querySelectorAll('nav a').forEach(a => a.toggleAttribute('aria-current', a.hash === '#' + page.id));
  if (page.id !== 'simulator') { pause(); render(); }
  scrollTo(0, 0);
}

const actions = {
  start: () => { cursor = 0; play(); }, next: () => { pause(); go(cursor + 1); }, prev: () => { pause(); go(cursor - 1); },
  auto: play, pause: () => { pause(); render(); }, reset: () => { $('error').textContent = ''; build(); },
  allocate: () => { if (operate(() => sim.allocate($('pid').value.trim(), Number($('req').value)))) $('pid').value = $('req').value = ''; },
  qadd: queueAdd, apply, example: () => { config = { total: 1024, min: 16, queue: EXAMPLE.map(x => [...x]) }; $('total').value = 1024; $('min').value = 16; renderQueue(); build(); },
  lprev: () => { lesson--; renderLesson(); }, lnext: () => { lesson++; renderLesson(); }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (actions[b.id]) actions[b.id]();
  else if (b.dataset.free) operate(() => sim.free(b.dataset.free));
  else if (b.dataset.drop) { config.queue.splice(+b.dataset.drop, 1); renderQueue(); }
  else if (b.dataset.step) { pause(); go(+b.dataset.step); }
});
document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (['pid', 'req'].includes(e.target.id)) actions.allocate();
  if (['qpid', 'qreq'].includes(e.target.id)) queueAdd();
});
$('speed').onchange = () => { if (timer) play(); };
addEventListener('hashchange', route);
build(); renderQueue(); renderLesson(); route();
