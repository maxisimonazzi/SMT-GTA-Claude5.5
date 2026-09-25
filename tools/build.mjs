// Empaqueta src/ en dist/game.js (IIFE) para que el juego abra con doble clic (file://), sin servidor.
import * as esbuild from 'esbuild';
const watch = process.argv.includes('--watch');
const dev = watch || process.argv.includes('--dev');
const opts = {
  entryPoints: ['src/main.js'], bundle: true, format: 'iife', outdir: 'dist', entryNames: 'game',
  target: 'es2020', minify: !dev, sourcemap: dev ? 'inline' : false, logLevel: 'info', legalComments: 'none',
  loader: { '.css': 'css' },
};
if (watch) { const ctx = await esbuild.context(opts); await ctx.watch(); console.log('watching…'); }
else await esbuild.build(opts);
