// Reads the language files of the Moodle plugin (../moodle-tiny_algorithm/lang/<lang>/tiny_algorithm.php) and writes the
// texts the engine needs (the block names and the run errors) to src/lang.generated.json.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const plugin = path.resolve(root, '..', 'moodle-tiny_algorithm');
const {STR, langKey} = await import(pathToFileURL(path.join(plugin, 'amd/src/strings.js')).href);

const read = (lang) => {
    const text = fs.readFileSync(path.join(plugin, 'lang', lang, 'tiny_algorithm.php'), 'utf8');
    const found = {};
    const re = /^\$string\['(ui_[A-Za-z0-9_]+)'\]\s*=\s*'((?:[^'\\]|\\.)*)';/gm;
    let m;
    while ((m = re.exec(text))) {
        found[m[1]] = m[2].replace(/\\(['\\])/g, '$1');
    }
    return found;
};

const out = {};
for (const lang of ['sr_lt', 'sr_cr']) {
    const all = read(lang);
    out[lang] = {};
    for (const key of Object.keys(STR.en)) {
        const text = all[langKey(key)];
        if (text !== undefined) {
            out[lang][key] = text;
        }
    }
    console.log(lang, Object.keys(out[lang]).length, 'of', Object.keys(STR.en).length, 'texts');
}
fs.writeFileSync(path.join(root, 'src', 'lang.generated.json'), JSON.stringify(out) + '\n');
