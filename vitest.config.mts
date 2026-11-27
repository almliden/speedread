import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // The real `vscode` module only exists inside VS Code; tests use a fake.
    alias: { vscode: fileURLToPath(new URL('./test/vscode/fakeVscode.ts', import.meta.url)) },
  },
});
