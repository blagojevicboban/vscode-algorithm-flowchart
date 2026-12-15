// The worker thread does the heavy work: the host event loop keeps running meanwhile.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {Runner} = require('../src/runner.js');
const {pathToFileURL} = require('node:url');

test('runner: a heavy test run does not block the host, and the answer is right', async() => {
    const esbuild = require('esbuild');
    const os = require('node:os');
    const out = path.join(os.tmpdir(), `algfc-r-${process.pid}.mjs`);
    await esbuild.build({entryPoints: [path.join(__dirname, '..', 'src', 'engine.js')], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'silent'});
    const {convert} = await import(pathToFileURL(out).href);
    const loop = convert('x = 1\nwhile x > 0:\n    x = x + 1\n', 'python').program;
    const runner = new Runner(path.join(__dirname, '..', 'dist', 'worker.js'));
    try {
        await runner.call('load', {program: loop});
        let beats = 0;
        const beat = setInterval(() => { beats++; }, 5);
        const started = Date.now();
        const res = await runner.call('tests', {tests: Array.from({length: 6}, () => ({inputs: '', expected: ''}))});
        clearInterval(beat);
        const ms = Date.now() - started;
        assert.equal(res.length, 6);
        assert.ok(res.every((r) => r.error), 'the step limit stops every endless loop');
        assert.ok(beats >= ms / 50, `host kept running: ${beats} beats in ${ms} ms`);
        // The session lives in the worker: step, tick and back.
        const p = convert('n = int(input())\ns = 0\nfor i in range(1, n + 1):\n    s = s + i\nprint(s)\n', 'python').program;
        await runner.call('load', {program: p});
        const r = await runner.call('tick', {n: 5000, inputs: ['4'], stopIds: []});
        assert.equal(r.view.state, 'done');
        assert.match(r.view.out, /10\n$/);
        assert.deepEqual(r.inputs, ['4']);
        const b = await runner.call('back', {});
        assert.equal(b.view.state, 'running');
    } finally {
        await runner.stop();
    }
});
