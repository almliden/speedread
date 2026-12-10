// Bundles the extension (Node), the reader panel (browser) and the browser
// extension (dist/browser, load it unpacked in Brave/Chrome) with esbuild.
// Usage: node build.mjs [--watch]
import { copyFileSync, cpSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import * as esbuild from 'esbuild';

const watch = process.argv.includes('--watch');
const browserOut = 'dist/browser';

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
  {
    // The browser extension: service worker, content script (the reader overlay) and options page.
    entryPoints: ['src/browser/background.ts', 'src/browser/content.ts', 'src/browser/options.ts'],
    outdir: browserOut,
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    // The overlay puts the stylesheets in its shadow root.
    loader: { '.css': 'text' },
    sourcemap: true,
  },
];

/** Static files of the browser extension; the manifest gets the version from package.json. */
function copyBrowserFiles() {
  mkdirSync(browserOut, { recursive: true });
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  const manifest = JSON.parse(readFileSync('src/browser/manifest.json', 'utf8'));
  writeFileSync(`${browserOut}/manifest.json`, JSON.stringify({ ...manifest, version }, null, 2));
  for (const file of ['options.html', 'options.css']) copyFileSync(`src/browser/${file}`, `${browserOut}/${file}`);
  cpSync('src/browser/icons', `${browserOut}/icons`, { recursive: true });
}

copyBrowserFiles();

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
