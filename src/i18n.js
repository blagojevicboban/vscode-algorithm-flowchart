/**
 * The texts of the panel and of the messages of the extension: English, Serbian (Latin) and Serbian (Cyrillic).
 * The run errors come from the lang files of the Moodle plugin (src/lang.generated.json); the text inside the diagram blocks
 * is the same in every language, as in the plugin.
 * A text that must stay Latin (a variable, a keyword) is written between « and » in the Serbian text.
 *
 * @license GPL-3.0-or-later
 */
export const EN = {
    run: 'Run', pause: 'Pause', back: 'Back', step: 'Step', reset: 'Reset', speed: 'Speed',
    slow: 'Slow', normal: 'Normal', fast: 'Fast', instant: 'Instant',
    function: 'Function', zoomout: 'Zoom out', zoomin: 'Zoom in', fit: 'Fit',
    complexity: 'Complexity', cxhint: 'Count the steps for several sizes n',
    noblocks: 'No blocks found in this file.',
    console: 'Console', ok: 'OK', inputs: 'Input values (one per line)',
    inputshint: 'Values for the Input blocks, one per line; they are used before you are asked',
    variables: 'Variables', calltree: 'Call tree', arrays: 'Arrays', trace: 'Trace table',
    name: 'Name', type: 'Type', value: 'Value', stepcol: 'Step',
    st_ready: 'Ready', st_running: 'Running', st_input: 'Waiting for input', st_done: 'Finished', st_error: 'Error',
    stepn: 'step', blocksn: 'blocks',
    elements: 'elements', first: 'first', shape: 'Shape',
    shape_bars: 'bars', shape_stack: 'stack', shape_queue: 'queue', shape_tree: 'tree',
    compares: 'compares', reads: 'reads', writes: 'writes', swaps: 'swaps',
    morecalls: 'more calls are not drawn', calls: 'calls', orange: 'orange = same arguments again',
    callsempty: 'The calls appear here when the algorithm runs or steps.',
    notarget: 'No size n found. Put a variable such as n = 10 in the main code, or read n with input.',
    fewpoints: 'not enough points', stepsh: 'steps', toomany: 'too many steps', measuring: 'Measuring...',
    // Messages of the extension.
    openfile: 'Open a Python, JavaScript, TypeScript, C, C++, Java, C# or pseudocode file, or a Flowgorithm (.fprg) or draw.io file, first.',
    drawfirst: 'Draw a flowchart first.',
    cannotdraw: 'Cannot draw: ',
    warnings: 'warnings (see Problems)',
    generatein: 'Generate the algorithm in...',
    exportsvg: 'Flowchart',
    lensshow: 'Show Flowchart', lenstests: 'Run Tests',
    sw_other: 'Records and other values have no counterpart in Scratch; they are exported as 0.',
    sw_power: 'Power (^) has no block in Scratch; it is exported as a product.',
    sw_recursion: 'Scratch variables are shared by all calls: a recursive function that returns a value can give wrong results.',
    sw_loopcall: 'The call {0}(...) as a value cannot be exported in a loop condition; it is exported as 0.',
    sw_expr: 'The expression "{0}" could not be read; it is exported as 0.',
    sw_target: 'The assignment to {0} (a field) has no counterpart in Scratch; it is left out.',
    sw_statement: 'The statement {0} could not be exported.',
    sw_notown: 'The call {0}(...) is not exported (only your own functions can be called).',
    sw_jump: 'A Break or Continue outside a loop has no counterpart in Scratch; it is left out.',
    sw_block: 'The block type {0} has no counterpart in Scratch; it is left out.',
    tests: 'Tests', testshint: 'Run the algorithm on the test cases in the file next to the code (<name>.tests.json)',
    addtest: 'Add this run as a test', passedn: 'passed', pass: 'PASS', fail: 'FAIL', expected: 'Expected', actual: 'Actual',
    notests: 'No tests yet. Run the algorithm to the end and press "Add this run as a test"; the tests are saved in ',
    runfirst: 'Run the algorithm to the end first, then add the run as a test.',
    testsfile: 'Tests file: ', badtests: 'The tests file cannot be read: ', testname: 'Test',
};

