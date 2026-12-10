/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from 'vite';
import { readdirSync, statSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };

/** Lists every file under a folder, as paths relative to it. */
function walk(dir: string, root = dir): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p, root) : [relative(root, p).replace(/\\/g, '/')];
  });
}

/**
 * Writes sw.js at build time: it precaches every built file and public file,
 * so the whole app (code, fonts, content packs) works offline after the first visit.
 * The cache name is a hash of the file list and contents: any change ships a new cache.
 */
function serviceWorker(): Plugin {
  return {
    name: 'eq-service-worker',
    apply: 'build',
    generateBundle(_opts, bundle) {
      const pub = walk('public').filter((f) => !f.startsWith('.'));
      const files = ['./', ...Object.keys(bundle), ...pub].map((f) => (f === './' ? f : './' + f));
      const hash = createHash('sha256');
      for (const [name, chunk] of Object.entries(bundle)) hash.update(name + ('code' in chunk ? chunk.code : String(chunk.source)));
      for (const f of pub) hash.update(f).update(readFileSync(join('public', f)));
      const version = hash.digest('hex').slice(0, 12);
      const source = readFileSync('src/sw.js', 'utf8')
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(files));
      this.emitFile({ type: 'asset', fileName: 'sw.js', source });
    },
  };
}

export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  plugins: [serviceWorker()],
  build: { target: 'es2022', assetsInlineLimit: 0 },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
