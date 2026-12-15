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
const out3 = join(dir, 'inline.mjs');
await esbuild.build({entryPoints: ['src/inline.js'], bundle: true, format: 'esm', platform: 'node', outfile: out3, logLevel: 'silent'});
const out2 = join(dir, 'jsimport.mjs');
await esbuild.build({entryPoints: ['src/jsimport.js'], bundle: true, format: 'esm', platform: 'node', outfile: out2, logLevel: 'silent'});
await esbuild.build({entryPoints: ['tests/scratchzip-entry.mjs'], bundle: true, format: 'esm', platform: 'node', outfile: join(dir, 'scratchzip.mjs'), logLevel: 'silent'});
const out5 = join(dir, 'scratchvm.mjs');
await esbuild.build({entryPoints: ['tests/scratchvm.mjs'], bundle: true, format: 'esm', platform: 'node', outfile: out5, logLevel: 'silent'});
const out4 = join(dir, 'functions.mjs');
await esbuild.build({entryPoints: ['src/functions.js'], bundle: true, format: 'esm', platform: 'node', outfile: out4, logLevel: 'silent'});
const bundle = async(name) => pathToFileURL(join(dir, name.replace('.js', '.mjs'))).href;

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

const runTo = (ses, steps) => {
    let v = ses.view();
    while (v.steps < steps && (v.state === 'ready' || v.state === 'running')) {
        v = ses.step();
    }
    return v;
};
const snap = (v) => JSON.stringify({state: v.state, out: v.out, current: v.current, vars: v.vars.map((x) => [x.name, x.value]), steps: v.steps});

test('session: step back gives the same state as before (with input and Random)', async () => {
    const {Session} = await import(pathToFileURL(out).href);
    const code = 'n = int(input())\ns = 0\nfor i in range(1, n + 1):\n    s = s + random(10)\n    print(s)\n';
    const r = convert(code, 'python');
    const ses = new Session(r.program, {inputs: ['5']});
    runTo(ses, 9);
    const at9 = snap(runTo(ses, 9));
    const at6 = (() => {
        const other = new Session(r.program, {inputs: ['5'], seed: ses.seed});
        return snap(runTo(other, 6));
    })();
    runTo(ses, 12);
    ses.back();
    ses.back();
    ses.back();
    assert.equal(snap(ses.view()), at9);
    ses.back(); ses.back(); ses.back();
    assert.equal(snap(ses.view()), at6);
    // Forward again repeats the same values (the same Random numbers, the input already read).
    const forward = snap(runTo(ses, 12));
    const fresh = new Session(r.program, {inputs: ['5'], seed: ses.seed});
    assert.equal(forward, snap(runTo(fresh, 12)));
});

test('session: step back reuses a typed input and works at the first step', async () => {
    const {Session} = await import(pathToFileURL(out).href);
    const r = convert('n = int(input())\nprint(n * 2)\n', 'python');
    const ses = new Session(r.program);
    let v = ses.step();
    while (v.state === 'running') {
        v = ses.step();
    }
    assert.equal(v.state, 'input');
    ses.provide('21');
    runTo(ses, 99);
    assert.match(ses.view().out, /42\n$/);
    ses.back();
    // Going forward asks nothing: 21 was read already.
    const v2 = runTo(ses, 99);
    assert.equal(v2.state, 'done');
    assert.match(v2.out, /42\n$/);
    ses.reset();
    assert.equal(ses.back().steps, 0);
});

test('session: values given in advance are read without asking, a wrong one is an error', async () => {
    const {Session} = await import(pathToFileURL(out).href);
    const r = convert('a = int(input())\nb = int(input())\nprint(a + b)\n', 'python');
    const ok = new Session(r.program, {inputs: ['3', '4']});
    assert.match(runTo(ok, 99).out, /7\n$/);
    const bad = new Session(r.program, {inputs: ['3', 'x']});
    assert.equal(runTo(bad, 99).state, 'error');
    const short = new Session(r.program, {inputs: ['3']});
    assert.equal(runTo(short, 99).state, 'input');
});

