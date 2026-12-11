import { svelte } from '@sveltejs/vite-plugin-svelte';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { type Plugin, type ResolvedConfig, defineConfig } from 'vite';

/**
 * Writes dist/sw.js after the build: a service worker that caches every file of
 * the build, so the installed app works offline. The cache name is a hash of all
 * files, so a new build replaces the old cache on the next start.
 */
function serviceWorker(): Plugin {
  let config: ResolvedConfig;
  return {
    name: 'calc-service-worker',
    apply: 'build',
    configResolved(c) {
      config = c;
    },
    closeBundle() {
      const outDir = resolve(config.root, config.build.outDir);
      const walk = (dir: string): string[] =>
        readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
          e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)],
        );
      const files = walk(outDir)
        .map((f) => relative(outDir, f).replaceAll('\\', '/'))
        .filter((f) => f !== 'sw.js')
        .sort();
      const template = readFileSync(resolve(config.root, 'src/sw.js'), 'utf8');
      const hash = createHash('sha256').update(template);
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const version = hash.digest('hex').slice(0, 12);

      const sw = template
        .replace('__CACHE__', `calc-${version}`)
        .replace('__FILES__', JSON.stringify(['./', ...files]));
      writeFileSync(join(outDir, 'sw.js'), sw);
      config.logger.info(`sw.js: ${files.length} bestanden, cache calc-${version}`);
    },
  };
}

export default defineConfig({
  // Relative paths, so the build works from any folder or sub-path
  base: './',
  plugins: [svelte(), serviceWorker()],
  // host: true makes the dev server reachable from a phone on the same network
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  test: { include: ['tests/**/*.test.ts'] },
});
