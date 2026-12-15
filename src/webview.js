/**
 * The page of the flowchart panel (HTML, CSS and script of the webview).
 *
 * @license GPL-3.0-or-later
 */
const CSS = `
html, body { height: 100%; }
body { margin: 0; display: flex; flex-direction: column; font-family: var(--vscode-font-family); color: var(--vscode-foreground); }
#bar { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; padding: 6px 10px;
  background: var(--vscode-editor-background); border-bottom: 1px solid var(--vscode-panel-border); }
button, select { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground);
  border: 0; padding: 3px 9px; cursor: pointer; }
button.primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); }
button:disabled { opacity: .45; cursor: default; }
.sep { width: 1px; align-self: stretch; background: var(--vscode-panel-border); margin: 0 4px; }
#status { margin-left: auto; opacity: .75; font-size: 12px; }
#stage { flex: 1; min-height: 120px; padding: 12px; overflow: auto; background: #fff; }
#chart { display: inline-block; transform-origin: 0 0; padding: 8px; border-radius: 4px; }
#empty { padding: 20px; opacity: .7; }
g[data-id] { cursor: pointer; }
g.sel > *:not(text):not(title) { stroke: #2563eb; stroke-width: 3; }
g.cur > *:not(text):not(title) { fill: #fde68a; stroke: #d97706; stroke-width: 3; }
.tiny_algorithm-taken path { stroke: #16a34a; stroke-width: 3; }
.tiny_algorithm-taken .tiny_algorithm-arrow { fill: #16a34a; }
#panel { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 8px 10px; max-height: 38vh; overflow: auto;
  border-top: 1px solid var(--vscode-panel-border); }
#panel h3 { margin: 0 0 4px; font-size: 11px; text-transform: uppercase; opacity: .7; }
#out { margin: 0; white-space: pre-wrap; font-family: var(--vscode-editor-font-family); font-size: 12px; min-height: 2.5em; }
#out.err { color: var(--vscode-errorForeground); }
[hidden] { display: none !important; }
#inrow { display: flex; gap: 6px; align-items: center; margin-top: 4px; }
#inrow input { flex: 1; background: var(--vscode-input-background); color: var(--vscode-input-foreground);
  border: 1px solid var(--vscode-input-border, transparent); padding: 3px 6px; }
#inerr { color: var(--vscode-errorForeground); font-size: 12px; }
table { border-collapse: collapse; font-size: 12px; font-family: var(--vscode-editor-font-family); }
th, td { border: 1px solid var(--vscode-panel-border); padding: 2px 8px; text-align: left; }
td.chg { background: var(--vscode-editor-findMatchHighlightBackground); }
#trace, #calls, #cx, #arrays, #tests { grid-column: 1 / -1; }
.arr { margin-bottom: 10px; font-family: var(--vscode-editor-font-family); font-size: 12px; }
.arrhead { display: flex; gap: 10px; align-items: center; margin-bottom: 3px; }
.arrhead select { padding: 0 4px; }
.cells { display: flex; gap: 3px; align-items: flex-end; flex-wrap: wrap; }
.cells.stackc { flex-direction: column-reverse; align-items: stretch; gap: 1px; width: 150px; }
.cell { display: flex; flex-direction: column; align-items: center; min-width: 22px; }
.stackc .cell { flex-direction: row; justify-content: flex-start; gap: 6px; min-width: 0; }
.cell .mk { height: 14px; color: #2563eb; font-size: 10px; white-space: nowrap; }
.cell .bar { width: 18px; background: #6b7280; min-height: 2px; }
.cell .val { border: 1px solid var(--vscode-panel-border); padding: 1px 4px; min-width: 18px; text-align: center; }
.cell .ix { opacity: .55; font-size: 10px; }
.cell.r .bar, .cell.r .val { outline: 2px solid #2563eb; }
.cell.w .bar, .cell.w .val { outline: 2px solid #d97706; }
.cell.sw .bar { background: #16a34a; }
.cell.sw .val { background: #16a34a; color: #fff; }
.cell.rg .val { background: rgba(37, 99, 235, .2); }
.cell.rg .bar { background: #2563eb; }
.cell.out { opacity: .3; }
table.grid td.r { outline: 2px solid #2563eb; }
table.grid td.w { outline: 2px solid #d97706; }
.counts { opacity: .7; font-size: 11px; }
#calls summary, #cx summary, #arrays summary, #tests summary { cursor: pointer; font-size: 11px; text-transform: uppercase; opacity: .7; }
#calls ul { list-style: none; margin: 0; padding-left: 16px; border-left: 1px solid var(--vscode-panel-border); }
#calls > div > ul { border-left: 0; padding-left: 0; }
#calls li { font-family: var(--vscode-editor-font-family); font-size: 12px; padding: 1px 0; }
#calls .cur { background: var(--vscode-editor-findMatchHighlightBackground); }
#calls .rep { color: #d97706; }
#calls .ret { opacity: .75; }
#cxbody { font-size: 12px; margin-top: 4px; }
#cxbody .big { font-size: 16px; font-weight: 600; }
#testbody { font-size: 12px; margin-top: 4px; }
#testbody .big { font-size: 16px; font-weight: 600; margin: 6px 0; }
#testbody .ret { opacity: .75; }
#testbody .tc { margin: 4px 0; }
#testbody pre { margin: 2px 0 4px; padding: 4px; background: var(--vscode-textCodeBlock-background); white-space: pre-wrap; }
#testbody .okc { color: #16a34a; }
#testbody .badc { color: #dc2626; }
g.bp > *:not(text):not(title) { stroke: #dc2626; stroke-width: 3; stroke-dasharray: 5 3; }
#presets summary { cursor: pointer; font-size: 11px; text-transform: uppercase; opacity: .7; }
#invals { width: 100%; box-sizing: border-box; min-height: 3.2em; margin-top: 4px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border, transparent); font-family: var(--vscode-editor-font-family); font-size: 12px; }
#trace summary { cursor: pointer; font-size: 11px; text-transform: uppercase; opacity: .7; }
#tracewrap { overflow: auto; max-height: 200px; margin-top: 4px; }
`;

