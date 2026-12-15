/**
 * The algorithm as a Scratch 3 project (.sb3): Main under the green flag, the other functions as My Blocks.
 * Variables, arrays (lists), say and ask, if, loops, the operators and the math functions are exported; what Scratch cannot say
 * is left out and listed as a warning (records, files, turtle). A function's result goes into the
 * variable "return value".
 *
 * @license GPL-3.0-or-later
 */
import {createHash} from 'node:crypto';
import {parseExpr} from '../../moodle-tiny_algorithm/amd/src/expr.js';

const RESULT = 'return value';
const NUM = 4;
const TEXT = 10;
const MATHOP = {sqrt: 'sqrt', abs: 'abs', floor: 'floor', ceil: 'ceiling', ceiling: 'ceiling', sin: 'sin', cos: 'cos', tan: 'tan',
    log: 'ln', ln: 'ln', exp: 'e ^'};
const ARITH = {'+': 'operator_add', '-': 'operator_subtract', '*': 'operator_multiply', '/': 'operator_divide', '%': 'operator_mod'};

const SVG = '<svg version="1.1" width="2" height="2" viewBox="-1 -1 2 2" xmlns="http://www.w3.org/2000/svg" ' +
    'xmlns:xlink="http://www.w3.org/1999/xlink"></svg>';

/** A zip with stored (not compressed) entries. */
const zip = (files) => {
    const table = Array.from({length: 256}, (_, n) => {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        }
        return c >>> 0;
    });
    const crc = (buf) => {
        let c = 0xFFFFFFFF;
        for (const b of buf) {
            c = table[(c ^ b) & 0xFF] ^ (c >>> 8);
        }
        return (c ^ 0xFFFFFFFF) >>> 0;
    };
    const parts = [];
    const central = [];
    let offset = 0;
    for (const f of files) {
        const name = Buffer.from(f.name, 'utf8');
        const sum = crc(f.data);
        const head = Buffer.alloc(30);
        head.writeUInt32LE(0x04034b50, 0);
        head.writeUInt16LE(20, 4);
        head.writeUInt16LE(0x0021, 12); // 1980-01-01
        head.writeUInt32LE(sum, 14);
        head.writeUInt32LE(f.data.length, 18);
        head.writeUInt32LE(f.data.length, 22);
        head.writeUInt16LE(name.length, 26);
        const rec = Buffer.alloc(46);
        rec.writeUInt32LE(0x02014b50, 0);
        rec.writeUInt16LE(20, 4);
        rec.writeUInt16LE(20, 6);
        rec.writeUInt16LE(0x0021, 14);
        rec.writeUInt32LE(sum, 16);
        rec.writeUInt32LE(f.data.length, 20);
        rec.writeUInt32LE(f.data.length, 24);
        rec.writeUInt16LE(name.length, 28);
        rec.writeUInt32LE(offset, 42);
        central.push(rec, name);
        parts.push(head, name, f.data);
        offset += 30 + name.length + f.data.length;
    }
    const dir = Buffer.concat(central);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0);
    end.writeUInt16LE(files.length, 8);
    end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(dir.length, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...parts, dir, end]);
};

/**
 * The program as the bytes of an .sb3 file.
 *
 * @param {object} program the algorithm
 * @param {string[]} [warnings] receives what Scratch cannot express
 * @returns {Buffer}
 */
