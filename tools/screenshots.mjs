// Makes the screenshots of the README: the real panel page with the real state of a run, in a dark VS Code theme.
//   node tools/screenshots.mjs <outDir>      writes <outDir>/<name>.html, one per scenario
// The HTML files are then photographed with a headless browser (see tools/screenshots.ps1 or the README of the tools).
import esbuild from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const out = path.resolve(process.argv[2] || 'shots');
fs.mkdirSync(out, {recursive: true});
const built = path.join(out, '_engine.mjs');
await esbuild.build({
    stdin: {contents: "export * from './src/engine.js'; export {html} from './src/webview.js'; export {strings} from './src/i18n.js';", resolveDir: process.cwd()},
    bundle: true, format: 'esm', platform: 'node', outfile: built, logLevel: 'silent',
});
const {convert, Session, estimateComplexity, html, strings, setLanguage, runTests, normalize} = await import(pathToFileURL(built).href);

const THEME = `<style>:root{--vscode-font-family:'Segoe UI',Arial,sans-serif;--vscode-editor-font-family:Consolas,monospace;
--vscode-foreground:#cccccc;--vscode-editor-background:#1e1e1e;--vscode-panel-border:#3c3c3c;
--vscode-button-secondaryBackground:#3a3d41;--vscode-button-secondaryForeground:#ffffff;--vscode-button-background:#0e639c;
--vscode-button-foreground:#ffffff;--vscode-errorForeground:#f48771;--vscode-editor-findMatchHighlightBackground:rgba(234,92,0,.33);
--vscode-input-background:#3c3c3c;--vscode-input-foreground:#cccccc;}
body{background:#1e1e1e}</style>`;

const page = (messages, after = '', lang = 'en') => {
    let h = html(strings(lang)).replace('<script>', '<script>window.acquireVsCodeApi=()=>({postMessage(){},setState(){}});');
    h = h.replace('</head>', `${THEME}</head>`);
    const run = messages.map((m) => `window.dispatchEvent(new MessageEvent('message',{data:${JSON.stringify(m)}}));`).join('\n');
    return h.replace('</body>', `<script>${run}${after}</script></body>`);
};

const advance = (ses, until, max = 400) => {
    let v = ses.step();
    for (let k = 0; k < max && (v.state === 'running' || v.state === 'ready') && !until(v); k++) {
        v = ses.step();
    }
    return v;
};

const scenario = (name, code, lang, drive, extra = [], after = '', ui = 'en') => {
    setLanguage(ui);
    const r = convert(code, lang);
    const ses = new Session(r.program);
    drive(ses);
    const view = ses.view();
    const msgs = [{type: 'update', functions: r.functions, status: '', blocks: r.blocks}, {type: 'state', view, running: false}, ...extra];
    fs.writeFileSync(path.join(out, `${name}.html`), page(msgs, after, ui));
    console.log(name, view.state, 'step', view.steps);
};

const PRIMES = fs.readFileSync('samples/sum.py', 'utf8');
scenario('flowchart-run', PRIMES, 'python', (ses) => {
    let v = advance(ses, (x) => x.state === 'input');
    ses.provide('20');
    advance(ses, (x) => x.steps > 70 && x.out.split('\n').filter(Boolean).length >= 4);
}, [], "document.getElementById('calls').open = true;");

const SORT = 'a = [5, 2, 8, 1, 9, 3]\nn = 6\nfor i in range(0, n - 1):\n    for j in range(0, n - 1 - i):\n' +
    '        if a[j] > a[j + 1]:\n            t = a[j]\n            a[j] = a[j + 1]\n            a[j + 1] = t\nprint(a[0])\n';
scenario('arrays', SORT, 'python', (ses) => {
    let swaps = 0;
    advance(ses, (x) => {
        if (x.arrays.length && x.arrays[0].swap) {
            swaps++;
        }
        return swaps >= 2;
    }, 600);
});

const FIB = 'def fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\n\nprint(fib(5))\n';
scenario('calltree', FIB, 'python', (ses) => {
    advance(ses, (x) => x.steps > 22);
}, [], "document.getElementById('calls').open = true;");

const NESTED = 'n = 10\ns = 0\nfor i in range(1, n + 1):\n    for j in range(1, n + 1):\n        s = s + 1\nprint(s)\n';
const nested = convert(NESTED, 'python');
const cx = await estimateComplexity(nested.program);
scenario('complexity', NESTED, 'python', (ses) => {
    advance(ses, (x) => x.steps > 25);
}, [{type: 'complexity', ...cx}]);
// The Tests panel: the tests of samples/sum.py.tests.json and one that fails.
const cases = [...JSON.parse(fs.readFileSync('samples/sum.py.tests.json', 'utf8')),
    {name: 'primes up to 3, a wrong expectation', inputs: '3', expected: '2'}];
const ran = runTests(convert(PRIMES, 'python').program, cases);
scenario('tests', PRIMES, 'python', (ses) => {
    advance(ses, (x) => x.state === 'input');
    ses.provide('10');
    advance(ses, (x) => x.state === 'done', 2000);
}, [{type: 'tests', file: 'sum.py.tests.json', results: ran.map((r, i) => ({name: cases[i].name, pass: r.pass,
    actual: normalize(r.actual), expected: cases[i].expected, error: r.error}))}]);
// The same panel in Serbian (the texts of the diagram come from the Moodle plugin).
scenario('serbian', PRIMES, 'python', (ses) => {
    advance(ses, (x) => x.state === 'input');
    ses.provide('20');
    advance(ses, (x) => x.steps > 70 && x.out.split('\n').filter(Boolean).length >= 4);
}, [], "document.getElementById('calls').open = true;", 'sr_lt');
setLanguage('en');
fs.rmSync(built);