const SR_LT = {
    run: 'Pokreni', pause: 'Pauza', back: 'Nazad', step: 'Korak', reset: 'Ispočetka', speed: 'Brzina',
    slow: 'Sporo', normal: 'Normalno', fast: 'Brzo', instant: 'Odmah',
    function: 'Funkcija', zoomout: 'Umanji', zoomin: 'Uvećaj', fit: 'Prilagodi',
    complexity: 'Složenost', cxhint: 'Izbroj korake za više vrednosti «n»',
    noblocks: 'U ovom fajlu nema blokova.',
    console: 'Konzola', ok: 'U redu', inputs: 'Ulazne vrednosti (jedna po redu)',
    inputshint: 'Vrednosti za blokove «Input», jedna po redu; koriste se pre nego što se traži unos',
    variables: 'Promenljive', calltree: 'Stablo poziva', arrays: 'Nizovi', trace: 'Tabela praćenja',
    name: 'Ime', type: 'Tip', value: 'Vrednost', stepcol: 'Korak',
    st_ready: 'Spremno', st_running: 'Izvršava se', st_input: 'Čeka se unos', st_done: 'Završeno', st_error: 'Greška',
    stepn: 'korak', blocksn: 'blokova',
    elements: 'elemenata', first: 'prvih', shape: 'Oblik',
    shape_bars: 'stubići', shape_stack: 'stek', shape_queue: 'red', shape_tree: 'stablo',
    compares: 'poređenja', reads: 'čitanja', writes: 'upisa', swaps: 'zamena',
    morecalls: 'poziva se ne crta', calls: 'poziva', orange: 'narandžasto = isti argumenti ponovo',
    callsempty: 'Pozivi funkcija se pojavljuju ovde kada se algoritam izvršava.',
    notarget: 'Nije nađena veličina «n». Dodaj promenljivu kao «n = 10» u glavni kod ili učitaj «n» naredbom «input».',
    fewpoints: 'premalo tačaka', stepsh: 'koraka', toomany: 'previše koraka', measuring: 'Merenje...',
    openfile: 'Prvo otvori fajl sa Python, JavaScript, TypeScript, C, C++, Java, C# kodom ili pseudokodom, ili Flowgorithm («.fprg») ili draw.io fajl.',
    drawfirst: 'Prvo nacrtaj dijagram toka.',
    cannotdraw: 'Ne može da se nacrta: ',
    warnings: 'upozorenja (vidi Problems)',
    generatein: 'Napravi algoritam u jeziku...',
    exportsvg: 'Dijagram toka',
    lensshow: 'Prikaži dijagram toka', lenstests: 'Izvrši testove',
    sw_other: 'Zapisi i druge vrednosti nemaju odgovarajući blok u Scratch-u; izvoze se kao 0.',
    sw_power: 'Stepen («^») nema blok u Scratch-u; izvozi se kao proizvod.',
    sw_recursion: 'Promenljive u Scratch-u su zajedničke za sve pozive: rekurzivna funkcija koja vraća vrednost može da da pogrešan rezultat.',
    sw_loopcall: 'Poziv «{0}(...)» kao vrednost ne može da se izveze u uslovu petlje; izvozi se kao 0.',
    sw_expr: 'Izraz «{0}» ne može da se pročita; izvozi se kao 0.',
    sw_target: 'Dodela u «{0}» (polje) nema odgovarajući blok u Scratch-u; izostavlja se.',
    sw_statement: 'Naredba «{0}» ne može da se izveze.',
    sw_notown: 'Poziv «{0}(...)» se ne izvozi (mogu da se pozivaju samo tvoje funkcije).',
    sw_jump: 'Break ili Continue van petlje nema odgovarajući blok u Scratch-u; izostavlja se.',
    sw_block: 'Vrsta bloka «{0}» nema odgovarajući blok u Scratch-u; izostavlja se.',
    tests: 'Testovi', testshint: 'Izvrši algoritam na test primerima iz fajla pored koda («<ime>.tests.json»)',
    addtest: 'Dodaj ovo izvršavanje kao test', passedn: 'prošlo', pass: 'PROLAZI', fail: 'PADA', expected: 'Očekivano', actual: 'Dobijeno',
    notests: 'Još nema testova. Izvrši algoritam do kraja i pritisni «Dodaj ovo izvršavanje kao test»; testovi se čuvaju u ',
    runfirst: 'Prvo izvrši algoritam do kraja, pa dodaj izvršavanje kao test.',
    testsfile: 'Fajl sa testovima: ', badtests: 'Fajl sa testovima ne može da se pročita: ', testname: 'Test',
};

