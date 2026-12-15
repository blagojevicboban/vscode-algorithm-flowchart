/**
 * Algorithm Flowchart: draws a flowchart for the code in the active editor and runs it step by step.
 *
 * @license GPL-3.0-or-later
 */
const vscode = require('vscode');
const {convertFile, generate, languages, languageLabels, renderAll, exportDrawio, exportFprg, exportScratch, setLanguage, normalize, cleanTest} = require('./engine.js');
const {Runner} = require('./runner.js');
const {InlineValues} = require('./inline.js');
const {findFunctions} = require('./functions.js');
const {html} = require('./webview.js');
const {strings, pickLanguage} = require('./i18n.js');

let panel = null;
let source = null; // The text document shown.
let lastSvg = '';
let lastText = null;
let program = null;
let idLine = {}; // Block id -> source line, of every function.
let runner = null; // The worker thread that owns the session, the tests and the complexity estimate.
let lastView = null; // The last view of the session (null: no session yet).
let lastInputs = []; // The values the run has read.
let epoch = 0; // Changes when the session is dropped: answers of an older session are ignored.
let gen = 0; // Changes when the run loop is stopped.
let running = false;
let speed = 250;
let runTimer = null;
let timer = null;
let breakpoints = new Set(); // Lines of the source with a breakpoint (set with Alt+click in the panel).
let presetInputs = []; // Values for the Input blocks, given in advance.
let T = strings('en');
let langCode = 'en';
const diagnostics = vscode.languages.createDiagnosticCollection('algorithm');
const currentLine = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: new vscode.ThemeColor('editor.findMatchHighlightBackground'),
});

const applyLanguage = () => {
    const code = pickLanguage(vscode.workspace.getConfiguration('algorithm').get('language'), vscode.env.language);
    setLanguage(code);
    langCode = code;
    if (runner) {
        runner.call('lang', {lang: code}).catch(() => {});
    }
    T = strings(code);
};

const DIAGRAM = /\.(fprg|drawio|dio)$/i;
const supported = (doc) => doc && (['python', 'c', 'cpp', 'java', 'csharp', 'pseudocode', 'plaintext', 'javascript', 'typescript', 'javascriptreact', 'typescriptreact'].includes(doc.languageId) ||
    DIAGRAM.test(doc.fileName));
const inlineDeco = vscode.window.createTextEditorDecorationType({
    after: {margin: '0 0 0 2em', fontStyle: 'italic', color: new vscode.ThemeColor('editorCodeLens.foreground')},
});
const inline = new InlineValues();

const post = (m) => panel && panel.webview.postMessage(m);

let pendingSelect = null; // The function the panel should show when it has drawn the file (from a lens).
let pendingTests = false; // Run the tests when the panel has drawn the file (from a lens).
const lensChanged = new vscode.EventEmitter();

/**
 * The lenses above the functions: Show Flowchart for each, and Run Tests at the top when the file has a tests file.
 */
const lensProvider = {
    onDidChangeCodeLenses: lensChanged.event,
    provideCodeLenses: async(document) => {
        if (vscode.workspace.getConfiguration('algorithm').get('codeLens') === false || !supported(document) ||
                document.languageId === 'plaintext') {
            return [];
        }
        const lenses = [];
        const at = (line) => new vscode.Range(line, 0, line, 0);
        const funcs = findFunctions(document.getText(), document.languageId);
        funcs.forEach((f) => lenses.push(new vscode.CodeLens(at(f.line), {
            title: T.lensshow, command: 'algorithm.showFunction', arguments: [document.uri, f.name],
        })));
        if (!funcs.length && document.lineCount > 0) {
            lenses.push(new vscode.CodeLens(at(0), {title: T.lensshow, command: 'algorithm.showFunction',
                arguments: [document.uri, 'Main']}));
        }
        let hasTests = true;
        try {
            await vscode.workspace.fs.stat(vscode.Uri.file(document.fileName + '.tests.json'));
        } catch (err) {
            hasTests = false;
        }
        if (hasTests) {
            lenses.push(new vscode.CodeLens(at(0), {title: T.lenstests, command: 'algorithm.runTests', arguments: [document.uri]}));
        }
        return lenses;
    },
};

/** Show the values of the variables at the end of the lines that ran (setting algorithm.inlineValues). */
const drawInline = () => {
    const on = vscode.workspace.getConfiguration('algorithm').get('inlineValues') !== false;
    vscode.window.visibleTextEditors.forEach((ed) => {
        if (source && ed.document === source) {
            const shown = on ? inline.entries().filter(([line]) => line <= ed.document.lineCount) : [];
            ed.setDecorations(inlineDeco, shown.map(([line, text]) => ({
                range: ed.document.lineAt(line - 1).range, renderOptions: {after: {contentText: text}},
            })));
        }
    });
};

