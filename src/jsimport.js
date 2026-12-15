/**
 * JavaScript and TypeScript import: the code is parsed (acorn), written as Python text with a table of source lines, and the
 * Python importer of the Moodle plugin makes the blocks (it works out the types from the values). Every block keeps the line
 * of the JavaScript statement it came from. What cannot be written in Python stays a line that the importer reports as a
 * warning.
 *
 * @license GPL-3.0-or-later
 */
import * as acorn from 'acorn';
import {importPython} from '../../moodle-tiny_algorithm/amd/src/codeimport.js';
import {walk} from '../../moodle-tiny_algorithm/amd/src/model.js';

/**
 * The text with strings, templates and comments blanked (same length, same line ends), to search code without false hits.
 *
 * @param {string} src
 * @returns {string}
 */
const mask = (src) => {
    let out = '';
    for (let i = 0; i < src.length; i++) {
        const c = src[i];
        const blank = (ch) => (ch === '\n' ? '\n' : ' ');
        if (c === '/' && src[i + 1] === '/') {
            while (i < src.length && src[i] !== '\n') {
                out += ' ';
                i++;
            }
            out += i < src.length ? '\n' : '';
        } else if (c === '/' && src[i + 1] === '*') {
            const end = src.indexOf('*/', i + 2);
            const stop = end < 0 ? src.length : end + 2;
            for (; i < stop; i++) {
                out += blank(src[i]);
            }
            i--;
        } else if (c === '"' || c === "'" || c === '`') {
            out += c;
            i++;
            while (i < src.length && src[i] !== c) {
                if (src[i] === '\\') {
                    out += ' ';
                    i++;
                }
                out += i < src.length ? blank(src[i]) : '';
                i++;
            }
            out += c;
        } else {
            out += c;
        }
    }
    return out;
};

/** @returns {number} index of the bracket that closes the one at `open` (in masked text), or -1 */
const closing = (text, open) => {
    const pairs = {'(': ')', '[': ']', '{': '}', '<': '>'};
    const stack = [];
    for (let i = open; i < text.length; i++) {
        const c = text[i];
        if (c === '(' || c === '[' || c === '{') {
            stack.push(pairs[c]);
        } else if (c === ')' || c === ']' || c === '}') {
            if (stack.pop() !== c) {
                return -1;
            }
            if (!stack.length) {
                return i;
            }
        }
    }
    return -1;
};

/**
 * Remove the TypeScript types: annotations of parameters, variables and results, as casts, interface and type declarations.
 * Only characters are deleted (line ends stay), so the line numbers do not change.
 *
 * @param {string} src
 * @returns {string}
 */