const LATIN = ['Nj', 'NJ', 'nj', 'Lj', 'LJ', 'lj', 'Dž', 'DŽ', 'dž'];
const CYR = {
    Nj: 'Њ', NJ: 'Њ', nj: 'њ', Lj: 'Љ', LJ: 'Љ', lj: 'љ', 'Dž': 'Џ', 'DŽ': 'Џ', 'dž': 'џ',
    A: 'А', B: 'Б', V: 'В', G: 'Г', D: 'Д', 'Đ': 'Ђ', E: 'Е', 'Ž': 'Ж', Z: 'З', I: 'И', J: 'Ј', K: 'К', L: 'Л', M: 'М', N: 'Н',
    O: 'О', P: 'П', R: 'Р', S: 'С', T: 'Т', 'Ć': 'Ћ', U: 'У', F: 'Ф', H: 'Х', C: 'Ц', 'Č': 'Ч', 'Š': 'Ш',
    a: 'а', b: 'б', v: 'в', g: 'г', d: 'д', 'đ': 'ђ', e: 'е', 'ž': 'ж', z: 'з', i: 'и', j: 'ј', k: 'к', l: 'л', m: 'м', n: 'н',
    o: 'о', p: 'п', r: 'р', s: 'с', t: 'т', 'ć': 'ћ', u: 'у', f: 'ф', h: 'х', c: 'ц', 'č': 'ч', 'š': 'ш',
};

/**
 * Serbian Latin to Cyrillic; the parts between « and » stay as they are.
 *
 * @param {string} text
 * @returns {string}
 */
export const toCyrillic = (text) => String(text).split(/(«[^»]*»)/).map((part) => {
    if (part.startsWith('«')) {
        return part.slice(1, -1);
    }
    let out = '';
    for (let i = 0; i < part.length; i++) {
        const two = part.slice(i, i + 2);
        if (LATIN.includes(two)) {
            out += CYR[two];
            i++;
        } else {
            out += CYR[part[i]] || part[i];
        }
    }
    return out;
}).join('');

const stripMarks = (text) => String(text).replace(/[«»]/g, '');

/**
 * The texts for a language.
 *
 * @param {string} code en, sr_lt or sr_cr
 * @returns {Object} key => text
 */
export const strings = (code) => {
    if (code === 'sr_lt') {
        return {...EN, ...Object.fromEntries(Object.entries(SR_LT).map(([k, v]) => [k, stripMarks(v)]))};
    }
    if (code === 'sr_cr') {
        return {...EN, ...Object.fromEntries(Object.entries(SR_LT).map(([k, v]) => [k, toCyrillic(v)]))};
    }
    return {...EN};
};

/**
 * The language to use: the setting, or the display language of VS Code.
 *
 * @param {string} setting auto, en, sr_lt or sr_cr
 * @param {string} display language of VS Code (en, sr, ...)
 * @returns {string}
 */
export const pickLanguage = (setting, display) => {
    if (setting === 'en' || setting === 'sr_lt' || setting === 'sr_cr') {
        return setting;
    }
    return String(display || '').toLowerCase().startsWith('sr') ? 'sr_lt' : 'en';
};
