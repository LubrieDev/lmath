// Controlled DOM/renderer doubles test ownership and races, not browser layout.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildSync } = require('esbuild');
const { runInNewContext } = require('node:vm');
const path = require('node:path');
// Keep the vector selector's state/lifecycle regressions in the maintained UI command.
require('./vector-panel.test.cjs');
require('./graph-resumen.test.cjs');
require('./system-conjuntos.test.cjs');
const code = buildSync({ entryPoints: [path.join(__dirname, '../src/host/ui/scrollerLatex.ts')],
  bundle: true, loader: { '.woff2': 'dataurl' }, platform: 'node', format: 'cjs', write: false, external: ['obsidian'] }).outputFiles[0].text;

class Element {
  constructor() {
    this.children = []; this.style = {}; this.listeners = new Map();
    this.clientWidth = this.scrollWidth = 300;
    this.clientHeight = this.scrollHeight = 100;
    this.scrollLeft = this.scrollTop = 0;
  }
  createDiv() { const el = new Element(); this.children.push(el); return el; }
  get firstElementChild() { return this.children[0] ?? null; }
  get childNodes() { return this.children; }
  get ownerDocument() { return { createElement: () => new Element() }; }
  replaceChildren(...nodes) { this.children = nodes; }
  empty() { this.children = []; }
  setCssStyles(styles) { Object.assign(this.style, styles); }
  addEventListener(type, fn) { if (!this.listeners.has(type)) this.listeners.set(type, new Set()); this.listeners.get(type).add(fn); }
  removeEventListener(type, fn) { this.listeners.get(type)?.delete(fn); }
  emit(type, event = {}) { for (const fn of this.listeners.get(type) ?? []) fn(event); }
}
function setup(renderer = async (_app, text, area) => { area.createDiv(); area.text = text; }) {
  const window = new Element(), frames = new Map(), observers = [], disposers = [];
  let serial = 0;
  window.requestAnimationFrame = fn => { frames.set(++serial, fn); return serial; };
  window.cancelAnimationFrame = id => frames.delete(id);
  window.getComputedStyle = () => ({fontSize:'16px'});
  class ResizeObserver {
    constructor(fn) { this.fn = fn; this.active = true; observers.push(this); }
    observe(el) { this.el = el; }
    disconnect() { this.active = false; }
  }
  const module = { exports: {} };
  runInNewContext(code, { module, exports: module.exports, window, ResizeObserver,
    require: name => { assert.equal(name, 'obsidian'); return { MarkdownRenderer: { render: renderer } }; } });
  const reparto = { estrecho: false, ladoChip: 22 };
  const api = module.exports.crearScrollerLatex({ app: {} }, new Element(), { sourcePath: 'test.md' },
    { register: fn => disposers.push(fn) }, reparto);
  return { ...api, window, frames, observers, reparto,
    areas: () => api.zona.children.map(frame => frame.children[0]),
    flush: () => { const pending = [...frames.values()]; frames.clear(); for (const fn of pending) fn(); },
    destroy: () => disposers.splice(0).forEach(fn => fn()),
    active: () => observers.filter(o => o.active).length };
}
function deferred() { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return {promise,resolve,reject}; }

test('replacement releases old observers/listeners and keeps independent cards', async () => {
  const h = setup(); await h.renderLatex(['a', 'b']); h.flush();
  assert.equal(h.areas().length, 2); assert.equal(h.active(), 3);
  assert.equal(h.window.listeners.get('resize').size, 2);
  await h.renderLatex('c'); h.flush();
  assert.equal(h.areas().length, 1); assert.equal(h.active(), 2);
  assert.equal(h.window.listeners.get('resize').size, 1);
  h.destroy(); assert.equal(h.active(), 0); assert.equal(h.frames.size, 0);
  assert.equal(h.window.listeners.get('resize').size, 0);
});

test('a delayed obsolete render cannot append its second card or touch the new view', async () => {
  const delayed = deferred(); let calls = 0;
  const h = setup(async (_app, text, area) => { area.text = text; if (++calls === 1) await delayed.promise; });
  const old = h.renderLatex(['old', 'stale']);
  await h.renderLatex('new'); delayed.resolve(); await old; h.flush();
  assert.equal(calls, 2); assert.equal(h.areas()[0].text, '$$new$$'); assert.equal(h.active(), 2);
  h.destroy();
});

test('unload during rendering cancels later cards and queued measurements', async () => {
  const delayed = deferred(); let calls = 0;
  const h = setup(async () => { calls++; await delayed.promise; });
  const pending = h.renderLatex(['a', 'b']); h.destroy(); delayed.resolve(); await pending;
  await h.renderLatex('after unload');
  assert.equal(calls, 1); assert.equal(h.active(), 0); assert.equal(h.frames.size, 0);
});

test('renderer rejection releases resources and a subsequent render can recover', async () => {
  let fail = true;
  const h = setup(async () => { if (fail) throw Error('renderer failed'); });
  await assert.rejects(h.renderLatex('bad'), /renderer failed/);
  assert.equal(h.active(), 1); assert.equal(h.window.listeners.get('resize').size, 0);
  fail = false; await h.renderLatex('good'); h.flush(); assert.equal(h.active(), 2); h.destroy();
});

