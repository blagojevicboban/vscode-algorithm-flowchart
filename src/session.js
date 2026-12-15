/**
 * One run of an algorithm: step by step, with the output, the input requests, the variables and the trace table.
 *
 * @license GPL-3.0-or-later
 */
import {execute, parseInputValue} from '../../moodle-tiny_algorithm/amd/src/interpreter.js';
import {errorText} from '../../moodle-tiny_algorithm/amd/src/strings.js';
import {CallTreeModel, usesCalls} from '../../moodle-tiny_algorithm/amd/src/calltree.js';
import {activeRegion, guessShape, indexNames, rangeAt, rangeMarkers, swapIn, treeLayout, usesArrays}
    from '../../moodle-tiny_algorithm/amd/src/arrayview.js';

/** Most arrays shown, and steps of an array kept to find a swap. */
const MAX_ARRAYS = 6;
const HISTORY = 4;

const cellText = (x) => (x && typeof x === 'object' && Array.isArray(x.values) ? x.values.join(' | ') : x);

/** Most rows of the trace table. */
export const MAX_TRACE = 500;

const show = (v) => {
    if (Array.isArray(v)) {
        return `[${v.map(show).join(', ')}]`;
    }
    if (v === null || v === undefined) {
        return '';
    }
    if (typeof v === 'string') {
        return JSON.stringify(v);
    }
    return typeof v === 'object' ? JSON.stringify(v) : String(v);
};

export class Session {
    /**
     * @param {object} program program model
     * @param {object} [options]
     * @param {?number} [options.seed] seed of Random (the same in every run of this session, so a step back repeats it)
     * @param {string[]} [options.inputs] values for the Input blocks, used before the user is asked
     */
    constructor(program, options = {}) {
        this.program = program;
        this.options = options;
        this.seed = options.seed ?? Math.floor(Math.random() * 2147483646) + 1;
        this.reset();
    }

    /**
     * Start again.
     *
     * @param {string[]} [inputs] values for the Input blocks (default: the ones of the options)
     */
    reset(inputs = this.options.inputs || []) {
        this.queue = inputs.slice();
        this.inputs = []; // The values the run has read.
        this.calls = usesCalls(this.program);
        this.tree = this.calls ? new CallTreeModel() : null;
        this.track = usesArrays(this.program);
        if (this.track && !this.indexOf) {
            this.indexOf = indexNames(this.program);
            this.ranges = rangeMarkers(this.program);
        }
        this.arrays = [];
        this.counts = null;
        this.history = new Map();
        this.gen = execute(this.program, {seed: this.seed, calls: this.calls, track: this.track});
        this.state = 'ready'; // Ready, running, input, done or error.
        this.out = '';
        this.current = null;
        this.branch = null;
        this.vars = [];
        this.error = '';
        this.inputError = '';
        this.waiting = null;
        this.feed = undefined;
        this.steps = 0;
        this.trace = [];
        this.traceFull = false;
        this.last = new Map();
    }

    /**
     * The arrays of a step for the panel: values, the index variables over the elements, ranges, the part of a stack or
     * a queue in use, the elements read and written, and a swap.
     *
     * @param {object} ev step event (or done event) with arrays
     */
    setArrays(ev) {
        if (!this.track || !Array.isArray(ev.arrays)) {
            return;
        }
        const ints = new Map((ev.vars || []).filter((v) => typeof v.value === 'number' && Number.isInteger(v.value))
            .map((v) => [v.name.toLowerCase(), {value: v.value}]));
        this.counts = ev.counts || null;
        this.arrays = ev.arrays.slice(0, MAX_ARRAYS).map((a) => {
            const key = a.name.toLowerCase();
            const flat = a.dims === 1;
            const marks = new Map();
            (this.indexOf.get(key) || []).forEach((n) => {
                if (ints.has(n)) {
                    const i = ints.get(n).value;
                    marks.set(i, [...(marks.get(i) || []), n]);
                }
            });
            const hist = this.history.get(key) || [];
            const swap = flat ? swapIn(hist, a.value) : null;
            this.history.set(key, [...hist, a.value.slice()].slice(-HISTORY));
            return {
                name: a.name, type: a.type, dims: a.dims, length: a.length, shape: flat ? guessShape(a.name) : 'grid',
                items: flat ? a.value.map(cellText) : a.value,
                marks: [...marks].map(([i, names]) => ({i, names})),
                ranges: this.ranges.filter((r) => !r.array || r.array === key).map((r) => rangeAt(r, ints, a.length)).filter(Boolean),
                regions: flat ? {stack: activeRegion('stack', ints, a.length), queue: activeRegion('queue', ints, a.length)} : {},
                tree: flat ? treeLayout(a.length) : [],
                access: (ev.access || []).filter((x) => x.name.toLowerCase() === key),
                swap,
            };
        });
    }

