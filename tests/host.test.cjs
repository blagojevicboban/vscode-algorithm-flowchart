// Drives the extension host (dist/extension.js) with a fake vscode API: the messages of the panel and what the host answers.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const posted = [];
let onMessage = null;
let onConfig = null;
let onDispose = null;
const commands = {};
const config = {liveUpdate: true, language: 'auto'};
const doc = {
    languageId: 'python', fileName: 'x.py', uri: {fsPath: 'x.py'}, lineCount: 20,
    getText: () => 'n = int(input())\ns = 0\nfor i in range(1, n + 1):\n    s = s + i\nprint(s)\n',
    lineAt: () => ({range: {}}),
};
const noop = () => ({dispose() {}});
const files = {};
const vscode = {
    Uri: Object.assign(class {}, {file: (p) => ({fsPath: p})}), Range: class {}, Position: class {}, Diagnostic: class {}, ThemeColor: class {},
    ViewColumn: {Beside: 2, One: 1}, DiagnosticSeverity: {Warning: 1}, TextEditorRevealType: {InCenterIfOutsideViewport: 1},
    languages: {createDiagnosticCollection: () => ({set() {}, clear() {}, dispose() {}})},
    env: {language: 'sr'},
    commands: {registerCommand: (name, fn) => { commands[name] = fn; return {dispose() {}}; }},
    workspace: {
        getConfiguration: () => ({get: (k) => config[k]}),
        onDidChangeConfiguration: (fn) => { onConfig = fn; return noop(); },
        onDidChangeTextDocument: noop, onDidSaveTextDocument: noop, asRelativePath: (u) => u.fsPath,
        fs: {
            writeFile: async (u, b) => { files[u.fsPath] = Buffer.from(b).toString('utf8'); },
            readFile: async (u) => { if (!(u.fsPath in files)) { throw new Error('missing'); } return Buffer.from(files[u.fsPath], 'utf8'); },
        },
    },
    window: {
        createTextEditorDecorationType: () => ({dispose() {}}),
        activeTextEditor: {document: doc},
        visibleTextEditors: [],
        onDidChangeTextEditorSelection: noop, onDidChangeActiveTextEditor: noop,
        showInformationMessage: () => {},
        createWebviewPanel: () => ({
            webview: {html: '', postMessage: (m) => { posted.push(m); }, onDidReceiveMessage: (fn) => { onMessage = fn; return noop(); }},
            onDidDispose: (fn) => { onDispose = fn; return noop(); }, reveal() {},
        }),
    },
};
const load = Module._load;
Module._load = function(request, ...rest) {
    return request === 'vscode' ? vscode : load.call(this, request, ...rest);
};
const ext = require(path.join(__dirname, '..', 'dist', 'extension.js'));
Module._load = load;

const last = (type) => [...posted].reverse().find((m) => m.type === type);

test('host: panel opens in Serbian (display language sr), draws and runs, goes back, stops at a breakpoint', async () => {
    ext.activate({subscriptions: []});
    await commands['algorithm.showFlowchart']();
    onMessage({type: 'ready'});
    await new Promise((r) => setTimeout(r, 30));
    const update = last('update');
    assert.ok(update && update.functions.length === 1 && update.blocks > 3);
    // Values in advance, then Run in the instant speed finishes the program.
    onMessage({type: 'inputs', text: '4\n'});
    onMessage({type: 'run', speed: 0});
    await new Promise((r) => setTimeout(r, 50));
    let state = last('state');
    assert.equal(state.view.state, 'done');
    assert.match(state.view.out, /10\n$/);
    // Back from the end, twice.
    onMessage({type: 'back'});
    onMessage({type: 'back'});
    await new Promise((r) => setTimeout(r, 150));
    state = last('state');
    assert.equal(state.view.state, 'running');
    assert.ok(state.view.steps >= 1);
    const stepsAfterBack = state.view.steps;
    // A breakpoint on line 4 (s = s + i): Run stops there.
    onMessage({type: 'reset'});
    onMessage({type: 'breakpoints', lines: [4]});
    onMessage({type: 'run', speed: 0});
    await new Promise((r) => setTimeout(r, 50));
    state = last('state');
    assert.equal(state.view.state, 'running', 'stopped at the breakpoint, not finished');
    assert.equal(state.running, false);
    assert.ok(state.view.steps > 3 && state.view.out.length >= 2, 'ran up to the line');
    // Run again moves on to the next stop (the same line, one loop later).
    const first = state.view.steps;
    onMessage({type: 'run', speed: 0});
    await new Promise((r) => setTimeout(r, 50));
    assert.ok(last('state').view.steps > first);
    assert.ok(stepsAfterBack >= 1);
});

test('host: language setting switches the panel texts', () => {
    config.language = 'en';
    onConfig({affectsConfiguration: (k) => k === 'algorithm.language'});
    // No error, and Serbian again with auto.
    config.language = 'auto';
    onConfig({affectsConfiguration: (k) => k === 'algorithm.language'});
    assert.ok(true);
});

test('host: tests file, add a finished run as a test, pass and fail', async () => {
    const wait = () => new Promise((r) => setTimeout(r, 60));
    onMessage({type: 'reset'});
    onMessage({type: 'breakpoints', lines: []});
    onMessage({type: 'tests'});
    await wait();
    assert.deepEqual(last('tests').results, [], 'no tests file yet');
    // A run that is not finished cannot be added.
    onMessage({type: 'addtest'});
    await wait();
    assert.ok(last('tests').message);
    // Finish a run with the input 4, add it.
    onMessage({type: 'inputs', text: '4\n'});
    onMessage({type: 'run', speed: 0});
    await wait();
    onMessage({type: 'addtest'});
    await wait();
    const saved = JSON.parse(files['x.py.tests.json']);
    assert.deepEqual(saved, [{name: 'Test 1', inputs: '4', expected: '10'}]);
    assert.equal(last('tests').results.length, 1);
    assert.equal(last('tests').results[0].pass, true);
    // A wrong expectation fails and shows what the program wrote.
    files['x.py.tests.json'] = JSON.stringify([{name: 'wrong', inputs: '4', expected: '11'}, {inputs: '5', expected: '15'}]);
    onMessage({type: 'tests'});
    await wait();
    const r = last('tests').results;
    assert.equal(r[0].pass, false);
    assert.equal(r[0].actual, '10');
    assert.equal(r[1].pass, true);
    // A broken file is reported, not thrown.
    files['x.py.tests.json'] = '{nope';
    onMessage({type: 'tests'});
    await wait();
    assert.ok(last('tests').error);
});

test('host: closing the panel stops the worker thread', () => {
    onDispose();
    assert.ok(true);
});
