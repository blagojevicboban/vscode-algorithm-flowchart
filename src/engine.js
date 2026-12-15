/**
 * Bridge to the engine of tiny_algorithm (imported from the sibling plugin repository, not copied).
 *
 * @license GPL-3.0-or-later
 */
import {importPython} from '../../moodle-tiny_algorithm/amd/src/codeimport.js';
import {detectCodeLang, importCFamily} from '../../moodle-tiny_algorithm/amd/src/codeimport_c.js';
import {importPseudocode, looksLikePseudo} from '../../moodle-tiny_algorithm/amd/src/codeimport_pseudo.js';
import {runTests, runProgram, normalize, cleanTest} from '../../moodle-tiny_algorithm/amd/src/tests.js';
import {importFprg} from '../../moodle-tiny_algorithm/amd/src/flowgorithm.js';
import {importDrawio} from '../../moodle-tiny_algorithm/amd/src/drawioimport.js';
import {importScratch} from '../../moodle-tiny_algorithm/amd/src/scratchimport.js';
import {importJs} from './jsimport.js';
import {walk} from '../../moodle-tiny_algorithm/amd/src/model.js';
import {renderFunction, renderProgram, extractModel} from '../../moodle-tiny_algorithm/amd/src/render.js';
import {STR, setStrings} from '../../moodle-tiny_algorithm/amd/src/strings.js';
import LANG from './lang.generated.json';

export {extractModel};
export {exportDrawio} from './drawio.js';
export {exportScratch} from './scratch.js';
export {exportFprg} from '../../moodle-tiny_algorithm/amd/src/flowgorithm.js';

/**
 * The language of the texts of the engine (block names, errors): en, sr_lt or sr_cr.
 *
 * @param {string} code
 */
export const setLanguage = (code) => {
    setStrings({...STR.en, ...(LANG[code] || {})});
};

/**
 * Every function of the program in one SVG; the model of the algorithm is inside, so Moodle (tiny_algorithm) can open it.
 *
 * @param {object} program
 * @returns {string}
 */
export const renderAll = (program) => renderProgram(program);

import {generate, languages, languageLabels} from '../../moodle-tiny_algorithm/amd/src/codegen.js';
import {DEFAULT_SIZES, classify, measure, sizeTargets} from '../../moodle-tiny_algorithm/amd/src/complexity.js';

export {Session} from './session.js';
export {generate, languages, languageLabels, runTests, runProgram, normalize, cleanTest};

const GROWTH = {o1: 'O(1)', ologn: 'O(log n)', on: 'O(n)', onlogn: 'O(n log n)', on2: 'O(n\u00b2)', on3: 'O(n\u00b3)'};

/**
 * Count the steps of the algorithm for several sizes n and name the growth.
 *
 * @param {object} program
 * @param {number[]} [sizes]
 * @returns {Promise<{error: ?string, points: Array, growth: ?string}>}
 */
export const estimateComplexity = async(program, sizes = DEFAULT_SIZES) => {
    const targets = sizeTargets(program);
    if (!targets.length) {
        return {error: 'notarget', points: [], growth: null};
    }
    // Yield to the event loop now and then, so the editor stays alive.
    const pause = () => new Promise((resolve) => setImmediate(resolve));
    const points = await measure(program, targets[0], sizes, {pause});
    const g = classify(points);
    return {error: null, points, growth: g ? GROWTH[g.key] : null};
};

const BY_LANGUAGE = {python: 'python', c: 'c', cpp: 'c', java: 'c', csharp: 'c', pseudocode: 'pseudo',
    javascript: 'js', javascriptreact: 'js', typescript: 'js', typescriptreact: 'js'};
const IMPORTERS = {python: importPython, c: importCFamily, pseudo: importPseudocode, js: importJs};

/**
 * Pick the importer for a VS Code language id; unknown ids are detected from the text.
 *
 * @param {string} languageId
 * @param {string} code
 * @returns {string} python|c|pseudo
 */
export const pickImporter = (languageId, code) => {
    if (BY_LANGUAGE[languageId]) {
        return BY_LANGUAGE[languageId];
    }
    const picked = detectCodeLang(code);
    return picked === 'python' && looksLikePseudo(code) ? 'pseudo' : picked;
};

/**
 * Convert source code to flowcharts.
 *
 * @param {string} code
 * @param {string} languageId VS Code language id
 * @returns {{functions: Array<{name: string, svg: string, width: number, height: number}>, warnings: Array, blocks: number}}
 */
export const convert = (code, languageId) => {
    const kind = pickImporter(languageId, code);
    return shape(IMPORTERS[kind](code, {name: 'Program', lines: true, typescript: /^typescript/.test(languageId)}), kind);
};

/**
 * Convert a file: a Flowgorithm (.fprg) or draw.io (.drawio) diagram, or source code like convert().
 * A diagram has no source lines, so its blocks do not jump to a line of code.
 *
 * @param {string} code the text of the file
 * @param {string} languageId VS Code language id
 * @param {string} [fileName]
 * @returns {Promise<object>} the same as convert()
 */
export const convertFile = async(code, languageId, fileName = '') => {
    const asWarnings = (list) => (list || []).map((w) => (typeof w === 'string' ? {line: 1, text: w} : w));
    if (/\.fprg$/i.test(fileName)) {
        const r = importFprg(code);
        return shape({program: r.program, warnings: asWarnings(r.warnings)}, 'fprg');
    }
    if (/\.sb3$/i.test(fileName) || typeof code !== 'string') {
        const r = await importScratch(code, {name: 'Program'});
        return shape({program: r.program, warnings: asWarnings(r.warnings), blocks: r.blocks}, 'scratch');
    }
    if (/\.(drawio|dio)$/i.test(fileName)) {
        // The importer reads one graph: of a file with several pages (one per function) the first page.
        const pages = code.match(/<diagram\b[\s\S]*?<\/diagram>/g);
        const r = await importDrawio(pages && pages.length > 1 ? pages[0] : code, {name: 'Program'});
        return shape({program: r.program, warnings: asWarnings(r.warnings), blocks: r.blocks}, 'drawio');
    }
    return convert(code, languageId);
};

const shape = (result, kind) => {
    const functions = result.program.functions
        .filter((fn) => fn.body && fn.body.length)
        .map((fn) => {
            const r = renderFunction(fn);
            // The source line of every block: block id -> line; and the ids of all its blocks.
            const lines = {};
            const ids = [];
            walk(fn.body, (b) => {
                ids.push(b.id);
                if (b.line) {
                    lines[b.id] = b.line;
                }
            });
            return {name: fn.name, svg: r.svg, width: r.width, height: r.height, lines, ids};
        });
    const blocks = result.blocks || functions.reduce((sum, f) => sum + f.ids.length, 0);
    return {program: result.program, functions, warnings: result.warnings || [], blocks, kind};
};