test('a stale rejection cannot dispose the replacement render', async () => {
  const delayed = deferred(); let first = true;
  const h = setup(async () => { if (first) { first=false; await delayed.promise; } });
  const old = h.renderLatex('old'); const rejected = assert.rejects(old, /old failure/);
  await h.renderLatex('new'); delayed.reject(Error('old failure')); await rejected;
  assert.equal(h.active(), 2); assert.equal(h.window.listeners.get('resize').size, 1); h.destroy();
});

test('resize notifications coalesce and cannot revive disposed measurements', async () => {
  const h = setup(); await h.renderLatex('x'); h.flush();
  const observer = h.observers.at(-1); observer.fn(); observer.fn();
  assert.equal(h.frames.size, 1); h.destroy(); observer.fn();
  assert.equal(h.frames.size, 0);
});

test('ordinary wheel scrolls wide formulas horizontally even when they are also tall', async () => {
  const h = setup(); await h.renderLatex('x');
  const area = h.areas()[0]; area.scrollWidth = 700; area.scrollHeight = 400; h.flush();
  assert.equal(area.tabIndex, 0); assert.equal(area.style.overflowY, 'auto');
  assert.equal(area.scrollTop, 150);
  let prevented = 0;
  const wheel = extra => area.emit('wheel', { deltaX:0, deltaY:30, shiftKey:false, preventDefault:()=>prevented++, ...extra });
  wheel({}); assert.equal(prevented, 1); assert.equal(area.scrollLeft, 30);
  assert.equal(area.scrollTop, 150, 'horizontal wheel does not jump vertically');
  wheel({shiftKey:true}); assert.equal(prevented, 2); assert.equal(area.scrollLeft, 60);
  wheel({deltaX:25,deltaY:0}); assert.equal(area.scrollLeft, 85);
  area.scrollHeight = area.clientHeight; wheel({}); assert.equal(area.scrollLeft, 115);
  area.scrollWidth = area.clientWidth; area.emit('scroll'); assert.equal(area.tabIndex, -1);
  wheel({}); assert.equal(area.scrollLeft, 115); assert.equal(prevented, 4);
  area.scrollHeight = 400; area.emit('scroll'); assert.equal(area.tabIndex, 0);
  wheel({}); assert.equal(prevented, 4, 'vertical-only content keeps native wheel behavior'); h.destroy();
});

test('wheel units, diagonal gestures and zoom modifiers retain usable scrolling', async () => {
  const h = setup(); await h.renderLatex('x');
  const area = h.areas()[0]; area.scrollWidth = 900; h.flush();
  let prevented = 0;
  const wheel = extra => area.emit('wheel', {deltaX:0,deltaY:1,deltaMode:0,preventDefault:()=>prevented++, ...extra});
  wheel({deltaMode:1}); assert.equal(area.scrollLeft, 16);
  wheel({deltaMode:2}); assert.equal(area.scrollLeft, 56);
  wheel({deltaX:30,deltaY:-20}); assert.equal(area.scrollLeft, 86);
  wheel({deltaY:-40}); assert.equal(area.scrollLeft, 46);
  for (const event of [{ctrlKey:true},{metaKey:true},{deltaY:0}]) wheel(event);
  assert.equal(area.scrollLeft, 46); assert.equal(prevented, 4); h.destroy();
});

test('card height uses intrinsic content and shrinks after content becomes shorter', async () => {
  const h = setup(); await h.renderLatex('x'); const area = h.areas()[0];
  area.firstElementChild.scrollHeight = 350; h.flush();
  const card = h.zona.children[0]; const large = parseFloat(card.style.height);
  assert.ok(large < 350);
  area.firstElementChild.scrollHeight = 20; h.window.emit('resize');
  assert.ok(parseFloat(card.style.height) < large);
  h.reparto.estrecho = true; h.window.emit('resize');
  assert.equal(card.style.height, ''); assert.equal(card.style.flex, '1 1 0'); h.destroy();
});


for (const formula of [
  String.raw`\sqrt{\cos x}+\sin x+\tan y=0`,
  'y=x^{10}+2x^{9}+3x^{8}+4x^{7}+5x^{6}+6x^{5}+7x^{4}+8x^{3}+9x^{2}+10x+11',
  String.raw`\begin{cases}x+y=1\\x-y=2\end{cases}`,
]) {
  test(`overflow and resizing preserve supplied LaTeX: ${formula}`, async () => {
    const rendered = [];
    const h = setup(async (_app, tex, target) => {
      rendered.push(tex); target.createDiv().text = tex;
    });
    await h.renderLatex(formula); h.flush();
    const area = h.areas()[0], original = area.firstElementChild;
    area.scrollWidth = 900;
    for (const width of [250, 470, 1200, 250]) {
      area.clientWidth = width;
      h.observers.at(-1).fn(); h.flush();
      h.window.emit('resize'); h.flush();
      assert.deepEqual(rendered, ['$$' + formula + '$$']);
      assert.equal(area.firstElementChild, original);
      assert.equal(area.style.overflowX, width < 900 ? 'auto' : 'hidden');
    }
    let prevented = false;
    area.emit('wheel', {deltaX:0, deltaY:30, deltaMode:0, preventDefault:()=>{prevented=true;}});
    assert.equal(prevented, true); assert.equal(area.scrollLeft, 30);
    h.destroy(); assert.equal(h.active(), 0); assert.equal(h.frames.size, 0);
  });
}