    setVars(vars) {
        const now = new Map();
        const row = {};
        let changed = false;
        this.vars = vars.map((v) => {
            const text = show(v.value);
            now.set(v.name, text);
            const diff = this.last.get(v.name) !== text;
            changed = changed || diff;
            row[v.name] = text;
            return {name: v.name, type: v.type, value: text, changed: diff && this.steps > 0};
        });
        if (changed) {
            if (this.trace.length < MAX_TRACE) {
                this.trace.push({step: this.steps, block: this.current, values: row});
            } else {
                this.traceFull = true;
            }
        }
        this.last = now;
    }

    /**
     * Run to the next block (or to an input request, the end or an error).
     *
     * @returns {object} view
     */
    step() {
        if (this.state !== 'ready' && this.state !== 'running') {
            return this.view();
        }
        this.branch = null;
        try {
            for (;;) {
                const r = this.gen.next(this.feed);
                this.feed = undefined;
                if (r.done) {
                    this.state = 'done';
                    this.current = null;
                    break;
                }
                const ev = r.value;
                if (this.tree) {
                    this.tree.apply(ev);
                }
                if (ev.event === 'output') {
                    this.out += ev.text;
                } else if (ev.event === 'branch') {
                    this.branch = {id: ev.id, taken: ev.taken, branch: ev.branch};
                } else if (ev.event === 'input' && this.queue.length) {
                    // A value that is already there (given in advance, or entered before a step back).
                    const text = this.queue.shift();
                    parseInputValue(text, ev.type);
                    this.out += `${text}\n`;
                    this.inputs.push(text);
                    this.feed = text;
                } else if (ev.event === 'input') {
                    this.state = 'input';
                    this.waiting = {name: ev.name, type: ev.type};
                    break;
                } else if (ev.event === 'step') {
                    this.state = 'running';
                    this.steps++;
                    this.current = ev.id;
                    this.setVars(ev.vars);
                    this.setArrays(ev);
                    break;
                } else if (ev.event === 'done') {
                    this.state = 'done';
                    this.current = null;
                    this.setVars(ev.vars);
                    this.setArrays(ev);
                    break;
                }
            }
        } catch (e) {
            this.state = 'error';
            this.error = errorText(e);
        }
        return this.view();
    }

    /**
     * Answer an input request.
     *
     * @param {string} text what the user typed
     * @returns {object} view
     */
    provide(text) {
        if (this.state !== 'input') {
            return this.view();
        }
        try {
            parseInputValue(text, this.waiting.type);
        } catch (e) {
            this.inputError = errorText(e);
            return this.view();
        }
        this.inputError = '';
        this.out += `${text}\n`;
        this.inputs.push(text);
        this.feed = text;
        this.waiting = null;
        this.state = 'running';
        return this.step();
    }

    /**
     * One step back: the run starts again with the same seed and the same input values and stops one step earlier. The
     * values already read are used again when the run goes forward.
     *
     * @returns {object} view
     */
    back() {
        if (this.steps < 1) {
            return this.view();
        }
        const target = this.steps - 1;
        this.reset([...this.inputs, ...this.queue]);
        while (this.steps < target && (this.state === 'ready' || this.state === 'running')) {
            this.step();
        }
        return this.view();
    }

    /** @returns {?object} the call tree for the panel (null when the program has one function) */
    callTree() {
        if (!this.tree || !this.tree.root) {
            return this.tree ? {root: null, hidden: 0, count: 0} : null;
        }
        const cur = this.tree.current;
        const node = (n) => ({label: n.label, value: n.done ? n.value : null, done: n.done, cur: n === cur,
            repeated: this.tree.isRepeated(n), children: n.children.map(node)});
        return {root: node(this.tree.root), hidden: this.tree.hidden, count: this.tree.count};
    }

    /** @returns {object} what the panel shows */
    view() {
        return {
            state: this.state, out: this.out, current: this.current, branch: this.branch, vars: this.vars,
            error: this.error, inputError: this.inputError, waiting: this.waiting, steps: this.steps,
            trace: this.trace, traceFull: this.traceFull, tree: this.callTree(), arrays: this.arrays, counts: this.counts,
        };
    }
}