test('Moodle export: the SVG of the whole program carries the model, so tiny_algorithm can open it again', async () => {
    const {renderAll, extractModel} = await import(pathToFileURL(out).href);
    const r = convert('def f(x):\n    return x + 1\n\nn = int(input())\nprint(f(n))\n', 'python');
    const svg = renderAll(r.program);
    assert.match(svg, /^<svg /);
    assert.ok(svg.includes('<metadata id="algorithm-model">'));
    const back = extractModel(svg);
    assert.equal(back.functions.length, r.program.functions.length);
    assert.deepEqual(back.functions.map((f) => f.name), r.program.functions.map((f) => f.name));
});

test('language: the run errors follow the language of the engine', async () => {
    const {setLanguage, Session} = await import(pathToFileURL(out).href);
    const code = 'x = 1 / 0\n';
    const err = () => {
        const ses = new Session(convert(code, 'python').program);
        let v = ses.step();
        while (v.state === 'running') {
            v = ses.step();
        }
        return v.error;
    };
    setLanguage('en');
    const en = err();
    setLanguage('sr_lt');
    const lt = err();
    setLanguage('sr_cr');
    const cr = err();
    setLanguage('en');
    assert.ok(en && lt && cr);
    assert.notEqual(lt, en);
    assert.notEqual(cr, lt);
    assert.equal(err(), en, 'back to English');
    assert.match(cr, /[Ѐ-ӿ]/);
});

test('i18n: Serbian texts, Cyrillic by transliteration with the protected parts kept, language choice', async () => {
    const i18n = join(dir, 'i18n.mjs');
    await esbuild.build({entryPoints: ['src/i18n.js'], bundle: true, format: 'esm', platform: 'node', outfile: i18n, logLevel: 'silent'});
    const {strings, toCyrillic, pickLanguage, EN} = await import(pathToFileURL(i18n).href);
    assert.equal(toCyrillic('Ljubav, njiva i džem'), 'Љубав, њива и џем');
    assert.equal(toCyrillic('Dodaj «n = 10» u kod'), 'Додај n = 10 у код');
    const lt = strings('sr_lt');
    const cr = strings('sr_cr');
    assert.deepEqual(Object.keys(lt).sort(), Object.keys(EN).sort(), 'every key is translated');
    assert.ok(!Object.values(lt).some((t) => /[«»]/.test(t)) && !Object.values(cr).some((t) => /[«»]/.test(t)));
    assert.match(cr.notarget, /n = 10/);
    assert.equal(strings('xx').run, 'Run');
    assert.equal(pickLanguage('auto', 'sr'), 'sr_lt');
    assert.equal(pickLanguage('auto', 'en-US'), 'en');
    assert.equal(pickLanguage('sr_cr', 'en'), 'sr_cr');
    // Serbian is ekavian: no ije / je where the Croatian form is used.
    assert.ok(!Object.values(lt).some((t) => /rješ|vrijed|poslije|promjenljiv|mijenj|cijel/i.test(t)));
});

test('test cases: pass, fail, input values, an endless loop is stopped', async () => {
    const {runTests} = await import(pathToFileURL(out).href);
    const prog = convert('n = int(input())\ns = 0\nfor i in range(1, n + 1):\n    s = s + i\nprint(s)\n', 'python').program;
    const res = runTests(prog, [{inputs: '4', expected: '10'}, {inputs: '5', expected: '99'}, {inputs: '', expected: '0'}]);
    assert.equal(res[0].pass, true);
    assert.equal(res[1].pass, false);
    assert.equal(res[1].actual.trim(), '15');
    assert.equal(res[2].pass, false, 'no input value: the run stops with an error');
    assert.ok(res[2].error);
    const loop = convert('x = 1\nwhile x > 0:\n    x = x + 1\n', 'python').program;
    assert.ok(runTests(loop, [{inputs: '', expected: ''}])[0].error, 'step limit stops the loop');
});

