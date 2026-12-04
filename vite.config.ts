import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function walkDir(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkDir(fullPath));
    } else if (entry.isFile()) {
      files.push(fullPath);
    }
  }
  return files;
}

function tataganPwaPrecachePlugin(): Plugin {
  let outDir = 'dist';

  return {
    name: 'tatagan-pwa-precache',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swPath = path.join(outDir, 'sw.js');
      if (!fs.existsSync(swPath)) return;

      const allFiles = walkDir(outDir);
      const precacheSet = new Set<string>([
        '/',
        '/index.html',
        '/manifest.webmanifest',
      ]);

      for (const file of allFiles) {
        const rel = '/' + path.relative(outDir, file).replace(/\\/g, '/');
        if (
          (rel.startsWith('/assets/') && /\.(js|css)$/i.test(rel)) ||
          rel === '/assets/brand/tatagan_logo.svg' ||
          (rel.startsWith('/fonts/') && rel.endsWith('.ttf')) ||
          (rel.startsWith('/sounds/') && rel.endsWith('.wav')) ||
          (rel.startsWith('/assets/muscles/') && rel.endsWith('.png')) ||
          (rel.startsWith('/assets/volume/') && rel.endsWith('.png'))
        ) {
          precacheSet.add(rel);
        }
      }

      const precacheUrls = Array.from(precacheSet).sort();
      const hash = crypto.createHash('sha256');
      hash.update(JSON.stringify(precacheUrls));
      const indexPath = path.join(outDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        hash.update(fs.readFileSync(indexPath));
      }
      const version = `v-${hash.digest('hex').slice(0, 12)}`;

      const rawSw = fs.readFileSync(swPath, 'utf8');
      const manifestPattern = /\/\*__TATAGAN_PRECACHE_MANIFEST__\*\/[\s\S]*?\];/;
      if (
        !rawSw.includes('__TATAGAN_SW_VERSION__') ||
        !manifestPattern.test(rawSw)
      ) {
        throw new Error(
          '[tatagan-pwa-precache] Placeholders não encontrados em dist/sw.js'
        );
      }

      const updatedSw = rawSw
        .replace('__TATAGAN_SW_VERSION__', version)
        .replace(manifestPattern, `${JSON.stringify(precacheUrls, null, 2)};`);

      fs.writeFileSync(swPath, updatedSw, 'utf8');
    },
  };
}

export default defineConfig({
  plugins: [react(), tataganPwaPrecachePlugin()],
  server: {
    host: true,
    port: 5173
  }
});