const decorate = (view) => {
    const line = view && view.current ? idLine[view.current] : 0;
    vscode.window.visibleTextEditors.forEach((ed) => {
        if (source && ed.document === source) {
            const at = line ? [ed.document.lineAt(Math.min(line - 1, ed.document.lineCount - 1)).range] : [];
            ed.setDecorations(currentLine, at);
            if (at.length) {
                ed.revealRange(at[0], vscode.TextEditorRevealType.InCenterIfOutsideViewport);
            }
        }
    });
};

const pushState = () => {
    post({type: 'state', view: lastView || {state: 'ready', out: '', vars: [], trace: []}, running});
    if (lastView && source) {
        inline.update(lastView, (id) => idLine[id], (line) => (line <= source.lineCount ? source.lineAt(line - 1).text : ''));
    } else {
        inline.clear();
    }
    drawInline();
    decorate(lastView || undefined);
};

const stopRun = () => {
    clearTimeout(runTimer);
    running = false;
    gen++;
};

/** Forget the session (the worker creates a new one when it is needed). */
const dropSession = () => {
    stopRun();
    epoch++;
    lastView = null;
    lastInputs = [];
    if (runner) {
        runner.call('drop').catch(() => {});
    }
};

/**
 * A command for the session in the worker; the values given in advance go with it, for a session that does not exist yet.
 *
 * @param {string} cmd
 * @param {object} [args]
 * @returns {Promise<void>} resolves when the answer is shown
 */
const sessionCall = (cmd, args = {}) => {
    const ep = epoch;
    return runner.call(cmd, {inputs: presetInputs, ...args}).then((r) => {
        if (ep === epoch) {
            lastView = r.view;
            lastInputs = r.inputs;
            if (r.marks && source) {
                try {
                    inline.apply(r.marks, (id) => idLine[id], (line) => (line >= 1 && line <= source.lineCount ? source.lineAt(line - 1).text : ''));
                } catch (err) {
                    // The values at the end of the lines are a help: they must never stop a run.
                    console.error('Algorithm Flowchart: inline values', err);
                }
            }
            pushState();
        }
        return r;
    }).catch((err) => {
        running = false;
        pushState();
        console.error('Algorithm Flowchart:', err);
        vscode.window.showErrorMessage(`Algorithm Flowchart: ${err && err.message ? err.message : err}`);
    });
};

/** One tick of Run: one step, or many at the speed "instant", in the worker; then the next tick. */
const tick = async() => {
    if (!running || !runner) {
        return;
    }
    const mine = gen;
    const stopIds = Object.keys(idLine).filter((id) => breakpoints.has(idLine[id]));
    const r = await sessionCall('tick', {n: speed === 0 ? 5000 : 1, stopIds});
    if (mine !== gen || !r) {
        return;
    }
    const state = r.view.state;
    if (!r.stopped && (state === 'running' || state === 'ready')) {
        runTimer = setTimeout(tick, speed);
    } else {
        running = false;
        pushState();
    }
};

/** The file with the test cases of the source: <source>.tests.json, an array of {name, inputs, expected}. */
const testsUri = () => vscode.Uri.file(source.fileName + '.tests.json');

/**
 * Read the tests file.
 *
 * @returns {Promise<{tests: Array, error: ?string}>} no file gives no tests
 */
const loadTests = async() => {
    let text;
    try {
        text = Buffer.from(await vscode.workspace.fs.readFile(testsUri())).toString('utf8');
    } catch (err) {
        return {tests: [], error: null};
    }
    try {
        const data = JSON.parse(text);
        if (!Array.isArray(data)) {
            throw new Error('not an array');
        }
        return {tests: data.map((tc, i) => ({...cleanTest(tc), name: String(tc.name || `${T.testname} ${i + 1}`)})), error: null};
    } catch (err) {
        return {tests: [], error: T.badtests + err.message};
    }
};

/** Run the algorithm on every test case and show the results in the panel. */
const runAllTests = async(message) => {
    if (!program || !source) {
        return;
    }
    const file = vscode.workspace.asRelativePath(testsUri());
    const loaded = await loadTests();
    if (loaded.error) {
        post({type: 'tests', error: loaded.error, file});
        return;
    }
    const raw = await runner.call('tests', {tests: loaded.tests}).catch((err) => err);
    if (raw instanceof Error) {
        post({type: 'tests', error: raw.message, file});
        return;
    }
    const results = raw.map((r, i) => ({
        name: loaded.tests[i].name, pass: r.pass, actual: normalize(r.actual), expected: loaded.tests[i].expected, error: r.error,
    }));
    post({type: 'tests', results, file, message});
};