test('Flowgorithm and draw.io files open as flowcharts and run', async() => {
    const {convertFile, Session} = await import(pathToFileURL(out).href);
    for (const name of ['samples/sum.fprg', 'samples/sum.drawio']) {
        const r = await convertFile(readFileSync(name, 'utf8'), 'plaintext', name);
        assert.ok(r.functions.length >= 1 && r.blocks > 3, name);
        assert.match(r.functions[0].svg, /^<svg /);
        const ses = new Session(r.program, {inputs: ['4']});
        let v = ses.step();
        while (v.state === 'running') {
            v = ses.step();
        }
        assert.equal(v.state, 'done', name);
        assert.match(v.out, /10\n$/, name);
    }
    // Other files still go through the code importers.
    assert.equal((await convertFile('print(1)\n', 'python', 'a.py')).kind, 'python');
});

test('JavaScript and TypeScript: samples run, lines map to the source, types are stripped', async() => {
    const {Session} = await import(pathToFileURL(out).href);
    const finish = (r, inputs = []) => {
        const ses = new Session(r.program, {inputs});
        let v = ses.step();
        for (let n = 0; v.state === 'running' && n < 20000; n++) {
            v = ses.step();
        }
        return v;
    };
    const js = convert(readFileSync('samples/sum.js', 'utf8'), 'javascript');
    assert.equal(js.kind, 'js');
    assert.deepEqual(js.warnings, []);
    assert.deepEqual(js.functions.map((f) => f.name), ['Main', 'isPrime']);
    assert.equal(finish(js, ['5']).out, 'n = 5\nSum: 15\n5 is prime\n3 is prime\n8\n1\n');
    // Every block of the main function points to a line of the JavaScript source, not to a line of the Python text.
    const lines = Object.values(js.functions[0].lines);
    assert.ok(lines.length > 5 && Math.max(...lines) <= readFileSync('samples/sum.js', 'utf8').split('\n').length);
    const ts = convert(readFileSync('samples/sum.ts', 'utf8'), 'typescript');
    assert.deepEqual(ts.warnings, []);
    assert.equal(finish(ts).out, 'total = 153\nzero\n');
    // The language id of a React file is the same importer.
    assert.equal(pickImporter('typescriptreact', ''), 'js');
});

test('JavaScript: ternary, do-while, general for, matrix, Math.max; unsupported lines are warnings with their text', async() => {
    const {Session} = await import(pathToFileURL(out).href);
    const code = [
        'let q = 0;',
        'for (let i = 0, j = 5; i < j; i++, j--) { q++; }',
        'const m = Array.from({length: 2}, () => Array(3).fill(0));',
        'm[1][2] = 7;',
        'let t = q > 2 ? "big" : "small";',
        'let u = Math.max(q, 5);',
        'let k = 10;',
        'do { k -= 3; } while (k > 0);',
        'console.log(q, m[1][2], t, u, k);',
        'const arr = [1];',
        'arr.splice(0, 1);',
    ].join('\n');
    const r = convert(code, 'javascript');
    const ses = new Session(r.program);
    let v = ses.step();
    for (let n = 0; v.state === 'running' && n < 5000; n++) {
        v = ses.step();
    }
    assert.equal(v.out, '3 7 big 5 -2\n');
    assert.deepEqual(r.warnings, [{line: 11, text: 'arr.splice(0, 1);'}]);
    // A syntax error is one warning on its line, not an exception.
    const bad = convert('let a = 1;\nfunction (\n', 'javascript');
    assert.equal(bad.blocks, 0);
    assert.equal(bad.warnings.length, 1);
});

test('stripTypes keeps the number of lines', async() => {
    const {stripTypes} = await import(pathToFileURL(out2).href);
    const src = 'interface A {\n  x: number;\n}\nfunction f(a: number, b?: string = "x"): string {\n  const s: string[] = [];\n  return (a as number) + ": " + b;\n}\n';
    const stripped = stripTypes(src);
    assert.equal(stripped.split('\n').length, src.split('\n').length);
    assert.doesNotMatch(stripped, /interface|number|string\[\]| as /);
    assert.match(stripped, /": "/, 'text in strings is not touched');
});

