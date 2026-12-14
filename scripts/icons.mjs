// Renders media/logo.svg into the PNG icons used by the VS Code and browser extensions.
// Usage: npm run icons (the PNGs are checked in; rerun after changing the logo).
import { readFileSync, writeFileSync } from 'node:fs';
import { Resvg } from '@resvg/resvg-js';

const svg = readFileSync('media/logo.svg');

const render = (size, file) => {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } }).render().asPng();
  writeFileSync(file, png);
  console.log(`${file} (${size}px)`);
};

render(128, 'media/icon.png');
for (const size of [16, 32, 48, 128]) render(size, `src/browser/icons/icon-${size}.png`);
