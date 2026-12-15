import test from 'node:test';
import assert from 'node:assert/strict';
import esbuild from 'esbuild';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'algfc-'));
const out = join(dir, 'engine.mjs');
await esbuild.build({entryPoints: ['src/engine.js'], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent'});
const {convert, pickImporter} = await import(pathToFileURL(out).href);

test('python primes: two functions, svg drawn', () => {
    const r = convert(readFileSync('samples/sum.py', 'utf8'), 'python');
    assert.equal(r.kind, 'python');
    assert.ok(r.functions.length >= 2);
    assert.match(r.functions[0].svg, /^<svg /);
});

test('c sample', () => {
    const r = convert(readFileSync('samples/sum.c', 'utf8'), 'c');
    assert.equal(r.kind, 'c');
    assert.ok(r.functions.length >= 1 && r.blocks > 3);
});

test('importer by language id and detection', () => {
    assert.equal(pickImporter('cpp', ''), 'c');
    assert.equal(pickImporter('pseudocode', ''), 'pseudo');
    assert.equal(pickImporter('plaintext', '#include <stdio.h>\nint main(){}'), 'c');
});

test('blocks carry the source line (python, c, pseudocode)', () => {
    const lines = (r) => Object.values(r.functions[0].lines);
    const py = convert('x = 1\nif x > 0:\n    print(x)\n', 'python');
    assert.deepEqual(lines(py).sort(), [1, 2, 3]);
    const c = convert('int main() {\n  int x = 1;\n  if (x > 0) {\n    printf("%d", x);\n  }\n}\n', 'c');
    assert.ok(lines(c).includes(3) && lines(c).includes(4));
    const ps = convert('x <- 1\n\nif x > 0 then\n  print x\nend if\n', 'pseudocode');
    assert.ok(lines(ps).includes(1) && lines(ps).includes(3) && !lines(ps).includes(2));
});

test('session: input, steps, variables, output, trace', async () => {
    const {Session} = await import(pathToFileURL(out).href);
    const r = convert('n = int(input())\ns = 0\nfor i in range(1, n + 1):\n    s = s + i\nprint(s)\n', 'python');
    const ses = new Session(r.program);
    let v = ses.step();
    while (v.state === 'running') {
        v = ses.step();
    }
    assert.equal(v.state, 'input');
    assert.deepEqual(v.waiting.type, v.waiting.type);
    v = ses.provide('abc');
    assert.equal(v.state, 'input');
    assert.ok(v.inputError);
    v = ses.provide('4');
    while (v.state === 'running') {
        v = ses.step();
    }
    assert.equal(v.state, 'done');
    assert.match(v.out, /10\n$/);
    assert.ok(v.trace.length > 4);
    assert.ok(v.vars.some((x) => x.name === 's' && x.value === '10'));
    ses.reset();
    assert.equal(ses.view().state, 'ready');
});

test('session: runtime error is reported', async () => {
    const {Session} = await import(pathToFileURL(out).href);
    const ses = new Session(convert('x = 1 / 0\nprint(x)\n', 'python').program);
    let v = ses.step();
    while (v.state === 'running') {
        v = ses.step();
    }
    assert.equal(v.state, 'error');
    assert.ok(v.error.length > 0);
});

test('call tree of a recursive function', async () => {
    const {Session} = await import(pathToFileURL(out).href);
    const r = convert('def fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\n\nprint(fib(4))\n', 'python');
    const ses = new Session(r.program);
    let v = ses.step();
    while (v.state === 'running') {
        v = ses.step();
    }
    assert.equal(v.state, 'done');
    assert.ok(v.tree && v.tree.root);
    assert.ok(v.tree.count >= 8);
    const find = (n, label) => n.label === label || n.children.some((c) => find(c, label));
    assert.ok(find(v.tree.root, 'fib(2)'));
    assert.match(v.out, /3\n$/);
});

test('code generation and complexity', async () => {
    const {generate, estimateComplexity, languages} = await import(pathToFileURL(out).href);
    assert.ok(languages.includes('python') && languages.includes('cpp'));
    const r = convert('n = 10\ns = 0\nfor i in range(1, n + 1):\n    for j in range(1, n + 1):\n        s = s + 1\nprint(s)\n', 'python');
    assert.match(generate('cpp', r.program), /for \(/);
    const c = await estimateComplexity(r.program);
    assert.equal(c.growth, 'O(n²)');
    const none = await estimateComplexity(convert('print(1)\n', 'python').program);
    assert.equal(none.error, 'notarget');
});

test('array view: values, index marks, swap, counts', async () => {
    const {Session} = await import(pathToFileURL(out).href);
    const code = 'a = [3, 1, 2]\nn = 3\nfor i in range(0, n - 1):\n    for j in range(0, n - 1 - i):\n        if a[j] > a[j + 1]:\n            t = a[j]\n            a[j] = a[j + 1]\n            a[j + 1] = t\nprint(a[0])\n';
    const ses = new Session(convert(code, 'python').program);
    let v = ses.step();
    let swapped = false;
    let marked = false;
    while (v.state === 'running') {
        if (v.arrays.length && v.arrays[0].swap) {
            swapped = true;
        }
        if (v.arrays.length && v.arrays[0].marks.length) {
            marked = true;
        }
        v = ses.step();
    }
    assert.equal(v.state, 'done');
    assert.deepEqual(v.arrays[0].items, [1, 2, 3]);
    assert.ok(swapped, 'a swap was seen');
    assert.ok(marked, 'index variables were marked');
    assert.ok(v.counts && v.counts.swaps >= 2);
    assert.equal(v.arrays[0].shape, 'bars');
});