export const exportScratch = (program, warnings = []) => {
    const blocks = {};
    const variables = new Map(); // Name to id.
    const lists = new Map(); // Name to id (the arrays).
    const columns = new Map(); // Name of a matrix to the text of its number of columns (a matrix is one list, row after row).
    let counter = 0;
    let params = new Set();
    let pre = null; // The blocks that must run before the statement being built (calls whose result it uses).
    let current = null; // The function being built.
    let temps = 0;
    const initial = new Map(); // A declared variable starts with a value of its type: text is empty, the rest 0.
    let flags = null; // The Break and Continue flags of the loop being built.
    let loopCount = 0;
    const warn = (msg) => {
        if (!warnings.includes(msg)) {
            warnings.push(msg);
        }
    };
    const variable = (name) => {
        if (!variables.has(name)) {
            variables.set(name, `v${variables.size}`);
        }
        return variables.get(name);
    };

    const list = (name) => {
        if (!lists.has(name)) {
            lists.set(name, `l${lists.size}`);
        }
        return lists.get(name);
    };
    const one = (index) => op2('operator_add', index, lit(1), ['NUM1', 'NUM2']); // Lists count from 1.
    /** The place of an element: one index, or row * columns + column for a matrix. */
    const elementAt = (name, index, index2) => {
        if (!index2) {
            return one(index);
        }
        const row = op2('operator_multiply', index, parse(columns.get(name)), ['NUM1', 'NUM2']);
        return one(op2('operator_add', row, index2, ['NUM1', 'NUM2']));
    };

    /** Make a block; inputs are {lit: [type, value]}, {block: id} or {sub: id} (a stack). */
    const make = (opcode, inputs = {}, fields = {}, extra = {}) => {
        const id = `b${counter++}`;
        const shape = {};
        for (const [key, v] of Object.entries(inputs)) {
            if (v.sub) {
                shape[key] = [2, v.sub];
                blocks[v.sub].parent = id;
            } else if (v.block) {
                shape[key] = v.bool ? [2, v.block] : [3, v.block, [v.type || NUM, '']];
                blocks[v.block].parent = id;
            } else {
                shape[key] = [1, v.lit];
            }
        }
        blocks[id] = {opcode, next: null, parent: null, inputs: shape, fields, shadow: false, topLevel: false, ...extra};
        return id;
    };
    const lit = (value, type = NUM) => ({lit: [type, String(value)]});
    const bool = (descriptor) => {
        if (descriptor.block && descriptor.bool) {
            return descriptor;
        }
        // A value used as a condition: it is true when it equals true.
        return {block: make('operator_equals', {OPERAND1: descriptor, OPERAND2: lit('true', TEXT)}), bool: true};
    };
    const op2 = (opcode, a, b, names, type = NUM, isBool = false) => ({
        block: make(opcode, {[names[0]]: a, [names[1]]: b}), type, bool: isBool});
    const not = (d) => ({block: make('operator_not', {OPERAND: bool(d)}), bool: true});

    const expr = (ast) => {
        switch (ast.k) {
            case 'num': return lit(ast.v);
            case 'str': return lit(ast.v, TEXT);
            case 'bool': return ast.v ? {block: make('operator_equals', {OPERAND1: lit(1, TEXT), OPERAND2: lit(1, TEXT)}), bool: true} :
                {block: make('operator_equals', {OPERAND1: lit(1, TEXT), OPERAND2: lit(2, TEXT)}), bool: true};
            case 'var':
                if (params.has(ast.name)) {
                    return {block: make('argument_reporter_string_number', {}, {VALUE: [ast.name, null]})};
                }
                return {block: make('data_variable', {}, {VARIABLE: [ast.name, variable(ast.name)]})};
            case 'un':
                if (ast.op === '!') {
                    return not(expr(ast.e));
                }
                return ast.op === '-' ? op2('operator_subtract', lit(0), expr(ast.e), ['NUM1', 'NUM2']) : expr(ast.e);
            case 'bin': return binary(ast);
            case 'call': return call(ast);
            case 'idx':
                if (!lists.has(ast.name) || (ast.index2 && !columns.has(ast.name))) {
                    warn('Records and other values have no counterpart in Scratch; they are exported as 0.');
                    return lit(0);
                }
                return {block: make('data_itemoflist', {INDEX: elementAt(ast.name, expr(ast.index), ast.index2 && expr(ast.index2))},
                    {LIST: [ast.name, list(ast.name)]})};
            default:
                warn('Records and other values have no counterpart in Scratch; they are exported as 0.');
                return lit(0);
        }
    };
    const binary = ({op, l, r}) => {
        const a = expr(l);
        const b = expr(r);
        const O = ['OPERAND1', 'OPERAND2'];
        const N = ['NUM1', 'NUM2'];
        switch (op) {
            case '<': return op2('operator_lt', a, b, O, TEXT, true);
            case '>': return op2('operator_gt', a, b, O, TEXT, true);
            case '==': return op2('operator_equals', a, b, O, TEXT, true);
            case '<=': return not(op2('operator_gt', a, b, O, TEXT, true));
            case '>=': return not(op2('operator_lt', a, b, O, TEXT, true));
            case '!=': return not(op2('operator_equals', a, b, O, TEXT, true));
            case '&&': return op2('operator_and', bool(a), bool(b), O, TEXT, true);
            case '||': return op2('operator_or', bool(a), bool(b), O, TEXT, true);
            case '&': return op2('operator_join', a, b, ['STRING1', 'STRING2'], TEXT);
            case '^':
                warn('Power (^) has no block in Scratch; it is exported as a product.');
                return op2('operator_multiply', a, b, N);
            default: return op2(ARITH[op], a, b, N);
        }
    };
    const call = ({name, args}) => {
        const n = name.toLowerCase();
        if (MATHOP[n] && args.length === 1) {
            return {block: make('operator_mathop', {NUM: expr(args[0])}, {OPERATOR: [MATHOP[n], null]})};
        }
        if (n === 'round' && args.length === 1) {
            return {block: make('operator_round', {NUM: expr(args[0])})};
        }
        if (n === 'random' && args.length === 1) {
            const top = op2('operator_subtract', expr(args[0]), lit(1), ['NUM1', 'NUM2']);
            return {block: make('operator_random', {FROM: lit(0), TO: top})};
        }
        const target = program.functions.find((f) => f.name === name);
        if (target && pre) {
            // A function that returns a value: call it, keep the result (the variable "return value") in a variable of its own.
            if (current === target || program.functions.some((f) => f === current && f.name === name)) {
                warn('Scratch variables are shared by all calls: a recursive function that returns a value can give wrong results.');
            }
            const temp = `result ${name} ${++temps}`;
            const read = {block: make('data_variable', {}, {VARIABLE: [RESULT, variable(RESULT)]})};
            pre.push(makeCall(target, args), set(temp, read));
            return {block: make('data_variable', {}, {VARIABLE: [temp, variable(temp)]})};
        }
        warn(`The call ${name}(...) as a value cannot be exported here (in a loop condition); it is exported as 0.`);
        return lit(0);
    };
    const cond = (text) => {
        const keep = pre;
        pre = null; // A condition of a loop is evaluated again every time: nothing can be put before it.
        const r = parse(text);
        pre = keep;
        return r;
    };
    const makeCall = (target, args) => {
        const ids = target.params.map((p) => `a_${target.name}_${p.name}`);
        const inputs = {};
        ids.forEach((id, i) => {
            inputs[id] = args[i] ? expr(args[i]) : lit('');
        });
        return make('procedures_call', inputs, {}, {mutation: {tagName: 'mutation', children: [], proccode: proccode(target),
            argumentids: JSON.stringify(ids), warp: 'false'}});
    };
    const parse = (text) => {
        try {
            return expr(parseExpr(String(text)));
        } catch (err) {
            warn(`The expression "${text}" could not be read; it is exported as 0.`);
            return lit(0);
        }
    };

    /** Link blocks one after the other; returns the id of the first (or null). */
    const chain = (ids) => {
        ids.forEach((id, i) => {
            if (i) {
                blocks[ids[i - 1]].next = id;
                blocks[id].parent = ids[i - 1];
            }
        });
        return ids.length ? ids[0] : null;
    };
    /** Does the statement contain a Break or a Continue of the loop it is in (not of a loop inside it)? */
    const mayJump = (b) => {
        if (b.type === 'break' || b.type === 'continue') {
            return true;
        }
        const lists = b.type === 'if' ? [b.then, b.else] : b.type === 'switch' ? [...(b.cases || []).map((c) => c.body), b.default] : [];
        return lists.some((l) => (l || []).some(mayJump));
    };
    /** The ids of the blocks of a list. After a statement that may jump, the rest runs only while no jump has been made. */
    const idsOf = (list) => {
        const ids = [];
        for (let i = 0; i < list.length; i++) {
            ids.push(...statement(list[i]));
            if (flags && i < list.length - 1 && mayJump(list[i])) {
                const rest = chain(idsOf(list.slice(i + 1)));
                if (rest) {
                    ids.push(make('control_if', {CONDITION: not(jumped()), SUBSTACK: {sub: rest}}));
                }
                break;
            }
        }
        return ids;
    };
    /** A list of statements as a stack of blocks; returns the id of the first (or null). */
    const stack = (list) => chain(idsOf(list));
    const flagIs = (name) => op2('operator_equals', {block: make('data_variable', {}, {VARIABLE: [name, variable(name)]})}, lit(1, TEXT),
        ['OPERAND1', 'OPERAND2'], TEXT, true);
    /** True when a Break or a Continue has been made in this round of the loop. */
    const jumped = () => op2('operator_or', bool(flagIs(flags.brk)), bool(flagIs(flags.cont)), ['OPERAND1', 'OPERAND2'], TEXT, true);
    /**
     * A loop whose body has a Break or a Continue: two flags, the break flag also ends the loop.
     *
     * @param {object} body the statements of the loop body
     * @param {Function} build (flagged) => ids of the blocks of the loop; flagged is false when the body has no jump
     * @returns {string[]} the ids
     */
    const loopWith = (body, build) => {
        if (!body.some(mayJump)) {
            return build(null);
        }
        const outer = flags;
        flags = {brk: `break ${++loopCount}`, cont: `continue ${loopCount}`};
        const mine = flags;
        const ids = [set(mine.brk, lit(0)), ...build(mine)];
        flags = outer;
        return ids;
    };
    /** The condition that stops a loop: the stop condition, or a Break. */
    const stopWhen = (condition, f) => (f ? op2('operator_or', bool(condition), bool(flagIs(f.brk)), ['OPERAND1', 'OPERAND2'], TEXT, true) :
        condition);
    const sub = (list) => {
        const id = stack(list);
        return id ? {sub: id} : null;
    };
    const withSub = (inputs, key, list) => {
        const s = sub(list);
        return s ? {...inputs, [key]: s} : inputs;
    };
    const set = (name, value) => make('data_setvariableto', {VALUE: value}, {VARIABLE: [name, variable(name)]});

    const handlers = {
        declare: (b) => {
            if (b.size) {
                // The list starts empty: delete what is there, then add one 0 for every element.
                const name = String(b.name).trim();
                const lid = list(name);
                const clear = make('data_deletealloflist', {}, {LIST: [name, lid]});
                const add = make('data_addtolist', {ITEM: lit(0, TEXT)}, {LIST: [name, lid]});
                if (b.size2) {
                    columns.set(name, String(b.size2));
                }
                const count = b.size2 ? op2('operator_multiply', parse(b.size), parse(b.size2), ['NUM1', 'NUM2']) : parse(b.size);
                const fill = make('control_repeat', {TIMES: count, SUBSTACK: {sub: add}});
                return [clear, fill];
            }
            String(b.name).split(',').map((n) => n.trim()).filter(Boolean).forEach((n) => {
                variable(n);
                initial.set(n, /^string$/i.test(String(b.varType)) ? '' : 0);
            });
            return [];
        },
        assign: (b) => {
            const element = /^\s*([A-Za-z_]\w*)\s*\[([^\]\[,]+)(?:,([^\]\[,]+))?\]\s*$/.exec(String(b.target));
            if (element && lists.has(element[1]) && (!element[3] || columns.has(element[1]))) {
                const at = elementAt(element[1], parse(element[2]), element[3] && parse(element[3]));
                return [make('data_replaceitemoflist', {INDEX: at, ITEM: parse(b.expr)}, {LIST: [element[1], list(element[1])]})];
            }
            if (!/^[A-Za-z_]\w*$/.test(String(b.target).trim())) {
                warn(`The assignment to ${b.target} (a matrix element or a field) has no counterpart in Scratch; it is left out.`);
                return [];
            }
            return [set(String(b.target).trim(), parse(b.expr))];
        },
        input: (b) => {
            const name = String(b.target).trim();
            const answer = {block: make('sensing_answer')};
            return [make('sensing_askandwait', {QUESTION: lit(`${name}?`, TEXT)}), set(name, answer)];
        },
        output: (b) => [make('looks_say', {MESSAGE: parse(b.expr)})],
        'if': (b) => {
            const cond = {CONDITION: bool(parse(b.cond))};
            if (b.else && b.else.length) {
                return [make('control_if_else', withSub(withSub(cond, 'SUBSTACK', b.then), 'SUBSTACK2', b.else))];
            }
            return [make('control_if', withSub(cond, 'SUBSTACK', b.then))];
        },
        'while': (b) => loopWith(b.body, (f) => {
            const body = f ? [set(f.cont, lit(0)), ...idsOf(b.body)] : idsOf(b.body);
            return [make('control_repeat_until', {CONDITION: stopWhen(not(cond(b.cond)), f), ...(body.length ? {SUBSTACK: {sub: chain(body)}} : {})})];
        }),
        dowhile: (b) => loopWith(b.body, (f) => {
            // The body runs once, then while the condition holds (the body is written twice).
            const round = () => (f ? [set(f.cont, lit(0)), ...idsOf(b.body)] : idsOf(b.body));
            const first = round();
            const body = round();
            return [...first, make('control_repeat_until', {CONDITION: stopWhen(not(cond(b.cond)), f),
                ...(body.length ? {SUBSTACK: {sub: chain(body)}} : {})})];
        }),
        'for': (b) => {
            const name = String(b.variable).trim();
            const step = String(b.step === undefined || b.step === '' ? '1' : b.step);
            const down = /^\s*-/.test(step);
            const start = set(name, parse(b.start));
            const loop = loopWith(b.body, (f) => {
                const read = () => parse(name);
                const done = down ? op2('operator_lt', read(), cond(b.end), ['OPERAND1', 'OPERAND2'], TEXT, true) :
                    op2('operator_gt', read(), cond(b.end), ['OPERAND1', 'OPERAND2'], TEXT, true);
                const change = make('data_changevariableby', {VALUE: parse(step)}, {VARIABLE: [name, variable(name)]});
                const body = [...(f ? [set(f.cont, lit(0))] : []), ...idsOf(b.body), change];
                return [make('control_repeat_until', {CONDITION: stopWhen(done, f), SUBSTACK: {sub: chain(body)}})];
            });
            return [start, ...loop];
        },
        call: (b) => {
            let ast;
            try {
                ast = parseExpr(String(b.expr));
            } catch (err) {
                ast = null;
            }
            if (!ast || ast.k !== 'call') {
                warn(`The statement ${b.expr} could not be exported.`);
                return [];
            }
            if (/^append$/i.test(ast.name) && ast.args.length === 2 && ast.args[0].k === 'var') {
                const name = ast.args[0].name;
                return [make('data_addtolist', {ITEM: expr(ast.args[1])}, {LIST: [name, list(name)]})];
            }
            const target = program.functions.find((f) => f.name === ast.name);
            if (!target) {
                warn(`The call ${ast.name}(...) is not exported (only your own functions can be called).`);
                return [];
            }
            return [makeCall(target, ast.args)];
        },
        'return': (b) => {
            // The value goes into the variable "return value", then the script of the function stops.
            const stop = make('control_stop', {}, {STOP_OPTION: ['this script', null]}, {mutation: {tagName: 'mutation', children: [],
                hasnext: 'false'}});
            return b.expr && String(b.expr).trim() ? [set(RESULT, parse(b.expr)), stop] : [stop];
        },
        'break': (b) => {
            if (!flags) {
                warn('A Break or Continue outside a loop has no counterpart in Scratch; it is left out.');
                return [];
            }
            return [set(b.type === 'break' ? flags.brk : flags.cont, lit(1))];
        },
        comment: () => [],
    };
    handlers.continue = handlers.break;
    handlers.switch = (b) => {
        // Cases become nested if / else.
        let rest = b.default || [];
        for (let i = b.cases.length - 1; i >= 0; i--) {
            const values = String(b.cases[i].value).split(',').map((v) => v.trim()).filter(Boolean);
            const cond = values.map((v) => binary({op: '==', l: parseExpr(b.expr), r: parseExpr(v)}))
                .reduce((a, c) => op2('operator_or', bool(a), bool(c), ['OPERAND1', 'OPERAND2'], TEXT, true));
            const inputs = withSub({CONDITION: bool(cond)}, 'SUBSTACK', b.cases[i].body);
            const elseStack = sub(rest);
            rest = [{__id: make(elseStack ? 'control_if_else' : 'control_if', elseStack ? {...inputs, SUBSTACK2: elseStack} : inputs)}];
        }
        return rest.map((r) => (r.__id ? r.__id : r)).slice(0, 1);
    };
    const statement = (b) => {
        const h = handlers[b.type];
        if (!h) {
            warn(`The block type ${b.type} has no counterpart in Scratch; it is left out.`);
            return [];
        }
        const outer = pre;
        pre = [];
        const made = h(b);
        const before = pre;
        pre = outer;
        return [...before, ...made];
    };
    const proccode = (f) => [f.name, ...f.params.map(() => '%s')].join(' ');

    let top = 0;
    const place = (id) => {
        blocks[id].topLevel = true;
        blocks[id].x = 20 + 380 * top++;
        blocks[id].y = 20;
    };
    // Variables used only by the declarations still exist.
    const main = program.functions.find((f) => f.name === 'Main') || program.functions[0];
    for (const f of program.functions) {
        params = new Set(f.params.map((p) => p.name));
        current = f;
        if (f === main) {
            const flag = make('event_whenflagclicked');
            const first = stack(f.body);
            if (first) {
                blocks[flag].next = first;
                blocks[first].parent = flag;
            }
            place(flag);
        } else {
            const ids = f.params.map((p) => `a_${f.name}_${p.name}`);
            const proto = make('procedures_prototype', {}, {}, {shadow: true, mutation: {tagName: 'mutation', children: [],
                proccode: proccode(f), argumentids: JSON.stringify(ids), argumentnames: JSON.stringify(f.params.map((p) => p.name)),
                argumentdefaults: JSON.stringify(f.params.map(() => '')), warp: 'false'}});
            const def = make('procedures_definition', {custom_block: {block: proto, type: 1}});
            const first = stack(f.body);
            if (first) {
                blocks[def].next = first;
                blocks[first].parent = def;
            }
            place(def);
        }
    }
    const vars = {};
    variables.forEach((id, name) => {
        vars[id] = [name, initial.has(name) ? initial.get(name) : 0];
    });
    const asset = (name) => ({assetId: createHash('md5').update(SVG).digest('hex'), name, dataFormat: 'svg', rotationCenterX: 1,
        rotationCenterY: 1, md5ext: `${createHash('md5').update(SVG).digest('hex')}.svg`});
    const listsOut = {};
    lists.forEach((id, name) => {
        listsOut[id] = [name, []];
    });
    const common = {lists: {}, broadcasts: {}, comments: {}, currentCostume: 0, sounds: [], volume: 100, layerOrder: 0};
    const project = {
        targets: [
            {isStage: true, name: 'Stage', variables: {}, blocks: {}, costumes: [asset('backdrop1')], tempo: 60,
                videoTransparency: 50, videoState: 'on', textToSpeechLanguage: null, ...common},
            {isStage: false, name: 'Sprite1', variables: vars, blocks, costumes: [asset('costume1')], visible: true, x: 0, y: 0,
                size: 100, direction: 90, draggable: false, rotationStyle: 'all around', ...common, lists: listsOut, layerOrder: 1},
        ],
        monitors: [], extensions: [], meta: {semver: '3.0.0', vm: '0.2.0', agent: ''},
    };
    return zip([
        {name: 'project.json', data: Buffer.from(JSON.stringify(project), 'utf8')},
        {name: asset('x').md5ext, data: Buffer.from(SVG, 'utf8')},
    ]);
};
