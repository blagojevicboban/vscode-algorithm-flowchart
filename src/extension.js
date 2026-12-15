/**
 * Algorithm Flowchart: draws a flowchart for the code in the active editor and runs it step by step.
 *
 * @license GPL-3.0-or-later
 */
const vscode = require('vscode');
const {convert, Session, estimateComplexity, generate, languages, languageLabels, renderAll, setLanguage} = require('./engine.js');
const {html} = require('./webview.js');
const {strings, pickLanguage} = require('./i18n.js');

let panel = null;
let source = null; // The text document shown.
let lastSvg = '';
let lastText = null;
let program = null;
let idLine = {}; // Block id -> source line, of every function.
let session = null;
let running = false;
let speed = 250;
let runTimer = null;
let timer = null;
let breakpoints = new Set(); // Lines of the source with a breakpoint (set with Alt+click in the panel).
let presetInputs = []; // Values for the Input blocks, given in advance.
let T = strings('en');
const diagnostics = vscode.languages.createDiagnosticCollection('algorithm');
const currentLine = vscode.window.createTextEditorDecorationType({
    isWholeLine: true,
    backgroundColor: new vscode.ThemeColor('editor.findMatchHighlightBackground'),
});

const applyLanguage = () => {
    const code = pickLanguage(vscode.workspace.getConfiguration('algorithm').get('language'), vscode.env.language);
    setLanguage(code);
    T = strings(code);
};

const supported = (doc) => doc && ['python', 'c', 'cpp', 'java', 'csharp', 'pseudocode', 'plaintext'].includes(doc.languageId);
const post = (m) => panel && panel.webview.postMessage(m);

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
    const view = session ? session.view() : undefined;
    post({type: 'state', view: view || {state: 'ready', out: '', vars: [], trace: []}, running});
    decorate(view);
};

const stopRun = () => {
    clearTimeout(runTimer);
    running = false;
};

const ensureSession = () => {
    if (!session && program) {
        session = new Session(program, {inputs: presetInputs});
    }
    return session;
};

/** One tick of Run: one step, or many at the speed "instant". */
const tick = () => {
    if (!running || !session) {
        return;
    }
    const n = speed === 0 ? 5000 : 1;
    let view = null;
    let stopped = false;
    for (let k = 0; k < n; k++) {
        view = session.step();
        if (view.state !== 'running' && view.state !== 'ready') {
            break;
        }
        if (view.current && breakpoints.has(idLine[view.current])) {
            stopped = true;
            break;
        }
    }
    if (stopped) {
        running = false;
        pushState();
    } else if (view.state === 'running' || view.state === 'ready') {
        pushState();
        runTimer = setTimeout(tick, speed);
    } else {
        running = false;
        pushState();
    }
};

const refresh = (force) => {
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
        result = convert(text, doc.languageId);
    } catch (err) {
        post({type: 'update', functions: [], status: T.cannotdraw + err.message});
        return;
    }
    stopRun();
    session = null;
    program = result.program;
    idLine = Object.assign({}, ...result.functions.map((f) => f.lines));
    lastSvg = result.functions[0] ? result.functions[0].svg : '';
    diagnostics.set(doc.uri, result.warnings.map((w) => {
        const line = Math.max(0, Math.min((w.line || 1) - 1, doc.lineCount - 1));
        return new vscode.Diagnostic(doc.lineAt(line).range, w.text, vscode.DiagnosticSeverity.Warning);
    }));
    const status = result.warnings.length ? `${result.warnings.length} ${T.warnings}` : '';
    post({type: 'update', functions: result.functions, status, blocks: result.blocks});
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
    panel.onDidDispose(() => {
        stopRun();
        session = null;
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
                if (ensureSession() && !running) {
                    running = true;
                    tick();
                }
                break;
            case 'pause':
                stopRun();
                pushState();
                break;
            case 'step':
                if (ensureSession()) {
                    stopRun();
                    session.step();
                    pushState();
                }
                break;
            case 'input':
                if (session) {
                    session.provide(String(m.text));
                    pushState();
                }
                break;
            case 'complexity':
                if (program) {
                    estimateComplexity(program).then((r) => post({type: 'complexity', ...r}));
                }
                break;
            case 'back':
                if (ensureSession()) {
                    stopRun();
                    session.back();
                    pushState();
                }
                break;
            case 'breakpoints':
                breakpoints = new Set((m.lines || []).map(Number));
                break;
            case 'inputs':
                presetInputs = String(m.text || '').split(/\r?\n/).filter((l) => l.trim() !== '');
                stopRun();
                session = null;
                pushState();
                break;
            case 'reset':
                stopRun();
                session = null;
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
        prog = convert(doc.getText(), doc.languageId).program;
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
        vscode.commands.registerCommand('algorithm.showFlowchart', show),
        vscode.commands.registerCommand('algorithm.exportSvg', exportSvg),
        vscode.commands.registerCommand('algorithm.generateCode', generateCode),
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
                source = ed.document;
                diagnostics.clear();
                refresh(true);
            }
        })
    );
};

exports.deactivate = () => {};
