/**
 * Inline values: the text shown at the end of a line of code while the algorithm runs, like a debugger does.
 *
 * @license GPL-3.0-or-later
 */

const MAX_VALUE = 24;
const MAX_TEXT = 90;

/**
 * The variables a line of code mentions, with their values: "i = 3, s = 6".
 *
 * @param {string} line the text of the line of code
 * @param {Array<{name: string, value: string}>} vars the variables of the view
 * @returns {string} empty when the line mentions none
 */
export const inlineText = (line, vars) => {
    const code = String(line || '').replace(/\/\/.*$|#.*$/, '');
    const parts = [];
    (vars || []).forEach((v) => {
        const name = String(v.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        if (new RegExp(`(^|[^\\w$])${name}($|[^\\w$])`, 'i').test(code)) {
            let value = String(v.value);
            if (value.length > MAX_VALUE) {
                value = `${value.slice(0, MAX_VALUE - 1)}…`;
            }
            parts.push(`${v.name} = ${value}`);
        }
    });
    const text = parts.join(', ');
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT - 1)}…` : text;
};

/** Values by line: what the editor shows. The line that ran last shows the values after it ran. */
export class InlineValues {
    constructor() {
        this.clear();
    }

    clear() {
        this.map = new Map();
        this.previous = 0;
    }

    /**
     * A new view of the run: the line that ran before shows the values it produced, the current line the values it starts with.
     *
     * @param {?object} view the view of the session
     * @param {function(string): number} lineOf block id to line of code
     * @param {function(number): string} textOf line number to its text
     */
    update(view, lineOf, textOf) {
        if (!view || !Array.isArray(view.vars)) {
            return;
        }
        const now = view.current ? lineOf(view.current) : 0;
        [this.previous, now].forEach((line) => {
            if (line) {
                const text = inlineText(textOf(line), view.vars);
                if (text) {
                    this.map.set(line, text);
                } else {
                    this.map.delete(line);
                }
            }
        });
        this.previous = now || this.previous;
    }

    /**
     * Values by block of many steps (a run at the speed Instant): the values after the block ran, or before it.
     *
     * @param {?object} marks block id => [{name, value}]
     * @param {function(string): number} lineOf block id to line of code
     * @param {function(number): string} textOf line number to its text
     */
    apply(marks, lineOf, textOf) {
        Object.entries(marks || {}).forEach(([id, vars]) => {
            const line = lineOf(id);
            if (line) {
                const text = inlineText(textOf(line), vars);
                if (text) {
                    this.map.set(line, text);
                } else {
                    this.map.delete(line);
                }
            }
        });
    }

    /** @returns {Array<[number, string]>} lines and their texts */
    entries() {
        return [...this.map.entries()];
    }
}
