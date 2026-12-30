import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { execSync } from 'node:child_process';

const version = process.env.APP_VERSION ?? 'dev';
const commit = (() => { try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } })();

// `--mode vorschau`: eine einzige HTML-Datei mit ausgedachten Zahlen, zum Anschauen im Browser.
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: mode === 'vorschau' ? [preact(), viteSingleFile()] : [preact()],
  define: { __VERSION__: JSON.stringify(version), __COMMIT__: JSON.stringify(commit), __DEMO__: JSON.stringify(mode === 'vorschau'), __REPO__: JSON.stringify(process.env.GITHUB_REPOSITORY ?? '') },
  build: { target: 'chrome110', assetsInlineLimit: mode === 'vorschau' ? 1e8 : 0, outDir: mode === 'vorschau' ? 'out/vorschau' : 'dist', chunkSizeWarningLimit: 900 },
}));