/** Save the finished run (the values it read and the output it wrote) as a new test case. */
const addTest = async() => {
    const view = lastView;
    if (!view || view.state !== 'done') {
        post({type: 'tests', message: T.runfirst, file: ''});
        return;
    }
    const loaded = await loadTests();
    if (loaded.error) {
        post({type: 'tests', error: loaded.error, file: ''});
        return;
    }
    const kept = loaded.tests.map(({name, inputs, expected}) => ({name, inputs, expected}));
    // The expected output is what the program writes (the console of a run also echoes the typed values).
    const inputs = lastInputs.join('\n');
    const expected = await runner.call('expected', {inputs});
    kept.push({name: `${T.testname} ${kept.length + 1}`, inputs, expected});
    await vscode.workspace.fs.writeFile(testsUri(), Buffer.from(JSON.stringify(kept, null, 2) + '\n', 'utf8'));
    lensChanged.fire();
    await runAllTests();
};

const refresh = async(force) => {
    if (!panel || !source) {
        return;
    }
    const doc = source;
    const text = doc.getText();
    if (!force && text === lastText) {
        return;
    }
    lastText = text;
    let result;
    try {
        result = await convertFile(text, doc.languageId, doc.fileName);
    } catch (err) {
        post({type: 'update', functions: [], status: T.cannotdraw + err.message});
        return;
    }
    if (lastText !== text || source !== doc) {
        return; // The text changed while a diagram was being read.
    }
    dropSession();
    inline.clear();
    drawInline();
    program = result.program;
    runner.call('load', {program}).catch(() => {});
    idLine = Object.assign({}, ...result.functions.map((f) => f.lines));
    lastSvg = result.functions[0] ? result.functions[0].svg : '';
    diagnostics.set(doc.uri, result.warnings.map((w) => {
        const line = Math.max(0, Math.min((w.line || 1) - 1, doc.lineCount - 1));
        return new vscode.Diagnostic(doc.lineAt(line).range, w.text, vscode.DiagnosticSeverity.Warning);
    }));
    const status = result.warnings.length ? `${result.warnings.length} ${T.warnings}` : '';
    post({type: 'update', functions: result.functions, status, blocks: result.blocks});
    if (pendingSelect) {
        post({type: 'select', name: pendingSelect});
        pendingSelect = null;
    }
    if (pendingTests) {
        pendingTests = false;
        runAllTests();
    }
    decorate(null);
};

const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 300);
};

/** The document of a file chosen in the Explorer (a Uri), or null. */
const documentOf = async(uri) => {
    if (uri instanceof vscode.Uri) {
        try {
            return await vscode.workspace.openTextDocument(uri);
        } catch (err) {
            return null;
        }
    }
    return null;
};

