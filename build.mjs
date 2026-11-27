// Bundles the extension (Node) and the reader panel (browser) with esbuild.
// Usage: node build.mjs [--watch]
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

/** @type {esbuild.BuildOptions[]} */
const builds = [
  {
    // Runs inside VS Code's extension host.
    entryPoints: ['src/extension.ts'],
    outfile: 'dist/extension.js',
    bundle: true,
    platform: 'node',
    format: 'cjs',
    target: 'node18',
    external: ['vscode'],
    sourcemap: true,
  },
  {
    // Runs inside the reader panel's webview (a sandboxed browser page).
    entryPoints: ['src/webview/reader.ts', 'src/webview/reader.css'],
    outdir: 'dist/webview',
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    sourcemap: true,
  },
];

if (watch) {
  for (const options of builds) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
  }
  console.log('Watching for changes…');
} else {
  await Promise.all(builds.map((options) => esbuild.build(options)));
  console.log('Build complete.');
}
