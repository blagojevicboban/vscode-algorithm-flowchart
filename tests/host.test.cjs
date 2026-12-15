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
const SOURCE = ['n = int(input())', 's = 0', 'for i in range(1, n + 1):', '    s = s + i', 'print(s)', ''];
const decorations = [];
const doc = {
    languageId: 'python', fileName: 'x.py', uri: {fsPath: 'x.py'}, lineCount: 20,
    getText: () => SOURCE.join('\n'),
    lineAt: (i) => ({range: {line: i}, text: SOURCE[i]}),
};
const noop = () => ({dispose() {}});
let lensProvider = null;
const files = {};
const raw = {}; // The bytes of what was written (a Scratch project is binary).
let saveAs = null;
let made = null; // The last document created from a content (Open Scratch). // What the save dialog answers.
const warned = [];
const vscode = {
    Uri: Object.assign(class {}, {file: (p) => ({fsPath: p})}), Range: class {constructor(...a) { this.args = a; }}, Position: class {},
    CodeLens: class {constructor(range, command) { this.range = range; this.command = command; }},
    EventEmitter: class {constructor() { this.event = () => noop(); } fire() {}}, Diagnostic: class {}, ThemeColor: class {},
    ViewColumn: {Beside: 2, One: 1}, DiagnosticSeverity: {Warning: 1}, TextEditorRevealType: {InCenterIfOutsideViewport: 1},
    languages: {
        createDiagnosticCollection: () => ({set() {}, clear() {}, dispose() {}}),
        registerCodeLensProvider: (langs, p) => { lensProvider = p; return noop(); },
    },
    env: {language: 'sr'},
    commands: {registerCommand: (name, fn) => { commands[name] = fn; return {dispose() {}}; }},
    workspace: {
        getConfiguration: () => ({get: (k) => config[k]}),
        onDidChangeConfiguration: (fn) => { onConfig = fn; return noop(); },
        openTextDocument: async (arg) => {
            if (arg && typeof arg.content === 'string') {
                const lines = arg.content.split('\n');
                made = {languageId: arg.language, fileName: 'Untitled-1', uri: new vscode.Uri(), lineCount: lines.length, content: arg.content,
                    getText: () => arg.content, lineAt: (i) => ({range: {line: i}, text: lines[i]})};
            }
            return made;
        },
        onDidChangeTextDocument: noop, onDidSaveTextDocument: noop, asRelativePath: (u) => u.fsPath,
        fs: {
            stat: async (u) => { if (!(u.fsPath in files)) { throw new Error('missing'); } return {}; },
            writeFile: async (u, b) => { raw[u.fsPath] = Buffer.from(b); files[u.fsPath] = Buffer.from(b).toString('utf8'); },
            readFile: async (u) => {
                // The bytes as written, unless a test has put other text into files[...] since.
                if (u.fsPath in raw && (!(u.fsPath in files) || files[u.fsPath] === raw[u.fsPath].toString('utf8'))) {
                    return raw[u.fsPath];
                }
                if (!(u.fsPath in files)) {
                    throw new Error('missing');
                }
                return Buffer.from(files[u.fsPath], 'utf8');
            },
        },
    },
    window: {
        createTextEditorDecorationType: (opts) => ({opts, dispose() {}}),
        activeTextEditor: {document: doc},
        visibleTextEditors: [{document: doc, setDecorations: (type, list) => decorations.push({inline: Boolean(type.opts && type.opts.after), list}), revealRange() {}}],
        onDidChangeTextEditorSelection: noop, onDidChangeActiveTextEditor: noop,
        showInformationMessage: () => {}, showErrorMessage: () => {}, showWarningMessage: (m) => { warned.push(m); },
        showSaveDialog: async () => saveAs,
        showOpenDialog: async () => [{fsPath: 'a.sb3'}],
        showTextDocument: async () => {},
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
/** Wait (up to 10 s) until the condition holds: the worker thread answers when it answers, not after a fixed time. */
const until = async(cond) => {
    for (let i = 0; i < 1000 && !cond(); i++) {
        await new Promise((r) => setTimeout(r, 10));
    }
    assert.ok(cond(), 'timed out');
};
const viewIs = (fn) => () => { const m = last('state'); return Boolean(m && m.view && fn(m)); };

test('host: panel opens in Serbian (display language sr), draws and runs, goes back, stops at a breakpoint', async () => {
    ext.activate({subscriptions: []});
    await commands['algorithm.showFlowchart']();
    onMessage({type: 'ready'});
    await until(() => last('update'));
    const update = last('update');
    assert.ok(update && update.functions.length === 1 && update.blocks > 3);
    // Values in advance, then Run in the instant speed finishes the program.
    onMessage({type: 'inputs', text: '4\n'});
    onMessage({type: 'run', speed: 0});
    await until(viewIs((m) => m.view.state === 'done'));
    let state = last('state');
    assert.equal(state.view.state, 'done');
    assert.match(state.view.out, /10\n$/);
    // Back from the end, twice.
    onMessage({type: 'back'});
    onMessage({type: 'back'});
    await until(viewIs((m) => m.view.state === 'running' && m.view.steps >= 1));
    await new Promise((r) => setTimeout(r, 100)); // The second Back.
    state = last('state');
    assert.equal(state.view.state, 'running');
    assert.ok(state.view.steps >= 1);
    const stepsAfterBack = state.view.steps;
    // A breakpoint on line 4 (s = s + i): Run stops there.
    onMessage({type: 'reset'});
    onMessage({type: 'breakpoints', lines: [4]});
    onMessage({type: 'run', speed: 0});
    await until(viewIs((m) => m.view.state === 'running' && !m.running && m.view.steps > 3));
    state = last('state');
    assert.equal(state.view.state, 'running', 'stopped at the breakpoint, not finished');
    assert.equal(state.running, false);
    assert.ok(state.view.steps > 3 && state.view.out.length >= 2, 'ran up to the line');
    // Run again moves on to the next stop (the same line, one loop later).
    const first = state.view.steps;
    onMessage({type: 'run', speed: 0});
    await until(viewIs((m) => m.view.steps > first));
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
    const next = async(type) => { const n = posted.filter((m) => m.type === type).length; await until(() => posted.filter((m) => m.type === type).length > n); };
    onMessage({type: 'reset'});
    onMessage({type: 'breakpoints', lines: []});
    let got = next('tests');
    onMessage({type: 'tests'});
    await got;
    assert.deepEqual(last('tests').results, [], 'no tests file yet');
    // A run that is not finished cannot be added.
    got = next('tests');
    onMessage({type: 'addtest'});
    await got;
    assert.ok(last('tests').message);
    // Finish a run with the input 4, add it.
    onMessage({type: 'inputs', text: '4\n'});
    onMessage({type: 'run', speed: 0});
    await until(viewIs((m) => m.view.state === 'done'));
    got = next('tests');
    onMessage({type: 'addtest'});
    await got;
    const saved = JSON.parse(files['x.py.tests.json']);
    assert.deepEqual(saved, [{name: 'Test 1', inputs: '4', expected: '10'}]);
    assert.equal(last('tests').results.length, 1);
    assert.equal(last('tests').results[0].pass, true);
    // A wrong expectation fails and shows what the program wrote.
    files['x.py.tests.json'] = JSON.stringify([{name: 'wrong', inputs: '4', expected: '11'}, {inputs: '5', expected: '15'}]);
    got = next('tests');
    onMessage({type: 'tests'});
    await got;
    const r = last('tests').results;
    assert.equal(r[0].pass, false);
    assert.equal(r[0].actual, '10');
    assert.equal(r[1].pass, true);
    // A broken file is reported, not thrown.
    files['x.py.tests.json'] = '{nope';
    got = next('tests');
    onMessage({type: 'tests'});
    await got;
    assert.ok(last('tests').error);
});

test('host: inline values at the end of the lines that ran', async () => {
    onMessage({type: 'inputs', text: '4\n'});
    onMessage({type: 'run', speed: 0});
    await until(viewIs((m) => m.view.state === 'done'));
    const shown = decorations.filter((d) => d.inline).pop().list;
    const text = (line) => (shown.find((x) => x.range.line === line - 1) || {renderOptions: {after: {}}}).renderOptions.after.contentText;
    assert.match(text(4), /s = 10/, 'the line s = s + i shows the final s');
    assert.match(text(4), /i = 4/);
    assert.match(text(5), /s = 10/, 'print(s)');
    assert.equal(text(1), 'n = 4');
    // A reset clears them.
    onMessage({type: 'reset'});
    assert.deepEqual(decorations.filter((d) => d.inline).pop().list, []);
    // The setting turns them off.
    config.inlineValues = false;
    onMessage({type: 'run', speed: 0});
    await until(viewIs((m) => m.view.state === 'done'));
    assert.deepEqual(decorations.filter((d) => d.inline).pop().list, []);
    config.inlineValues = true;
});

test('host: lenses above the functions open the panel on that function and run the tests', async () => {
    const lenses = await lensProvider.provideCodeLenses(doc);
    const shows = lenses.filter((l) => l.command.command === 'algorithm.showFunction');
    assert.equal(shows.length, 1, 'a script without functions has one lens, on the first line');
    assert.equal(shows[0].command.arguments[1], 'Main');
    assert.ok(lenses.some((l) => l.command.command === 'algorithm.runTests'), 'the tests file exists from the earlier test');
    config.codeLens = false;
    assert.deepEqual(await lensProvider.provideCodeLenses(doc), []);
    config.codeLens = true;
    const before = posted.length;
    await commands['algorithm.showFunction'](doc.uri, 'Main');
    await until(() => posted.slice(before).some((m) => m.type === 'select' && m.name === 'Main'));
    await commands['algorithm.runTests'](doc.uri);
    await until(() => posted.slice(before).some((m) => m.type === 'tests'));
});

test('host: the exports write SVG, draw.io, Flowgorithm and Scratch files, and a cancelled dialog writes nothing', async () => {
    const asks = [['algorithm.exportSvg', 'a.svg'], ['algorithm.exportDrawio', 'a.drawio'], ['algorithm.exportFlowgorithm', 'a.fprg'],
        ['algorithm.exportScratch', 'a.sb3']];
    // Cancelled: no file.
    saveAs = undefined;
    for (const [command, name] of asks) {
        await commands[command]();
        assert.equal(raw[name], undefined, `${command} cancelled`);
    }
    for (const [command, name] of asks) {
        saveAs = {fsPath: name};
        await commands[command]();
        assert.ok(raw[name] && raw[name].length > 100, `${command} wrote ${name}`);
    }
    assert.match(files['a.svg'], /^<svg /);
    assert.match(files['a.svg'], /<metadata id="algorithm-model">/, 'the model is inside, Moodle opens it again');
    assert.match(files['a.drawio'], /^<mxfile/);
    assert.match(files['a.drawio'], /<diagram /);
    assert.match(files['a.fprg'], /^<\?xml/);
    assert.match(files['a.fprg'], /<flowgorithm /);
    assert.equal(raw['a.sb3'].subarray(0, 2).toString(), 'PK', 'a zip');
    assert.ok(raw['a.sb3'].includes('project.json'));
    assert.deepEqual(warned, [], 'nothing to warn about in this program');
    saveAs = null;
});

test('host: what Scratch cannot express is told in a message, in the language of the panel (Serbian here)', async () => {
    const saved = SOURCE.slice();
    SOURCE.splice(0, SOURCE.length, 'print(2 ** 3)', '');
    const before = posted.length;
    await commands['algorithm.showFlowchart']();
    await until(() => posted.slice(before).some((m) => m.type === 'update'));
    saveAs = {fsPath: 'b.sb3'};
    await commands['algorithm.exportScratch']();
    assert.equal(warned.length, 1);
    assert.match(warned[0], /Stepen/, warned[0]);
    // A draw.io export of the same program still works.
    saveAs = {fsPath: 'b.drawio'};
    await commands['algorithm.exportDrawio']();
    assert.ok(raw['b.drawio'].length > 100);
    saveAs = null;
    SOURCE.splice(0, SOURCE.length, ...saved);
    await commands['algorithm.showFlowchart']();
});

test('host: Open Scratch Project reads an .sb3 and shows it as pseudocode and a flowchart', async () => {
    assert.ok(raw['a.sb3'], 'the project exported earlier');
    const before = posted.length;
    warned.length = 0;
    await commands['algorithm.openScratch']({fsPath: 'a.sb3'});
    await until(() => posted.slice(before).some((m) => m.type === 'update' && m.functions.length === 1));
    assert.ok(made && made.languageId === 'pseudocode');
    assert.match(made.content, /(INPUT|UNESI) answer/);
    assert.match(made.content, /WHILE|DOK/);
    // A file that is not a Scratch project: a message, no document.
    raw['bad.sb3'] = Buffer.from('not a zip');
    made = null;
    await commands['algorithm.openScratch']({fsPath: 'bad.sb3'});
    assert.equal(made, null);
    // Back to the document of the editor.
    await commands['algorithm.showFlowchart']();
});

test('host: closing the panel stops the worker thread', () => {
    onDispose();
    assert.ok(true);
});