const SCRIPT = `
const vscode = acquireVsCodeApi();
const bps = new Set();
let fns = [], owners = {}, zoom = 1, lastCursor = 0, view = {state: 'ready', out: '', vars: [], trace: []}, running = false;
const $ = (id) => document.getElementById(id);
const chart = $('chart'), sel = $('fn');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
const apply = () => { chart.style.transform = 'scale(' + zoom + ')'; };

const mark = (line) => {
  chart.querySelectorAll('g.sel').forEach((n) => n.classList.remove('sel'));
  const f = fns[sel.selectedIndex];
  if (!f || !line) { return; }
  let best = null, bestLine = 0;
  for (const id in f.lines) {
    const l = f.lines[id];
    if (l <= line && l >= bestLine) { best = id; bestLine = l; }
  }
  if (best) {
    const g = chart.querySelector('g[data-id="' + best + '"]');
    if (g) { g.classList.add('sel'); }
  }
};

const markCurrent = () => {
  chart.querySelectorAll('g.cur').forEach((n) => n.classList.remove('cur'));
  chart.querySelectorAll('.tiny_algorithm-taken').forEach((n) => n.classList.remove('tiny_algorithm-taken'));
  if (!view.current) { return; }
  const owner = owners[view.current];
  if (owner !== undefined && owner !== sel.selectedIndex) { sel.selectedIndex = owner; show(); return; }
  const g = chart.querySelector('g[data-id="' + view.current + '"]');
  if (g) { g.classList.add('cur'); g.scrollIntoView({block: 'nearest', inline: 'nearest'}); }
  const b = view.branch;
  if (b) {
    const key = b.branch !== undefined ? b.id + ':' + b.branch : b.id + ':' + (b.taken ? 'T' : 'F');
    chart.querySelectorAll('.tiny_algorithm-edge').forEach((n) => {
      if (n.dataset.branch === key) { n.classList.add('tiny_algorithm-taken'); }
    });
  }
};

const show = () => {
  const f = fns[sel.selectedIndex];
  chart.innerHTML = f ? f.svg : '';
  $('empty').hidden = !!f;
  chart.hidden = !f;
  mark(lastCursor);
  markBps();
  markCurrent();
};

const markBps = () => {
  chart.querySelectorAll('g.bp').forEach((n) => n.classList.remove('bp'));
  const f = fns[sel.selectedIndex];
  if (!f) { return; }
  for (const id in f.lines) {
    if (bps.has(f.lines[id])) { const g = chart.querySelector('g[data-id="' + id + '"]'); if (g) { g.classList.add('bp'); } }
  }
};

const arrayHtml = (a, shape) => {
  const items = a.items, n = items.length;
  const acc = (i) => a.access.some((x) => x.i === i && x.j === undefined) ? (a.access.some((x) => x.i === i && x.kind === 'w') ? ' w' : ' r') : '';
  const inRange = (i) => a.ranges.some((r) => i >= r.from && i <= r.to);
  const region = a.regions[shape];
  const swapped = (i) => a.swap && (a.swap[0] === i || a.swap[1] === i);
  const marks = {};
  a.marks.forEach((m) => { marks[m.i] = m.names.join(','); });
  if (shape === 'tree') {
    const nodes = a.tree, W = 360, LV = 46, H = (Math.max.apply(null, nodes.map((p) => p.y)) + 1) * LV + 10;
    const px = (p) => 12 + (W - 24) * p.x;
    let svg = '<svg width="' + W + '" height="' + H + '">';
    nodes.forEach((p) => { if (p.parent !== null) { const q = nodes[p.parent];
      svg += '<line x1="' + px(q) + '" y1="' + (q.y * LV + 20) + '" x2="' + px(p) + '" y2="' + (p.y * LV + 20) + '" stroke="#9ca3af"/>'; } });
    nodes.forEach((p) => { const cls = swapped(p.i) ? '#16a34a' : (acc(p.i) === ' w' ? '#d97706' : (acc(p.i) === ' r' ? '#2563eb' : '#6b7280'));
      svg += '<circle cx="' + px(p) + '" cy="' + (p.y * LV + 20) + '" r="14" fill="' + cls + '"/><text x="' + px(p) + '" y="' + (p.y * LV + 24) +
        '" text-anchor="middle" fill="#fff" font-size="11">' + esc(items[p.i]) + '</text>'; });
    return svg + '</svg>';
  }
  const numeric = items.every((v) => typeof v === 'number');
  const max = numeric ? Math.max.apply(null, items.map((v) => Math.abs(v))) || 1 : 1;
  const labelled = n <= 40;
  const out = [];
  for (let i = 0; i < n; i++) {
    let cls = 'cell' + acc(i) + (swapped(i) ? ' sw' : '') + (inRange(i) ? ' rg' : '') + (region && (i < region.from || i > region.to) ? ' out' : '');
    const bar = shape === 'bars' && numeric ? '<div class="bar" style="height:' + Math.max(2, Math.round(70 * Math.abs(items[i]) / max)) + 'px"></div>' : '';
    const val = (shape !== 'bars' || !numeric || labelled) ? '<div class="val">' + esc(items[i]) + '</div>' : '';
    out.push('<div class="' + cls + '" title="[' + i + '] = ' + esc(items[i]) + '"><div class="mk">' + esc(marks[i] || '') + '</div>' +
      (shape === 'bars' && numeric ? bar + (labelled ? '<div class="ix">' + esc(items[i]) + '</div>' : '') + '<div class="ix">' + i + '</div>'
        : val + '<div class="ix">' + i + '</div>') + '</div>');
  }
  if (shape === 'stack') {
    return '<div class="cells stackc">' + out.map((c, i) => c).join('') + '</div>';
  }
  return '<div class="cells">' + out.join('') + '</div>';
};

const gridHtml = (a) => '<table class="grid">' + a.items.map((row, i) => '<tr><th>' + i + '</th>' + (Array.isArray(row) ? row : [row]).map((v, j) => {
  const hit = a.access.filter((x) => x.i === i && x.j === j);
  return '<td class="' + (hit.some((x) => x.kind === 'w') ? 'w' : (hit.length ? 'r' : '')) + '">' + esc(v) + '</td>'; }).join('') + '</tr>').join('') + '</table>';

const shapeOf = {};
const drawArrays = () => {
  const list = view.arrays || [];
  $('arrays').hidden = !list.length;
  if (!list.length) { return; }
  const c = view.counts;
  $('arrbody').innerHTML = list.map((a, k) => {
    const shape = shapeOf[a.name] || a.shape;
    const head = '<div class="arrhead"><b>' + esc(a.name) + '</b><span class="counts">' + a.length + ' ' + S.elements +
      (a.length > a.items.length ? ' (' + S.first + ' ' + a.items.length + ')' : '') + '</span>' +
      (a.dims === 1 ? '<select data-arr="' + esc(a.name) + '" aria-label="' + S.shape + '">' + ['bars', 'stack', 'queue', 'tree'].map((s) =>
        '<option value="' + s + '"' + (s === shape ? ' selected' : '') + '>' + S['shape_' + s] + '</option>').join('') + '</select>' : '') + '</div>';
    return '<div class="arr">' + head + (a.dims === 1 ? arrayHtml(a, shape) : gridHtml(a)) + '</div>';
  }).join('') + (c ? '<div class="counts">' + S.compares + ' ' + c.compares + ', ' + S.reads + ' ' + c.reads + ', ' + S.writes + ' ' + c.writes + ', ' + S.swaps + ' ' + c.swaps + '</div>' : '');
  $('arrbody').querySelectorAll('select[data-arr]').forEach((s) => { s.onchange = () => { shapeOf[s.dataset.arr] = s.value; drawArrays(); }; });
};

const LABEL = {ready: S.st_ready, running: S.st_running, input: S.st_input, done: S.st_done, error: S.st_error};

const draw = () => {
  const st = view.state;
  const live = st === 'ready' || st === 'running';
  $('run').textContent = running ? S.pause : S.run;
  $('back').disabled = running || !(view.steps > 0);
  $('run').disabled = !live && !running;
  $('step').disabled = !live || running;
  $('status').textContent = (LABEL[st] || st) + (view.steps ? ' - ' + S.stepn + ' ' + view.steps : '') + (view.blocks ? ' - ' + view.blocks + ' ' + S.blocksn : '');
  const out = $('out');
  out.textContent = (view.out || '') + (view.error ? (view.out && !view.out.endsWith('\\n') ? '\\n' : '') + view.error : '');
  out.className = view.error ? 'err' : '';
  out.scrollIntoView({block: 'nearest'});
  $('inrow').hidden = st !== 'input';
  if (st === 'input') {
    $('inlabel').textContent = view.waiting.name + ' (' + view.waiting.type + ')';
    $('inerr').textContent = view.inputError || '';
    $('inval').focus();
  }
  $('vars').innerHTML = view.vars.length
    ? '<tr><th>' + S.name + '</th><th>' + S.type + '</th><th>' + S.value + '</th></tr>' + view.vars.map((v) =>
        '<tr><td>' + esc(v.name) + '</td><td>' + esc(v.type) + '</td><td class="' + (v.changed ? 'chg' : '') + '">' + esc(v.value) + '</td></tr>').join('')
    : '';
  const names = [];
  view.trace.forEach((r) => Object.keys(r.values).forEach((n) => { if (!names.includes(n)) { names.push(n); } }));
  $('tracetable').innerHTML = view.trace.length
    ? '<tr><th>' + S.stepcol + '</th>' + names.map((n) => '<th>' + esc(n) + '</th>').join('') + '</tr>' + view.trace.map((r) =>
        '<tr><td>' + r.step + '</td>' + names.map((n) => '<td>' + esc(r.values[n] === undefined ? '' : r.values[n]) + '</td>').join('') + '</tr>').join('')
      + (view.traceFull ? '<tr><td colspan="' + (names.length + 1) + '">...</td></tr>' : '')
    : '';
  drawArrays();
  const ct = view.tree;
  $('calls').hidden = !ct;
  if (ct) {
    const li = (n) => '<li><span class="' + (n.cur ? 'cur ' : '') + (n.repeated ? 'rep' : '') + '">' + esc(n.label) + '</span>' +
      (n.done && n.value !== null ? ' <span class="ret">= ' + esc(n.value) + '</span>' : '') +
      (n.children.length ? '<ul>' + n.children.map(li).join('') + '</ul>' : '') + '</li>';
    $('calltree').innerHTML = ct.root ? '<ul>' + li(ct.root) + '</ul>' +
      (ct.hidden ? '<div class="ret">' + ct.hidden + ' ' + S.morecalls + '</div>' : '') + '<div class="ret">' + ct.count + ' ' + S.calls +
      (ct.count ? ', ' + S.orange : '') + '</div>' : '<div class="ret">' + S.callsempty + '</div>';
  }
  $('tracecount').textContent = view.trace.length ? ' (' + view.trace.length + ')' : '';
  markCurrent();
};

const showComplexity = (m) => {
  $('cx').hidden = false; $('cx').open = true;
  const b = $('cxbody');
  if (m.error === 'notarget') {
    b.textContent = S.notarget;
    return;
  }
  const pts = m.points.filter((p) => p.steps !== null);
  let html = '<div class="big">' + esc(m.growth || S.fewpoints) + '</div>';
  if (pts.length > 1) {
    const w = 260, h = 90, mx = Math.max.apply(null, pts.map((p) => p.n)), my = Math.max.apply(null, pts.map((p) => p.steps)) || 1;
    const xy = pts.map((p) => (8 + (w - 16) * p.n / mx).toFixed(1) + ',' + (h - 8 - (h - 16) * p.steps / my).toFixed(1)).join(' ');
    html += '<svg width="' + w + '" height="' + h + '" style="background:#fff;border-radius:4px;margin:4px 0"><polyline points="' + xy +
      '" fill="none" stroke="#2a78d6" stroke-width="2"/></svg>';
  }
  html += '<table><tr><th>n</th><th>' + S.stepsh + '</th></tr>' + m.points.map((p) => '<tr><td>' + p.n + '</td><td>' + (p.steps === null ? S.toomany : p.steps) + '</td></tr>').join('') + '</table>';
  b.innerHTML = html;
};

const showTests = (m) => {
  $('tests').hidden = false; $('tests').open = true;
  const b = $('testbody');
  const head = '<button id="addtest">' + esc(S.addtest) + '</button> ';
  if (m.error) { b.innerHTML = head + '<div class="ret">' + esc(m.error) + '</div>'; }
  else if (m.message) { b.innerHTML = head + '<div class="ret">' + esc(m.message) + '</div>'; }
  else if (!m.results.length) { b.innerHTML = head + '<div class="ret">' + esc(S.notests) + esc(m.file) + '</div>'; }
  else {
    const ok = m.results.filter((r) => r.pass).length;
    b.innerHTML = head + '<div class="big">' + ok + '/' + m.results.length + ' ' + esc(S.passedn) + '</div>' + m.results.map((r) =>
      '<div class="tc"><b class="' + (r.pass ? 'okc' : 'badc') + '">' + (r.pass ? esc(S.pass) : esc(S.fail)) + '</b> ' + esc(r.name) +
      (r.pass ? '' : (r.error ? '<div class="ret">' + esc(r.error) + '</div>' : '') +
        '<div class="ret">' + esc(S.expected) + '</div><pre>' + esc(r.expected) + '</pre><div class="ret">' + esc(S.actual) + '</div><pre>' + esc(r.actual) + '</pre>') +
      '</div>').join('') + '<div class="ret">' + esc(S.testsfile) + esc(m.file) + '</div>';
  }
  $('addtest').onclick = () => vscode.postMessage({type: 'addtest'});
};

window.addEventListener('message', (e) => {
  const m = e.data;
  if (m.type === 'tests') { showTests(m); return; }
  if (m.type === 'select') {
    const i = fns.findIndex((f) => f.name.toLowerCase() === String(m.name).toLowerCase());
    if (i >= 0) { sel.selectedIndex = i; show(); }
    return;
  }
  if (m.type === 'cursor') { lastCursor = m.line; mark(m.line); return; }
  if (m.type === 'state') { view = m.view; running = m.running; draw(); return; }
  if (m.type === 'complexity') { showComplexity(m); return; }
  if (m.type !== 'update') { return; }
  const keep = sel.selectedIndex;
  fns = m.functions;
  owners = {};
  fns.forEach((f, i) => f.ids.forEach((id) => { owners[id] = i; }));
  sel.innerHTML = fns.map((f, i) => '<option value="' + i + '">' + esc(f.name) + '</option>').join('');
  sel.selectedIndex = Math.min(Math.max(keep, 0), Math.max(fns.length - 1, 0));
  view = Object.assign({state: 'ready', out: '', vars: [], trace: []}, m.view || {});
  view.blocks = m.blocks;
  running = false;
  show();
  draw();
  $('warn').textContent = m.status || '';
});

chart.addEventListener('click', (e) => {
  const g = e.target.closest('g[data-id]');
  const f = fns[sel.selectedIndex];
  if (!g || !f || !f.lines[g.dataset.id]) { return; }
  const line = f.lines[g.dataset.id];
  if (e.altKey) {
    if (bps.has(line)) { bps.delete(line); } else { bps.add(line); }
    markBps();
    vscode.postMessage({type: 'breakpoints', lines: Array.from(bps)});
    return;
  }
  vscode.postMessage({type: 'goto', line});
});
sel.onchange = show;
$('in').onclick = () => { zoom = Math.min(zoom * 1.2, 4); apply(); };
$('outz').onclick = () => { zoom = Math.max(zoom / 1.2, 0.2); apply(); };
$('one').onclick = () => { zoom = 1; apply(); };
$('fit').onclick = () => {
  const f = fns[sel.selectedIndex];
  if (f) { zoom = Math.min(1, ($('stage').clientWidth - 40) / (f.width + 16)); apply(); }
};
$('run').onclick = () => vscode.postMessage({type: running ? 'pause' : 'run', speed: Number($('speed').value)});
$('back').onclick = () => vscode.postMessage({type: 'back'});
let inputTimer = null;
$('invals').oninput = () => { clearTimeout(inputTimer); inputTimer = setTimeout(() => vscode.postMessage({type: 'inputs', text: $('invals').value}), 400); };
$('step').onclick = () => vscode.postMessage({type: 'step'});
$('cxbtn').onclick = () => { $('cx').hidden = false; $('cx').open = true; $('cxbody').textContent = S.measuring; vscode.postMessage({type: 'complexity'}); };
$('testbtn').onclick = () => { $('tests').hidden = false; $('tests').open = true; vscode.postMessage({type: 'tests'}); };
$('reset').onclick = () => vscode.postMessage({type: 'reset'});
$('speed').onchange = () => vscode.postMessage({type: 'speed', value: Number($('speed').value)});
const send = () => { const v = $('inval').value; $('inval').value = ''; vscode.postMessage({type: 'input', text: v}); };
$('inok').onclick = send;
$('inval').onkeydown = (e) => { if (e.key === 'Enter') { send(); } };
vscode.postMessage({type: 'ready'});
`;