const show = async(uri) => {
    const chosen = await documentOf(uri);
    const editor = vscode.window.activeTextEditor;
    if (chosen) {
        source = chosen;
        await vscode.window.showTextDocument(chosen, {viewColumn: vscode.ViewColumn.One, preview: false});
    } else if (editor && supported(editor.document)) {
        source = editor.document;
    }
    if (!source) {
        vscode.window.showInformationMessage(T.openfile);
        return;
    }
    if (panel) {
        panel.reveal(vscode.ViewColumn.Beside, true);
        refresh(true);
        return;
    }
    panel = vscode.window.createWebviewPanel('algorithmFlowchart', 'Flowchart', {viewColumn: vscode.ViewColumn.Beside, preserveFocus: true},
        {enableScripts: true, retainContextWhenHidden: true});
    panel.webview.html = html(T);
    runner = new Runner();
    runner.onRestart = () => {
        // A runaway worker was replaced: give the new one the language and the program again.
        runner.call('lang', {lang: langCode}).catch(() => {});
        if (program) {
            runner.call('load', {program}).catch(() => {});
        }
        epoch++;
        lastView = null;
        running = false;
        pushState();
    };
    runner.call('lang', {lang: langCode}).catch(() => {});
    panel.onDidDispose(() => {
        stopRun();
        epoch++;
        lastView = null;
        inline.clear();
        drawInline();
        runner.stop();
        runner = null;
        panel = null;
        lastText = null;
        diagnostics.clear();
        decorate(null);
    });
    panel.webview.onDidReceiveMessage((m) => {
        switch (m.type) {
            case 'ready':
                refresh(true);
                break;
            case 'goto':
                if (source) {
                    const at = new vscode.Position(Math.max(0, Math.min(m.line - 1, source.lineCount - 1)), 0);
                    vscode.window.showTextDocument(source, {viewColumn: vscode.ViewColumn.One, preserveFocus: false,
                        selection: new vscode.Range(at, source.lineAt(at.line).range.end)});
                }
                break;
            case 'speed':
                speed = Number(m.value);
                break;
            case 'run':
                speed = Number(m.speed);
                if (program && !running) {
                    running = true;
                    tick();
                }
                break;
            case 'pause':
                stopRun();
                pushState();
                break;
            case 'step':
                if (program) {
                    stopRun();
                    sessionCall('step');
                }
                break;
            case 'input':
                if (lastView) {
                    sessionCall('provide', {text: String(m.text)});
                }
                break;
            case 'complexity':
                if (program) {
                    runner.call('complexity').then((r) => post({type: 'complexity', ...r})).catch(() => post({type: 'complexity', error: 'notarget', points: []}));
                }
                break;
            case 'tests':
                runAllTests();
                break;
            case 'addtest':
                addTest();
                break;
            case 'back':
                if (program) {
                    stopRun();
                    sessionCall('back');
                }
                break;
            case 'breakpoints':
                breakpoints = new Set((m.lines || []).map(Number));
                break;
            case 'inputs':
                presetInputs = String(m.text || '').split(/\r?\n/).filter((l) => l.trim() !== '');
                dropSession();
                pushState();
                break;
            case 'reset':
                dropSession();
                pushState();
                break;
            default:
                break;
        }
    });
};

const generateCode = async(uri) => {
    const chosen = await documentOf(uri);
    const editor = vscode.window.activeTextEditor;
    const doc = chosen || (editor && supported(editor.document) ? editor.document : null);
    let prog = program;
    if (chosen || !prog || (doc && doc !== source)) {
        if (!doc) {
            vscode.window.showInformationMessage(T.openfile);
            return;
        }
        prog = (await convertFile(doc.getText(), doc.languageId, doc.fileName)).program;
    }
    const pick = await vscode.window.showQuickPick(languages.map((id) => ({label: languageLabels[id], id})),
        {placeHolder: T.generatein});
    if (!pick) {
        return;
    }
    const LANG = {pseudo: 'plaintext', python: 'python', c: 'c', cpp: 'cpp', java: 'java', csharp: 'csharp',
        javascript: 'javascript', typescript: 'typescript', php: 'php', pascal: 'pascal'};
    const generated = await vscode.workspace.openTextDocument({content: generate(pick.id, prog), language: LANG[pick.id] || 'plaintext'});
    await vscode.window.showTextDocument(generated, vscode.ViewColumn.Beside);
};

/** Every function in one SVG with the model of the algorithm inside: Moodle (tiny_algorithm) opens it for editing. */
const exportSvg = async() => {
    if (!program) {
        vscode.window.showInformationMessage(T.drawfirst);
        return;
    }
    const uri = await vscode.window.showSaveDialog({filters: {SVG: ['svg']},
        defaultUri: source ? vscode.Uri.file(source.fileName + '.svg') : undefined});
    if (uri) {
        await vscode.workspace.fs.writeFile(uri, Buffer.from(renderAll(program), 'utf8'));
    }
};

/** Every function as a page of a draw.io file (opens again with the importer). */
const exportDrawioFile = async() => {
    if (!program) {
        vscode.window.showInformationMessage(T.drawfirst);
        return;
    }
    const uri = await vscode.window.showSaveDialog({filters: {'draw.io': ['drawio']},
        defaultUri: source ? vscode.Uri.file(source.fileName + '.drawio') : undefined});
    if (uri) {
        await vscode.workspace.fs.writeFile(uri, Buffer.from(exportDrawio(program), 'utf8'));
    }
};

/**
 * A Scratch project (.sb3, or its project.json) read as an algorithm: it opens as pseudocode next to the flowchart (a zip
 * cannot be shown in an editor).
 */
