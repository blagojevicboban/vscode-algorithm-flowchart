import esbuild from 'esbuild';
import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';

// The texts of the engine come from the Moodle plugin next to this repository; without it the committed file is used.
if (existsSync('../moodle-tiny_algorithm/lang')) {
    const r = spawnSync(process.execPath, ['tools/gen-lang.mjs'], {stdio: 'inherit'});
    if (r.status !== 0) {
        process.exit(r.status);
    }
}

const watch = process.argv.includes('--watch');
const opts = {
    entryPoints: {extension: 'src/extension.js', worker: 'src/worker.js'},
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    external: ['vscode'],
    outdir: 'dist',
    sourcemap: true,
    logLevel: 'info',
};
if (watch) {
    const ctx = await esbuild.context(opts);
    await ctx.watch();
} else {
    await esbuild.build(opts);
}
