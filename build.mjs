import esbuild from 'esbuild';

const watch = process.argv.includes('--watch');
const opts = {
    entryPoints: ['src/extension.js'],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    external: ['vscode'],
    outfile: 'dist/extension.js',
    sourcemap: true,
    logLevel: 'info',
};
if (watch) {
    const ctx = await esbuild.context(opts);
    await ctx.watch();
} else {
    await esbuild.build(opts);
}