const openScratch = async(uri) => {
    let file = uri && uri.fsPath ? uri : null;
    if (!file) {
        const picked = await vscode.window.showOpenDialog({canSelectMany: false, filters: {Scratch: ['sb3', 'json']}});
        file = picked && picked[0];
    }
    if (!file) {
        return;
    }
    let result;
    try {
        const bytes = await vscode.workspace.fs.readFile(file);
        const isJson = /\.json$/i.test(file.fsPath);
        result = await convertFile(isJson ? Buffer.from(bytes).toString('utf8') : new Uint8Array(bytes), 'plaintext', isJson ? 'x.sb3' : file.fsPath);
    } catch (err) {
        vscode.window.showErrorMessage(`${T.cannotdraw}${err && err.message ? err.message : err}`);
        return;
    }
    const doc = await vscode.workspace.openTextDocument({content: generate('pseudo', result.program), language: 'pseudocode'});
    await show(doc.uri);
    if (result.warnings.length) {
        vscode.window.showWarningMessage(result.warnings.map((w) => (typeof w === 'string' ? w : w.text)).join(' '));
    }
};

/** The algorithm as a Flowgorithm file; what Flowgorithm cannot express exactly is told afterwards. */
const exportFlowgorithm = async() => {
    if (!program) {
        vscode.window.showInformationMessage(T.drawfirst);
        return;
    }
    const uri = await vscode.window.showSaveDialog({filters: {Flowgorithm: ['fprg']},
        defaultUri: source ? vscode.Uri.file(source.fileName + '.fprg') : undefined});
    if (uri) {
        const warnings = [];
        await vscode.workspace.fs.writeFile(uri, Buffer.from(exportFprg(program, warnings), 'utf8'));
        if (warnings.length) {
            vscode.window.showWarningMessage(warnings.join(' '));
        }
    }
};

/** The algorithm as a Scratch 3 project; what Scratch cannot express is told afterwards. */
const exportScratchFile = async() => {
    if (!program) {
        vscode.window.showInformationMessage(T.drawfirst);
        return;
    }
    const uri = await vscode.window.showSaveDialog({filters: {Scratch: ['sb3']},
        defaultUri: source ? vscode.Uri.file(source.fileName + '.sb3') : undefined});
    if (uri) {
        const warnings = [];
        await vscode.workspace.fs.writeFile(uri, exportScratch(program, warnings));
        if (warnings.length) {
            // The texts of the warnings: sw_<key>, {0} is the first argument.
            vscode.window.showWarningMessage(warnings.map((w) => String(T[`sw_${w.key}`] || w.key).replace('{0}', w.args[0] || '')).join(' '));
        }
    }
};

exports.activate = (context) => {
    applyLanguage();
    context.subscriptions.push(
        vscode.workspace.onDidChangeConfiguration((e) => {
            if (e.affectsConfiguration('algorithm.language')) {
                applyLanguage();
                if (panel) {
                    panel.webview.html = html(T);
                }
            }
        }),
        diagnostics,
        currentLine,
        inlineDeco,
        vscode.commands.registerCommand('algorithm.showFlowchart', show),
        vscode.commands.registerCommand('algorithm.exportSvg', exportSvg),
        vscode.commands.registerCommand('algorithm.exportDrawio', exportDrawioFile),
        vscode.commands.registerCommand('algorithm.exportFlowgorithm', exportFlowgorithm),
        vscode.commands.registerCommand('algorithm.exportScratch', exportScratchFile),
        vscode.commands.registerCommand('algorithm.openScratch', openScratch),
        vscode.commands.registerCommand('algorithm.generateCode', generateCode),
        vscode.commands.registerCommand('algorithm.showFunction', async(uri, name) => {
            pendingSelect = name;
            await show(uri);
        }),
        vscode.commands.registerCommand('algorithm.runTests', async(uri) => {
            pendingTests = true;
            await show(uri);
        }),
        vscode.languages.registerCodeLensProvider(
            ['python', 'c', 'cpp', 'java', 'csharp', 'javascript', 'typescript', 'javascriptreact', 'typescriptreact'], lensProvider),
        lensChanged,
        vscode.workspace.onDidChangeTextDocument((e) => {
            if (source && e.document === source && vscode.workspace.getConfiguration('algorithm').get('liveUpdate')) {
                schedule();
            }
        }),
        vscode.workspace.onDidSaveTextDocument((d) => {
            if (source && d === source) {
                refresh();
            }
        }),
        vscode.window.onDidChangeTextEditorSelection((e) => {
            if (panel && source && e.textEditor.document === source) {
                post({type: 'cursor', line: e.selections[0].active.line + 1});
            }
        }),
        vscode.window.onDidChangeActiveTextEditor((ed) => {
            if (panel && ed && supported(ed.document) && ed.document !== source) {
                decorate(null);
                inline.clear();
                drawInline();
                source = ed.document;
                diagnostics.clear();
                refresh(true);
            }
        })
    );
};

exports.deactivate = () => {
    if (runner) {
        runner.stop();
        runner = null;
    }
};
