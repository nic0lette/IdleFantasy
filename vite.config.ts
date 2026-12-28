import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function readPkgVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, 'package.json'), 'utf-8'));
    return String(pkg.version || '0.1.0');
  } catch {
    return '0.1.0';
  }
}

function collectFiles(dir: string, baseDir: string = dir): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, baseDir));
    } else if (entry.isFile()) {
      results.push(path.relative(baseDir, full).replace(/\\/g, '/'));
    }
  }
  return results;
}

function computeSourceHash(): string {
  const hash = crypto.createHash('sha256');
  const roots = [
    path.join(__dirname, 'index.html'),
    path.join(__dirname, 'package.json'),
    ...collectFiles(path.join(__dirname, 'src')).map((f) => path.join(__dirname, 'src', f)),
    ...collectFiles(path.join(__dirname, 'public')).map((f) => path.join(__dirname, 'public', f)),
  ];
  for (const file of roots) {
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) continue;
    hash.update(path.relative(__dirname, file).replace(/\\/g, '/'));
    hash.update(fs.readFileSync(file));
  }
  return hash.digest('hex').slice(0, 10);
}

const pkgVersion = readPkgVersion();
const buildHash = computeSourceHash();
const appVersion = `${pkgVersion}+${buildHash}`;

function loopboundPwaPlugin(): Plugin {
  return {
    name: 'loopbound-pwa-plugin',
    apply: 'build',
    closeBundle() {
      const distDir = path.join(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;

      const emittedFiles = collectFiles(distDir).filter(
        (rel) => rel !== 'sw.js' && rel !== 'version.json' && rel !== '.nojekyll',
      );

      // Compute content hash of built bundle so sw.js always changes on any new build
      const distHash = crypto.createHash('sha256');
      distHash.update(buildHash);
      for (const rel of emittedFiles) {
        distHash.update(rel);
        distHash.update(fs.readFileSync(path.join(distDir, rel)));
      }
      const cacheBuildId = distHash.digest('hex').slice(0, 12);

      // GitHub Pages marker file
      fs.writeFileSync(path.join(distDir, '.nojekyll'), '', 'utf-8');

      // Version metadata checked directly against network (never cached by SW)
      const versionPayload = {
        version: appVersion,
        buildId: buildHash,
        cacheId: cacheBuildId,
        builtAt: new Date().toISOString(),
      };
      fs.writeFileSync(
        path.join(distDir, 'version.json'),
        JSON.stringify(versionPayload, null, 2),
        'utf-8',
      );

      // Precache URLs relative to SW scope (works both at / and /IdleFantasy/)
      const precacheUrls = Array.from(
        new Set(['./', './index.html', ...emittedFiles.map((f) => `./${f}`)]),
      );

      const swSource = `/* LOOPBOUND Offline-First Service Worker (${appVersion}) */
const CACHE_PREFIX = 'loopbound-shell-';
const CACHE_NAME = CACHE_PREFIX + '${cacheBuildId}';
const FONT_CACHE = 'loopbound-fonts-v1';
const PRECACHE_URLS = ${JSON.stringify(precacheUrls, null, 2)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return Promise.all(
        PRECACHE_URLS.map((url) =>
          cache.add(new Request(url, { cache: 'reload' })).catch(() => undefined)
        )
      );
    })
  );
  // Deliberately do NOT call self.skipWaiting() here so the user controls
  // when to switch to a new version via the in-app Update button.
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('${'loopbound-shell-'}') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  // Always bypass SW for update-check metadata so new deploys are detected immediately
  if (url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/version.json')) {
    return;
  }

  // Google Fonts: Stale-While-Revalidate (silently fails offline)
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(
      caches.open(FONT_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const networkPromise = fetch(req)
            .then((res) => {
              if (res && res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => cached);
          return cached || networkPromise;
        })
      )
    );
    return;
  }

  // Only handle same-origin requests for the app shell
  if (url.origin !== self.location.origin) return;

  // Navigation requests: instant offline shell from cache, fallback to network
  if (req.mode === 'navigate') {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match('./index.html', { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          return fetch(req)
            .then((res) => {
              if (res && res.ok) cache.put('./index.html', res.clone());
              return res;
            })
            .catch(() => cached);
        })
      )
    );
    return;
  }

  // Static same-origin assets: Cache-First, populate cache on miss
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && res.ok && res.type === 'basic') {
            cache.put(req, res.clone());
          }
          return res;
        });
      })
    )
  );
});
`.replace(/'\$\{'loopbound-shell-'\}'/g, "'loopbound-shell-'");

      fs.writeFileSync(path.join(distDir, 'sw.js'), swSource, 'utf-8');
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), loopboundPwaPlugin()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __BUILD_ID__: JSON.stringify(buildHash),
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
