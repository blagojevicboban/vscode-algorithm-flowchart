// A tiny interpreter of the Scratch blocks the exporter writes: to check that an exported project does what the algorithm does.
const num = (v) => (typeof v === 'number' ? v : (v === '' || v === null || Number.isNaN(Number(v)) ? 0 : Number(v)));
const same = (a, b) => (String(a).trim() !== '' && String(b).trim() !== '' && !Number.isNaN(Number(a)) && !Number.isNaN(Number(b)) ?
    Number(a) === Number(b) : String(a).toLowerCase() === String(b).toLowerCase());
const STOP = Symbol('stop');

/**
 * Run the green flag script of a project.
 *
 * @param {object} project project.json
 * @param {string[]} [inputs] answers to the ask blocks
 * @returns {string[]} what the say blocks said
 */
export const runScratch = (project, inputs = []) => {
    const sprite = project.targets[1];
    const blocks = sprite.blocks;
    const vars = {};
    Object.entries(sprite.variables).forEach(([id, [, value]]) => {
        vars[id] = value;
    });
    const lists = {};
    Object.entries(sprite.lists).forEach(([id]) => {
        lists[id] = [];
    });
    const said = [];
    const queue = inputs.slice();
    let answer = '';
    let steps = 0;
    const procs = {};
    Object.values(blocks).filter((b) => b.opcode === 'procedures_definition').forEach((d) => {
        const proto = blocks[d.inputs.custom_block[1]];
        procs[proto.mutation.proccode] = {def: d, names: JSON.parse(proto.mutation.argumentnames), ids: JSON.parse(proto.mutation.argumentids)};
    });
    const scopes = [];

    const value = (input) => {
        if (!input) {
            return '';
        }
        if (input[0] === 1) {
            return input[1][1];
        }
        return reporter(blocks[input[1]]);
    };
    const reporter = (b) => {
        const i = b.inputs;
        const v = (name) => value(i[name]);
        switch (b.opcode) {
            case 'data_variable': return vars[b.fields.VARIABLE[1]];
            case 'sensing_answer': return answer;
            case 'argument_reporter_string_number': return scopes[scopes.length - 1][b.fields.VALUE[0]];
            case 'operator_add': return num(v('NUM1')) + num(v('NUM2'));
            case 'operator_subtract': return num(v('NUM1')) - num(v('NUM2'));
            case 'operator_multiply': return num(v('NUM1')) * num(v('NUM2'));
            case 'operator_divide': return num(v('NUM1')) / num(v('NUM2'));
            case 'operator_mod': {
                const m = num(v('NUM2'));
                return ((num(v('NUM1')) % m) + m) % m;
            }
            case 'operator_lt': return num(v('OPERAND1')) < num(v('OPERAND2'));
            case 'operator_gt': return num(v('OPERAND1')) > num(v('OPERAND2'));
            case 'operator_equals': return same(v('OPERAND1'), v('OPERAND2'));
            case 'operator_and': return Boolean(v('OPERAND1')) && Boolean(v('OPERAND2'));
            case 'operator_or': return Boolean(v('OPERAND1')) || Boolean(v('OPERAND2'));
            case 'operator_not': return !v('OPERAND');
            case 'operator_join': return String(v('STRING1')) + String(v('STRING2'));
            case 'operator_round': return Math.round(num(v('NUM')));
            case 'operator_mathop': {
                const x = num(v('NUM'));
                const op = b.fields.OPERATOR[0];
                return {sqrt: Math.sqrt, abs: Math.abs, floor: Math.floor, ceiling: Math.ceil, sin: Math.sin, cos: Math.cos}[op](x);
            }
            case 'data_itemoflist': return lists[b.fields.LIST[1]][num(v('INDEX')) - 1] ?? '';
            default: throw new Error(`reporter ${b.opcode}`);
        }
    };
    // Run a stack; returns STOP when the script was stopped.
    const run = (id) => {
        for (let cur = id; cur; cur = blocks[cur].next) {
            if (++steps > 200000) {
                throw new Error('too many steps');
            }
            if (exec(blocks[cur]) === STOP) {
                return STOP;
            }
        }
        return null;
    };
    const exec = (b) => {
        const i = b.inputs;
        const sub = (name) => (i[name] ? i[name][1] : null);
        const v = (name) => value(i[name]);
        switch (b.opcode) {
            case 'data_setvariableto': vars[b.fields.VARIABLE[1]] = v('VALUE'); return null;
            case 'data_changevariableby': vars[b.fields.VARIABLE[1]] = num(vars[b.fields.VARIABLE[1]]) + num(v('VALUE')); return null;
            case 'looks_say': said.push(String(v('MESSAGE'))); return null;
            case 'sensing_askandwait': answer = queue.shift() ?? ''; return null;
            case 'control_if': return v('CONDITION') ? run(sub('SUBSTACK')) : null;
            case 'control_if_else': return run(v('CONDITION') ? sub('SUBSTACK') : sub('SUBSTACK2'));
            case 'control_repeat_until':
                while (!v('CONDITION')) {
                    if (run(sub('SUBSTACK')) === STOP) {
                        return STOP;
                    }
                }
                return null;
            case 'control_repeat':
                for (let n = num(v('TIMES')); n > 0; n--) {
                    if (run(sub('SUBSTACK')) === STOP) {
                        return STOP;
                    }
                }
                return null;
            case 'control_stop': return STOP;
            case 'data_deletealloflist': lists[b.fields.LIST[1]] = []; return null;
            case 'data_addtolist': lists[b.fields.LIST[1]].push(v('ITEM')); return null;
            case 'data_replaceitemoflist': lists[b.fields.LIST[1]][num(v('INDEX')) - 1] = v('ITEM'); return null;
            case 'procedures_call': {
                const p = procs[b.mutation.proccode];
                const scope = {};
                p.ids.forEach((aid, k) => {
                    scope[p.names[k]] = value(i[aid]);
                });
                scopes.push(scope);
                run(p.def.next);
                scopes.pop();
                return null;
            }
            default: throw new Error(`block ${b.opcode}`);
        }
    };
    const flag = Object.values(blocks).find((b) => b.opcode === 'event_whenflagclicked');
    run(flag.next);
    return said;
};
