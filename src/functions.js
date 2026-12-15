/**
 * Where the functions of a source file start (for the lenses above them).
 *
 * @license GPL-3.0-or-later
 */

const C_TYPES = 'void|int|long|short|double|float|bool|boolean|string|String|char|byte|unsigned';
const PATTERNS = {
    python: [/^\s*def\s+(\w+)\s*\(/],
    js: [/^\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s*\*?\s*(\w+)\s*\(/,
        /^\s*(?:export\s+)?(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*(?::[^=]+)?=>/],
    c: [new RegExp(`^\\s*(?:(?:public|private|protected|internal|static|final|inline|virtual|extern|const)\\s+)*(?:${C_TYPES})` +
        '[\\w<>\\[\\]*&]*\\s+\\*?(\\w+)\\s*\\([^;]*\\)\\s*(?:const\\s*)?\\{?\\s*(?://.*)?$')],
};
const KIND = {python: 'python', javascript: 'js', typescript: 'js', javascriptreact: 'js', typescriptreact: 'js',
    c: 'c', cpp: 'c', java: 'c', csharp: 'c'};
const NOT_FUNCTIONS = new Set(['if', 'for', 'while', 'switch', 'catch', 'return', 'else']);

/**
 * The functions of a file.
 *
 * @param {string} text the source
 * @param {string} languageId VS Code language id
 * @returns {Array<{name: string, line: number}>} the name and the (0-based) line of every function
 */
export const findFunctions = (text, languageId) => {
    const patterns = PATTERNS[KIND[languageId]];
    if (!patterns) {
        return [];
    }
    const found = [];
    String(text || '').split('\n').forEach((line, i) => {
        for (const re of patterns) {
            const m = re.exec(line);
            if (m && !NOT_FUNCTIONS.has(m[1])) {
                found.push({name: m[1], line: i});
                break;
            }
        }
    });
    return found;
};
