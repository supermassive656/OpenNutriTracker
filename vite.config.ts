import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { execSync } from 'node:child_process';

const version = process.env.APP_VERSION ?? 'dev';
const commit = (() => { try { return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { return ''; } })();

export default defineConfig({
  base: './',
  plugins: [preact()],
  define: { __VERSION__: JSON.stringify(version), __COMMIT__: JSON.stringify(commit), __REPO__: JSON.stringify(process.env.GITHUB_REPOSITORY ?? '') },
  build: { target: 'chrome110', assetsInlineLimit: 0, chunkSizeWarningLimit: 900 },
});