/** @returns {string} the page */
export const html = (S) => `<!DOCTYPE html>
<html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';">
<style>${CSS}</style></head><body>
<div id="bar">
  <button id="run" class="primary">${S.run}</button><button id="back" disabled>${S.back}</button><button id="step">${S.step}</button><button id="reset">${S.reset}</button>
  <select id="speed" aria-label="${S.speed}"><option value="700">${S.slow}</option><option value="250" selected>${S.normal}</option>
    <option value="60">${S.fast}</option><option value="0">${S.instant}</option></select>
  <span class="sep"></span>
  <select id="fn" aria-label="${S.function}"></select>
  <button id="outz" aria-label="${S.zoomout}">-</button><button id="in" aria-label="${S.zoomin}">+</button>
  <button id="fit">${S.fit}</button><button id="one">100%</button>
  <span class="sep"></span><button id="cxbtn" title="${S.cxhint}">${S.complexity}</button><button id="testbtn" title="${S.testshint}">${S.tests}</button>
  <span id="status" role="status"></span>
</div>
<div id="stage"><div id="chart"></div><div id="empty" hidden>${S.noblocks}</div></div>
<div id="panel">
  <div><h3>${S.console}</h3><pre id="out"></pre>
    <div id="inrow" hidden><label id="inlabel" for="inval"></label><input id="inval" autocomplete="off"><button id="inok">${S.ok}</button></div>
    <div id="inerr" role="alert"></div>
    <details id="presets"><summary>${S.inputs}</summary><textarea id="invals" aria-label="${S.inputs}" placeholder="${S.inputshint}"></textarea></details></div>
  <div><h3>${S.variables}</h3><table id="vars"></table><div id="warn" style="opacity:.6;font-size:11px;margin-top:6px"></div></div>
  <details id="arrays" hidden open><summary>${S.arrays}</summary><div id="arrbody"></div></details>
  <details id="calls" hidden><summary>${S.calltree}</summary><div id="calltree"></div></details>
  <details id="tests" hidden><summary>${S.tests}</summary><div id="testbody"></div></details>
  <details id="cx" hidden><summary>${S.complexity}</summary><div id="cxbody"></div></details>
  <details id="trace"><summary>${S.trace}<span id="tracecount"></span></summary>
    <div id="tracewrap"><table id="tracetable"></table></div></details>
</div>
<script>const S = ${JSON.stringify(S).replace(/</g, '\\u003c')};${SCRIPT}</script></body></html>`;