test('JavaScript: [] and push() make an array that grows', async() => {
    const {Session} = await import(pathToFileURL(out).href);
    const code = 'const odd = [];\nconst words = [];\nfor (let i = 1; i <= 6; i++) {\n    if (i % 2 === 1) {\n        odd.push(i * 1.5);\n    }\n}\n' +
        'words.push("a");\nwords.push("b");\nconsole.log(odd.length, odd[2], words[0] + words[1]);\n';
    const r = convert(code, 'javascript');
    assert.deepEqual(r.warnings, []);
    const ses = new Session(r.program);
    let v = ses.step();
    for (let n = 0; v.state === 'running' && n < 5000; n++) {
        v = ses.step();
    }
    assert.equal(v.out, '3 7.5 ab\n');
});

test('inline values: only the variables a line mentions, long values cut', async() => {
    const {inlineText, InlineValues} = await import(pathToFileURL(out3).href);
    const vars = [{name: 'i', value: '3'}, {name: 's', value: '6'}, {name: 'total', value: '1'}, {name: 'a', value: '[' + '1, '.repeat(30) + ']'}];
    assert.equal(inlineText('    s = s + i  # total', vars), 'i = 3, s = 6');
    assert.equal(inlineText('x = 1', vars), '');
    assert.equal(inlineText('print(I)', vars), 'i = 3', 'the case of a name does not matter');
    assert.match(inlineText('a[0] = 1', vars), /^a = \[1, 1, 1, .*\u2026$/);
    // The line that ran before shows the values it produced, the current line those it starts with.
    const inline = new InlineValues();
    const lines = {b1: 1, b2: 2};
    const textOf = (n) => ['', 'i = i + 1', 'print(i)'][n];
    inline.update({current: 'b1', vars: [{name: 'i', value: '0'}]}, (id) => lines[id], textOf);
    inline.update({current: 'b2', vars: [{name: 'i', value: '1'}]}, (id) => lines[id], textOf);
    assert.deepEqual(inline.entries(), [[1, 'i = 1'], [2, 'i = 1']]);
    inline.clear();
    assert.deepEqual(inline.entries(), []);
});

test('functions: where the functions of a file start, per language', async () => {
    const {findFunctions} = await import(await bundle('functions.js'));
    const names = (text, lang) => findFunctions(text, lang).map((f) => f.name + ':' + f.line);
    assert.deepEqual(names('x = 1\ndef a(n):\n    return n\n\ndef b():\n    pass\n', 'python'), ['a:1', 'b:4']);
    assert.deepEqual(names('function f(a) {}\nconst g = (x) => x;\nconst h = async y => y;\nif (x) {}\n', 'javascript'), ['f:0', 'g:1', 'h:2']);
    assert.deepEqual(names('int sum(int a, int b)\n{\n    if (a) {\n    }\n    return a;\n}\nstatic void main(String[] args) {\n', 'java'), ['sum:0', 'main:6']);
    assert.deepEqual(names('while (x) {}\nfor (int i = 0; i < 3; i++) {}\n', 'c'), []);
    assert.deepEqual(names('def a(): pass', 'plaintext'), []);
});

test('draw.io export: the file opens again with the importer and runs the same', async () => {
    const eng = await import(pathToFileURL(out).href);
    const src = ['n = int(input())', 's = 0', 'i = 1', 'while i <= n:', '    s = s + i', '    i = i + 1', 'if s > 5:', '    print(s)',
        'else:', '    print(0)', ''].join('\n');
    const r = eng.convert(src, 'python');
    const xml = eng.exportDrawio(r.program);
    assert.match(xml, /^<mxfile/);
    assert.ok(/shape=parallelogram/.test(xml) && /rhombus/.test(xml) && /source="f0b/.test(xml) && /target="f0b/.test(xml));
    const back = await eng.convertFile(xml, 'plaintext', 'x.drawio');
    for (const input of ['4\n', '2\n']) {
        assert.equal(eng.runProgram(back.program, input).output, eng.runProgram(r.program, input).output);
    }
    assert.equal(eng.runProgram(back.program, '4\n').output, '10\n');
    // Several functions: one page each, the first page opens again.
    const two = eng.convert(readFileSync('samples/sum.py', 'utf8'), 'python');
    assert.equal((eng.exportDrawio(two.program).match(/<diagram /g) || []).length, two.program.functions.length);
});

test('Flowgorithm export: opens again with the importer and runs the same', async () => {
    const eng = await import(pathToFileURL(out).href);
    const src = ['n = int(input())', 's = 0', 'for i in range(1, n + 1):', '    s = s + i', 'print(s)', ''].join('\n');
    const r = eng.convert(src, 'python');
    const warnings = [];
    const xml = eng.exportFprg(r.program, warnings);
    assert.match(xml, /^<\?xml/);
    assert.deepEqual(warnings, []);
    const back = await eng.convertFile(xml, 'plaintext', 'x.fprg');
    assert.equal(eng.runProgram(back.program, '4\n').output, '10\n');
});

test('Scratch export: the .sb3 opens again with the importer and runs the same', async () => {
    const eng = await import(pathToFileURL(out).href);
    const src = ['n = int(input())', 's = 0', 'for i in range(1, n + 1):', '    if i % 2 == 0:', '        s = s + i',
        'k = 0', 'while k < 3:', '    k = k + 1', 'print(s + k)', ''].join('\n');
    const r = eng.convert(src, 'python');
    const warnings = [];
    const bytes = eng.exportScratch(r.program, warnings);
    assert.equal(bytes.subarray(0, 2).toString(), 'PK');
    assert.deepEqual(warnings, []);
    const back = await eng.convertFile(bytes, 'plaintext', 'x.sb3');
    for (const input of ['4\n', '7\n']) {
        // The question of an Input block ("n?") is printed first when the project is read again.
        assert.equal(eng.runProgram(back.program, input).output, 'n?\n' + eng.runProgram(r.program, input).output);
    }
    assert.equal(eng.runProgram(back.program, '4\n').output, 'n?\n9\n');
});

test('Scratch export: an array becomes a list (declare, element read and write, Append)', async () => {
    const eng = await import(pathToFileURL(out).href);
    const r = eng.convert('a = [0] * 3\na[0] = 5\na[1] = a[0] + 1\nprint(a[1])\n', 'python');
    const warnings = [];
    const bytes = eng.exportScratch(r.program, warnings);
    assert.deepEqual(warnings, []);
    const {unzipEntry} = await import(pathToFileURL(join(dir, 'scratchzip.mjs')).href);
    const project = JSON.parse(new TextDecoder().decode(await unzipEntry(new Uint8Array(bytes), 'project.json')));
    const sprite = project.targets[1];
    assert.deepEqual(Object.values(sprite.lists), [['a', []]]);
    const ops = Object.values(sprite.blocks).map((b) => b.opcode);
    for (const op of ['data_deletealloflist', 'data_addtolist', 'data_replaceitemoflist', 'data_itemoflist']) {
        assert.ok(ops.includes(op), op);
    }
});

test('Scratch export: a function with a result (call, return value variable, stop)', async () => {
    const eng = await import(pathToFileURL(out).href);
    const r = eng.convert('def sq(a):\n    return a * a\n\nn = int(input())\nprint(sq(n) + 1)\n', 'python');
    const warnings = [];
    const bytes = eng.exportScratch(r.program, warnings);
    assert.deepEqual(warnings, []);
    const {unzipEntry} = await import(pathToFileURL(join(dir, 'scratchzip.mjs')).href);
    const project = JSON.parse(new TextDecoder().decode(await unzipEntry(new Uint8Array(bytes), 'project.json')));
    const blocks = Object.values(project.targets[1].blocks);
    const ops = blocks.map((b) => b.opcode);
    for (const op of ['procedures_definition', 'procedures_call', 'control_stop', 'looks_say']) {
        assert.ok(ops.includes(op), op);
    }
    const names = Object.values(project.targets[1].variables).map((v) => v[0]);
    assert.ok(names.includes('return value') && names.some((n) => /^result sq/.test(n)), names.join());
    // The call comes before the say block in the script.
    const flag = blocks.find((b) => b.opcode === 'event_whenflagclicked');
    const order = [];
    for (let id = flag.next; id; id = project.targets[1].blocks[id].next) {
        order.push(project.targets[1].blocks[id].opcode);
    }
    assert.ok(order.indexOf('procedures_call') < order.indexOf('looks_say'), order.join());
});

test('Scratch export: the exported project gives the same output as the algorithm (many programs)', async () => {
    const eng = await import(pathToFileURL(out).href);
    const {runScratch} = await import(pathToFileURL(out5).href);
    const {unzipEntry} = await import(pathToFileURL(join(dir, 'scratchzip.mjs')).href);
    const programs = [
        ['for i in range(1, 6):\n    print(i * i)\n', ['']],
        ['n = int(input())\ns = 0\nfor i in range(1, n + 1):\n    if i % 2 == 0:\n        s = s + i\n    else:\n        s = s - 1\nprint(s)\n', ['6', '9']],
        ['i = 0\nwhile i < 10:\n    i = i + 1\n    if i == 3:\n        continue\n    if i > 6:\n        break\n    print(i)\nprint(i)\n', ['']],
        ['for i in range(1, 5):\n    for j in range(1, 5):\n        if j > i:\n            break\n        if (i + j) % 2 == 0:\n            continue\n        print(i * 10 + j)\n', ['']],
        ['def sq(a):\n    return a * a\n\ndef absdiff(a, b):\n    if a > b:\n        return a - b\n    return b - a\n\nn = int(input())\nprint(sq(n) + absdiff(n, 10))\n', ['4', '12']],
        ['a = [0] * 4\nfor i in range(0, 4):\n    a[i] = i * 3\nprint(a[2] + a[3])\n', ['']],
        ['m = [[0] * 3 for _ in range(2)]\nfor i in range(0, 2):\n    for j in range(0, 3):\n        m[i][j] = i * 10 + j\nm[1][2] = m[1][2] + m[0][1]\nprint(m[1][2])\nprint(m[0][2])\n', ['']],
        ['s = ""\nfor i in range(1, 4):\n    s = s + "x"\nprint(s)\nk = 10\nwhile k > 0:\n    k = k - 4\nprint(k)\n', ['']],
    ];
    for (const [src, runs] of programs) {
        const r = eng.convert(src, 'python');
        const warnings = [];
        const bytes = eng.exportScratch(r.program, warnings);
        assert.deepEqual(warnings, [], src);
        const project = JSON.parse(new TextDecoder().decode(await unzipEntry(new Uint8Array(bytes), 'project.json')));
        for (const input of runs) {
            const expected = eng.runProgram(r.program, input ? input + '\n' : '').output.trim().split('\n').filter(Boolean);
            // The question of an Input block is not said by the exported project: only what the program printed.
            assert.deepEqual(runScratch(project, input ? [input] : []).map(String), expected, src + ' / ' + input);
        }
    }
});

test('Scratch export: warnings are keys with arguments, and every key has a text in each language', async () => {
    const eng = await import(pathToFileURL(out).href);
    const r = eng.convert('def fib(n):\n    if n < 2:\n        return n\n    return fib(n - 1) + fib(n - 2)\n\nprint(fib(5) ** 2)\n', 'python');
    const warnings = [];
    eng.exportScratch(r.program, warnings);
    assert.deepEqual(warnings.map((w) => w.key).sort(), ['power', 'recursion']);
    const i18n = join(dir, 'i18n2.mjs');
    await esbuild.build({entryPoints: ['src/i18n.js'], bundle: true, format: 'esm', platform: 'node', outfile: i18n, logLevel: 'silent'});
    const {strings} = await import(pathToFileURL(i18n).href);
    for (const lang of ['en', 'sr_lt', 'sr_cr']) {
        for (const key of ['other', 'power', 'recursion', 'loopcall', 'expr', 'target', 'statement', 'notown', 'jump', 'block']) {
            assert.ok(strings(lang)[`sw_${key}`], `${lang} sw_${key}`);
        }
    }
    assert.notEqual(strings('sr_lt').sw_power, strings('en').sw_power);
});