export const stripTypes = (src) => {
    const masked = mask(src);
    const cuts = [];
    const add = (from, to) => {
        if (to > from) {
            cuts.push([from, to]);
        }
    };
    // Blocks: interface X { ... } and type X = ...;
    for (const m of masked.matchAll(/^[ \t]*(?:export\s+)?interface\s+\w+[^{]*\{/gm)) {
        const end = closing(masked, m.index + m[0].length - 1);
        add(m.index, end + 1);
    }
    for (const m of masked.matchAll(/^[ \t]*(?:export\s+)?type\s+\w+(?:<[^>]*>)?\s*=[^;\n]*;?/gm)) {
        add(m.index, m.index + m[0].length);
    }
    // let x: T = ...  (not through = ; or a line end)
    for (const m of masked.matchAll(/\b(?:let|const|var)\s+[\w$]+(\s*!?\s*:\s*[^=;\n]+?)(?=\s*(?:=|;|\n|$))/g)) {
        add(m.index + m[0].length - m[1].length, m.index + m[0].length);
    }
    // Parameter lists of functions and arrows, with the result type.
    const heads = [];
    for (const m of masked.matchAll(/\bfunction\b[^(\n]*\(/g)) {
        heads.push(m.index + m[0].length - 1);
    }
    for (const m of masked.matchAll(/\)\s*(?::\s*[^{=;\n]+?)?\s*=>/g)) {
        let depth = 0;
        for (let i = m.index; i >= 0; i--) {
            depth += masked[i] === ')' ? 1 : masked[i] === '(' ? -1 : 0;
            if (depth === 0) {
                heads.push(i);
                break;
            }
        }
    }
    for (const open of heads) {
        const close = closing(masked, open);
        if (close < 0) {
            continue;
        }
        // Split the list at the commas outside brackets and <>.
        let depth = 0;
        let from = open + 1;
        const part = (to) => {
            const seg = masked.slice(from, to);
            const colon = seg.search(/\??\s*:/);
            if (colon >= 0) {
                const eq = seg.indexOf('=', colon);
                add(from + colon, eq >= 0 ? from + eq : to);
            }
        };
        for (let i = open + 1; i < close; i++) {
            const c = masked[i];
            if ('([{<'.includes(c)) {
                depth++;
            } else if (')]}>'.includes(c) && !(c === '>' && masked[i - 1] === '=')) {
                depth--;
            } else if (c === ',' && depth === 0) {
                part(i);
                from = i + 1;
            }
        }
        part(close);
        const after = /^\s*:\s*[^{=;\n]+?(?=\s*(?:\{|=>))/.exec(masked.slice(close + 1));
        if (after) {
            add(close + 1, close + 1 + after[0].length);
        }
    }
    // Casts: x as T
    for (const m of masked.matchAll(/\s+as\s+(?:const|[A-Za-z_][\w.]*(?:<[^>]*>)?(?:\[\])*)/g)) {
        add(m.index, m.index + m[0].length);
    }
    cuts.sort((a, b) => a[0] - b[0]);
    let out = '';
    let pos = 0;
    for (const [from, to] of cuts) {
        if (from < pos) {
            continue;
        }
        out += src.slice(pos, from) + src.slice(from, to).replace(/[^\n]/g, '');
        pos = to;
    }
    return out + src.slice(pos);
};

const MATH = {floor: 'math.floor', ceil: 'math.ceil', sqrt: 'math.sqrt', abs: 'abs', round: 'round', sin: 'math.sin',
    cos: 'math.cos', tan: 'math.tan', log: 'math.log', exp: 'math.exp', max: 'max', min: 'min', pow: null};
const BINARY = {'===': '==', '!==': '!=', '==': '==', '!=': '!=', '<': '<', '<=': '<=', '>': '>', '>=': '>=',
    '+': '+', '-': '-', '*': '*', '/': '/', '%': '%', '**': '**'};

class Unsupported extends Error {}

/** Writes the Python text; every line remembers the JavaScript line it came from. */
class Writer {
    constructor(src) {
        this.src = src;
        this.lines = [];
    }

    emit(indent, text, node) {
        this.lines.push({text: '    '.repeat(indent) + text, line: node.loc.start.line});
    }

    source(node) {
        return this.src.slice(node.start, node.end).split('\n')[0].trim();
    }

    stringy(n) {
        return n.type === 'TemplateLiteral' || (n.type === 'Literal' && typeof n.value === 'string') ||
            (n.type === 'BinaryExpression' && n.operator === '+' && (this.stringy(n.left) || this.stringy(n.right)));
    }

    expr(n) {
        switch (n.type) {
            case 'Literal':
                if (typeof n.value === 'string') {
                    return JSON.stringify(n.value);
                }
                if (typeof n.value === 'boolean') {
                    return n.value ? 'True' : 'False';
                }
                if (typeof n.value === 'number') {
                    return n.raw;
                }
                throw new Unsupported();
            case 'Identifier':
                if (n.name === 'undefined' || n.name === 'NaN' || n.name === 'Infinity') {
                    throw new Unsupported();
                }
                return n.name;
            case 'TemplateLiteral': {
                const parts = [];
                n.quasis.forEach((q, i) => {
                    if (q.value.cooked) {
                        parts.push(JSON.stringify(q.value.cooked));
                    }
                    if (n.expressions[i]) {
                        const e = n.expressions[i];
                        parts.push(this.stringy(e) ? this.expr(e) : `str(${this.expr(e)})`);
                    }
                });
                return parts.length ? parts.join(' + ') : '""';
            }
            case 'BinaryExpression': {
                const op = BINARY[n.operator];
                if (!op) {
                    throw new Unsupported();
                }
                let l = this.expr(n.left);
                let r = this.expr(n.right);
                if (op === '+' && (this.stringy(n.left) !== this.stringy(n.right))) {
                    l = this.stringy(n.left) ? l : `str(${l})`;
                    r = this.stringy(n.right) ? r : `str(${r})`;
                }
                return `(${l} ${op} ${r})`;
            }
            case 'LogicalExpression':
                if (n.operator === '??') {
                    throw new Unsupported();
                }
                return `(${this.expr(n.left)} ${n.operator === '&&' ? 'and' : 'or'} ${this.expr(n.right)})`;
            case 'UnaryExpression':
                if (n.operator === '!') {
                    return `(not ${this.expr(n.argument)})`;
                }
                if (n.operator === '-' || n.operator === '+') {
                    return `(${n.operator}${this.expr(n.argument)})`;
                }
                throw new Unsupported();
            case 'ConditionalExpression':
                throw new Unsupported(); // Only whole statements, see choose().
            case 'MemberExpression':
                if (!n.computed && n.property.name === 'length') {
                    return `len(${this.expr(n.object)})`;
                }
                if (n.computed) {
                    return `${this.expr(n.object)}[${this.expr(n.property)}]`;
                }
                if (n.object.name === 'Math' && n.property.name === 'PI') {
                    return '3.141592653589793';
                }
                throw new Unsupported();
            case 'ArrayExpression':
                if (n.elements.some((e) => !e || e.type === 'SpreadElement')) {
                    throw new Unsupported();
                }
                return `[${n.elements.map((e) => this.expr(e)).join(', ')}]`;
            case 'NewExpression':
            case 'CallExpression':
                return this.call(n);
            default:
                throw new Unsupported();
        }
    }

    call(n) {
        const c = n.callee;
        // Array.from({length: r}, () => Array(c).fill(v)) -> a matrix (the arguments are not expressions).
        if (c.type === 'MemberExpression' && c.object.name === 'Array' && c.property.name === 'from' &&
            n.arguments.length === 2 && n.arguments[1].body && n.arguments[0].type === 'ObjectExpression') {
            const len = n.arguments[0].properties[0] && n.arguments[0].properties[0].value;
            const row = n.arguments[1].body;
            if (len && row.type === 'CallExpression') {
                const fill = row.callee && row.callee.property && row.callee.property.name === 'fill' ? row.callee.object : null;
                if (fill && fill.type === 'CallExpression' && fill.callee.name === 'Array' && fill.arguments.length === 1 &&
                    row.arguments.length === 1) {
                    return `[[${this.expr(row.arguments[0])}] * ${this.expr(fill.arguments[0])} for _i in range(${this.expr(len)})]`;
                }
            }
            throw new Unsupported();
        }
        const args = n.arguments.map((a) => this.expr(a));
        if (n.type === 'NewExpression') {
            if (c.name === 'Array' && args.length === 1) {
                return `([0] * ${args[0]})`;
            }
            throw new Unsupported();
        }
        if (c.type === 'Identifier') {
            const map = {parseInt: 'int', parseFloat: 'float', Number: 'float', String: 'str', prompt: 'input'};
            if (c.name === 'Array' && args.length === 1) {
                return `([0] * ${args[0]})`;
            }
            return `${map[c.name] || c.name}(${args.join(', ')})`;
        }
        if (c.type === 'MemberExpression' && !c.computed) {
            const obj = c.object.name;
            const name = c.property.name;
            // arr.push(x) on an array that grows: the call Append(arr, x) of the algorithm.
            if (name === 'push' && args.length === 1 && c.object.type === 'Identifier') {
                return `${obj}.append(${args[0]})`;
            }
            if (obj === 'Math' && name === 'pow' && args.length === 2) {
                return `(${args[0]} ** ${args[1]})`;
            }
            if (obj === 'Math' && MATH[name]) {
                return `${MATH[name]}(${args.join(', ')})`;
            }
            if (obj === 'console' && (name === 'log' || name === 'info')) {
                return `print(${args.join(', ')})`;
            }
            if ((obj === 'readlineSync' || obj === 'rl') && (name === 'question' || name === 'questionInt')) {
                return `${name === 'questionInt' ? 'int(input' : 'input'}(${args.join(', ')})${name === 'questionInt' ? ')' : ''}`;
            }
            // Array(n).fill(v)
            if (name === 'fill' && c.object.type === 'CallExpression' && c.object.callee.name === 'Array') {
                return `([${args[0]}] * ${this.expr(c.object.arguments[0])})`;
            }
        }
        throw new Unsupported();
    }

    /** A for loop in the form for (i = a; i < b; i++) as "i, range arguments", or null. */
    counting(n) {
        const init = n.init;
        let name;
        let from;
        if (init && init.type === 'VariableDeclaration' && init.declarations.length === 1 && init.declarations[0].init) {
            name = init.declarations[0].id.name;
            from = init.declarations[0].init;
        } else if (init && init.type === 'AssignmentExpression' && init.operator === '=' && init.left.type === 'Identifier') {
            name = init.left.name;
            from = init.right;
        } else {
            return null;
        }
        const t = n.test;
        const u = n.update;
        if (!t || !u || t.type !== 'BinaryExpression' || t.left.type !== 'Identifier' || t.left.name !== name) {
            return null;
        }
        let step = null;
        if (u.type === 'UpdateExpression' && u.argument.name === name) {
            step = u.operator === '++' ? '1' : '-1';
        } else if (u.type === 'AssignmentExpression' && u.left.name === name && (u.operator === '+=' || u.operator === '-=')) {
            step = (u.operator === '-=' ? '-' : '') + this.expr(u.right);
            if (u.right.type !== 'Literal') {
                return null;
            }
        } else {
            return null;
        }
        const down = step.startsWith('-');
        const to = this.expr(t.right);
        const ok = {'<': !down, '<=': !down, '>': down, '>=': down}[t.operator];
        if (!ok) {
            return null;
        }
        const unit = down ? -1 : 1;
        const end = t.operator === '<' || t.operator === '>' ? to : `(${to}) ${unit > 0 ? '+' : '-'} 1`;
        return {name, args: `${this.expr(from)}, ${end}${step === '1' ? '' : ', ' + step}`};
    }

    /** @returns {?{size: string, value: string}} for Array(n).fill(v) with a value other than 0 */
    filled(v) {
        if (v.type !== 'CallExpression' || v.callee.type !== 'MemberExpression' || v.callee.property.name !== 'fill' ||
            v.arguments.length !== 1 || v.callee.object.type !== 'CallExpression' && v.callee.object.type !== 'NewExpression') {
            return null;
        }
        const arr = v.callee.object;
        if (!arr.callee || arr.callee.name !== 'Array' || arr.arguments.length !== 1) {
            return null;
        }
        const value = v.arguments[0];
        if (value.type === 'Literal' && value.value === 0) {
            return null;
        }
        return {size: this.expr(arr.arguments[0]), value: this.expr(value)};
    }

    /** @returns {boolean} a ternary, or Math.max / Math.min of two plain values (written as if / else) */
    isChoice(v) {
        return v.type === 'ConditionalExpression' || (v.type === 'CallExpression' && v.callee.type === 'MemberExpression' &&
            v.callee.object.name === 'Math' && ['max', 'min'].includes(v.callee.property.name) && v.arguments.length === 2 &&
            v.arguments.every((a) => ['Identifier', 'Literal', 'MemberExpression'].includes(a.type)));
    }

    /**
     * A statement whose value is a ternary: if / else with the statement in both branches (nested ternaries nest).
     *
     * @param {object} value the expression
     * @param {function(object, number): void} write writes the statement for a plain value
     * @param {number} indent
     * @param {object} node
     */
    choose(value, write, indent, node) {
        const c = value.type === 'CallExpression' && value.callee.type === 'MemberExpression' && value.callee.object.name === 'Math' &&
            (value.callee.property.name === 'max' || value.callee.property.name === 'min') && value.arguments.length === 2 &&
            value.arguments.every((a) => a.type === 'Identifier' || a.type === 'Literal' || a.type === 'MemberExpression') ? value : null;
        if (c) {
            const [a, b] = c.arguments;
            const op = c.callee.property.name === 'max' ? '>' : '<';
            value = {type: 'ConditionalExpression', test: {type: 'BinaryExpression', operator: op, left: a, right: b},
                consequent: a, alternate: b};
        }
        if (value.type !== 'ConditionalExpression') {
            write(value, indent);
            return;
        }
        this.emit(indent, `if ${this.expr(value.test)}:`, node);
        this.choose(value.consequent, write, indent + 1, node);
        this.emit(indent, 'else:', node);
        this.choose(value.alternate, write, indent + 1, node);
    }

    body(n, indent) {
        const list = n.type === 'BlockStatement' ? n.body : [n];
        const before = this.lines.length;
        list.forEach((s) => this.stmt(s, indent));
        if (this.lines.length === before) {
            this.emit(indent, 'pass', n);
        }
    }

    assign(n, indent, node) {
        const op = n.operator;
        if (n.left.type !== 'Identifier' && n.left.type !== 'MemberExpression') {
            throw new Unsupported();
        }
        const target = this.expr(n.left);
        if (op === '=' && this.isChoice(n.right)) {
            this.choose(n.right, (v, ind) => this.emit(ind, `${target} = ${this.expr(v)}`, node), indent, node);
        } else if (op === '=') {
            this.emit(indent, `${target} = ${this.expr(n.right)}`, node);
        } else if (BINARY[op.slice(0, -1)] && op.endsWith('=')) {
            this.emit(indent, `${target} = ${target} ${BINARY[op.slice(0, -1)]} (${this.expr(n.right)})`, node);
        } else {
            throw new Unsupported();
        }
    }

    func(name, fn, indent, node) {
        if (fn.params.some((p) => p.type !== 'Identifier' && p.type !== 'AssignmentPattern')) {
            throw new Unsupported();
        }
        const params = fn.params.map((p) => (p.type === 'Identifier' ? p.name : p.left.name));
        this.emit(indent, `def ${name}(${params.join(', ')}):`, node);
        if (fn.body.type === 'BlockStatement') {
            this.body(fn.body, indent + 1);
        } else {
            this.choose(fn.body, (v, ind) => this.emit(ind, `return ${this.expr(v)}`, fn.body), indent + 1, fn.body);
        }
        this.emit(indent, '', node);
    }

    stmt(n, indent) {
        const keep = this.lines.length;
        try {
            this.statement(n, indent);
        } catch (err) {
            if (!(err instanceof Unsupported)) {
                throw err;
            }
            this.lines.length = keep; // Nothing of a statement that cannot be read stays.
            // Written as it is: the Python importer cannot read it and reports the line.
            this.emit(indent, this.source(n), n);
        }
    }

    statement(n, indent) {
        switch (n.type) {
            case 'EmptyStatement':
                return;
            case 'BlockStatement':
                n.body.forEach((s) => this.stmt(s, indent));
                return;
            case 'VariableDeclaration':
                n.declarations.forEach((d) => {
                    if (d.id.type !== 'Identifier') {
                        throw new Unsupported();
                    }
                    if (d.init && (d.init.type === 'ArrowFunctionExpression' || d.init.type === 'FunctionExpression')) {
                        this.func(d.id.name, d.init, indent, d);
                    } else if (d.init && this.filled(d.init)) {
                        // Array(n).fill(v) with v other than 0: the array, then a loop that fills it.
                        const f = this.filled(d.init);
                        this.emit(indent, `${d.id.name} = [0] * ${f.size}`, d);
                        this.emit(indent, `for _f in range(0, ${f.size}):`, d);
                        this.emit(indent + 1, `${d.id.name}[_f] = ${f.value}`, d);
                    } else if (d.init && this.isChoice(d.init)) {
                        this.choose(d.init, (v, ind) => this.emit(ind, `${d.id.name} = ${this.expr(v)}`, d), indent, d);
                    } else if (d.init) {
                        this.emit(indent, `${d.id.name} = ${this.expr(d.init)}`, d);
                    }
                });
                return;
            case 'FunctionDeclaration':
                this.func(n.id.name, n, indent, n);
                return;
            case 'ExpressionStatement': {
                const e = n.expression;
                if (e.type === 'SequenceExpression') {
                    e.expressions.forEach((x) => this.statement({type: 'ExpressionStatement', expression: x, loc: x.loc,
                        start: x.start, end: x.end}, indent));
                } else if (e.type === 'AssignmentExpression') {
                    this.assign(e, indent, n);
                } else if (e.type === 'UpdateExpression') {
                    const t = this.expr(e.argument);
                    this.emit(indent, `${t} = ${t} ${e.operator === '++' ? '+' : '-'} 1`, n);
                } else if (e.type === 'CallExpression') {
                    this.emit(indent, this.expr(e), n);
                } else {
                    throw new Unsupported();
                }
                return;
            }
            case 'ReturnStatement':
                if (n.argument && this.isChoice(n.argument)) {
                    this.choose(n.argument, (v, ind) => this.emit(ind, `return ${this.expr(v)}`, n), indent, n);
                    return;
                }
                this.emit(indent, n.argument ? `return ${this.expr(n.argument)}` : 'return', n);
                return;
            case 'BreakStatement':
                if (n.label) {
                    throw new Unsupported();
                }
                this.emit(indent, 'break', n);
                return;
            case 'ContinueStatement':
                if (n.label) {
                    throw new Unsupported();
                }
                this.emit(indent, 'continue', n);
                return;
            case 'IfStatement': {
                let cur = n;
                let word = 'if';
                while (cur) {
                    this.emit(indent, `${word} ${this.expr(cur.test)}:`, cur);
                    this.body(cur.consequent, indent + 1);
                    if (cur.alternate && cur.alternate.type === 'IfStatement') {
                        cur = cur.alternate;
                        word = 'elif';
                    } else {
                        if (cur.alternate) {
                            this.emit(indent, 'else:', cur.alternate);
                            this.body(cur.alternate, indent + 1);
                        }
                        cur = null;
                    }
                }
                return;
            }
            case 'WhileStatement':
                this.emit(indent, `while ${this.expr(n.test)}:`, n);
                this.body(n.body, indent + 1);
                return;
            case 'DoWhileStatement':
                this.emit(indent, 'while True:', n);
                this.body(n.body, indent + 1);
                this.emit(indent + 1, `if not ${this.expr(n.test)}:`, n.test);
                this.emit(indent + 2, 'break', n.test);
                return;
            case 'ForStatement': {
                const c = this.counting(n);
                if (c) {
                    this.emit(indent, `for ${c.name} in range(${c.args}):`, n);
                    this.body(n.body, indent + 1);
                    return;
                }
                // A general for: init, while test, update at the end of the body.
                if (n.init) {
                    this.statement(n.init.type === 'VariableDeclaration' ? n.init :
                        {type: 'ExpressionStatement', expression: n.init, loc: n.loc, start: n.start, end: n.end}, indent);
                }
                this.emit(indent, `while ${n.test ? this.expr(n.test) : 'True'}:`, n);
                this.body(n.body, indent + 1);
                if (n.update) {
                    this.statement({type: 'ExpressionStatement', expression: n.update, loc: n.update.loc,
                        start: n.update.start, end: n.update.end}, indent + 1);
                }
                return;
            }
            case 'ForOfStatement': {
                const d = n.left.type === 'VariableDeclaration' ? n.left.declarations[0].id : n.left;
                if (d.type !== 'Identifier') {
                    throw new Unsupported();
                }
                const list = this.expr(n.right);
                const idx = `_i_${d.name}`;
                this.emit(indent, `for ${idx} in range(0, len(${list})):`, n);
                this.emit(indent + 1, `${d.name} = ${list}[${idx}]`, n);
                this.body(n.body, indent + 1);
                return;
            }
            case 'SwitchStatement':
                this.switchStatement(n, indent);
                return;
            default:
                throw new Unsupported();
        }
    }

    /** switch as if / elif / else: every case ends with break (or return); empty cases join the next one. */
    switchStatement(n, indent) {
        const subject = this.expr(n.discriminant);
        const groups = [];
        let tests = [];
        n.cases.forEach((c, i) => {
            tests.push(c.test ? `${subject} == ${this.expr(c.test)}` : null);
            if (!c.consequent.length && i < n.cases.length - 1) {
                return;
            }
            const last = c.consequent[c.consequent.length - 1];
            const ends = last && (last.type === 'BreakStatement' || last.type === 'ReturnStatement' ||
                last.type === 'ContinueStatement');
            if (c.consequent.length && !ends && i < n.cases.length - 1) {
                throw new Unsupported(); // Falls through.
            }
            groups.push({tests, body: last && last.type === 'BreakStatement' ? c.consequent.slice(0, -1) : c.consequent, node: c});
            tests = [];
        });
        groups.forEach((g, i) => {
            if (g.tests.includes(null)) {
                if (i === 0) {
                    this.emit(indent, 'if True:', g.node);
                } else {
                    this.emit(indent, 'else:', g.node);
                }
            } else {
                this.emit(indent, `${i === 0 ? 'if' : 'elif'} ${g.tests.join(' or ')}:`, g.node);
            }
            const before = this.lines.length;
            g.body.forEach((s) => this.stmt(s, indent + 1));
            if (this.lines.length === before) {
                this.emit(indent + 1, 'pass', g.node);
            }
        });
    }
}

/**
 * Import JavaScript or TypeScript code into an algorithm model.
 *
 * @param {string} code
 * @param {{name?: string, lines?: boolean, typescript?: boolean}} [opts]
 * @returns {{program: object, blocks: number, warnings: Array<{line: number, text: string}>}}
 */
export const importJs = (code, opts = {}) => {
    const text = String(code || '');
    const src = opts.typescript ? stripTypes(text) : text;
    let ast;
    try {
        ast = acorn.parse(src, {ecmaVersion: 'latest', locations: true, allowReturnOutsideFunction: true,
            allowAwaitOutsideFunction: true});
    } catch (err) {
        const line = err.loc ? err.loc.line : 1;
        return {program: importPython('', {name: opts.name}).program, blocks: 0,
            warnings: [{line, text: err.message.replace(/\s*\(\d+:\d+\)$/, '')}]};
    }
    const w = new Writer(src);
    ast.body.forEach((s) => w.stmt(s, 0));
    const py = w.lines.map((l) => l.text).join('\n') + '\n';
    const result = importPython(py, {name: opts.name || 'Program', lines: true});
    const srcLines = text.split('\n');
    const at = (pyLine) => (w.lines[pyLine - 1] ? w.lines[pyLine - 1].line : pyLine);
    if (opts.lines) {
        result.program.functions.forEach((f) => walk(f.body, (b) => {
            if (b.line) {
                b.line = at(b.line);
            }
        }));
    }
    const warnings = (result.warnings || []).map((x) => {
        const line = at(x.line || 1);
        const own = w.lines[(x.line || 1) - 1];
        // A line left as it was written shows the JavaScript text.
        return {line, text: own && x.text === own.text.trim() && srcLines[line - 1] ? srcLines[line - 1].trim() : x.text};
    });
    return {program: result.program, blocks: result.blocks, warnings};
};
