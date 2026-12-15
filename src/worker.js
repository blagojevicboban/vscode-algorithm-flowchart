/**
 * Worker thread: owns the program model and the Session, and runs the tests and the complexity estimate, so that a long
 * run never blocks the editor. The host sends {id, cmd, ...args} and gets {id, ok, result|error} back, in order.
 *
 * @license GPL-3.0-or-later
 */
import {parentPort} from 'node:worker_threads';
import {Session, estimateComplexity, normalize, runProgram, runTests, setLanguage} from './engine.js';

let program = null;
let session = null;
let lang = 'en';

/**
 * The session, created on first use with the values given in advance.
 *
 * @param {string[]} [inputs]
 * @returns {Session}
 */
const ensure = (inputs) => {
    if (!session) {
        session = new Session(program, {inputs: inputs || []});
    }
    return session;
};

/** @returns {object} the view of the session and the values it has read */
const snap = () => ({view: session.view(), inputs: session.inputs.slice()});

const OPS = {
    load: (a) => {
        program = a.program;
        session = null;
        return {};
    },
    lang: (a) => {
        lang = a.lang;
        setLanguage(lang);
        return {};
    },
    drop: () => {
        session = null;
        return {};
    },
    step: (a) => {
        ensure(a.inputs).step();
        return snap();
    },
    /** Many steps (speed Instant) or one, stopping at a block with a breakpoint. */
    tick: (a) => {
        const s = ensure(a.inputs);
        const stop = new Set(a.stopIds || []);
        let stopped = false;
        // Values of the variables by block: after the block ran, or before it for the block that is about to run.
        const marks = {};
        let before = null;
        const keep = (v) => v.vars.map((x) => ({name: x.name, value: x.value}));
        for (let k = 0; k < a.n; k++) {
            const v = s.step();
            if (before) {
                marks[before] = keep(v);
            }
            if (v.current && !marks[v.current]) {
                marks[v.current] = keep(v);
            }
            before = v.current;
            if (v.state !== 'running' && v.state !== 'ready') {
                break;
            }
            if (v.current && stop.has(v.current)) {
                stopped = true;
                break;
            }
        }
        return {...snap(), stopped, marks};
    },
    provide: (a) => {
        ensure(a.inputs).provide(String(a.text));
        return snap();
    },
    back: (a) => {
        ensure(a.inputs).back();
        return snap();
    },
    tests: (a) => runTests(program, a.tests, lang),
    /** The output a run with these values writes, for a new test. */
    expected: (a) => normalize(runProgram(program, a.inputs, lang).output),
    complexity: () => estimateComplexity(program),
};

parentPort.on('message', async(m) => {
    try {
        const result = await OPS[m.cmd](m);
        parentPort.postMessage({id: m.id, ok: true, result});
    } catch (err) {
        parentPort.postMessage({id: m.id, ok: false, error: String(err && err.message || err)});
    }
});
