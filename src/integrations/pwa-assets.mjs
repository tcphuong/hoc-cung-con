import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

function toAudioSlug(text) {
  return String(text || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function walkFiles(dir) {
  const out = [];
  async function visit(cur) {
    let entries;
    try {
      entries = await readdir(cur, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = join(cur, entry.name);
      if (entry.isDirectory()) await visit(full);
      else if (entry.isFile()) out.push(full);
    }
  }
  await visit(dir);
  return out.sort();
}

async function collectGradeAudioUrls(projectRoot, distRoot, grade) {
  const slugs = new Set();
  const addText = (t) => {
    const s = toAudioSlug(t);
    if (s) slugs.add(s);
  };

  // Lessons
  for (const f of await walkFiles(join(projectRoot, 'src/content/lessons', grade))) {
    if (!f.endsWith('.json')) continue;
    const doc = JSON.parse(await readFile(f, 'utf8'));
    for (const it of doc.items || []) {
      addText(it.en);
      addText(it.sentEn);
      if (it.en) addText(`Find ${it.en}`);
    }
  }

  // Reinforcements
  for (const f of await walkFiles(join(projectRoot, 'src/content/reinforcements', grade))) {
    if (!f.endsWith('.json')) continue;
    const doc = JSON.parse(await readFile(f, 'utf8'));
    for (const topic of doc.topics || []) {
      for (const day of topic.days || []) {
        for (const w of day) {
          addText(w.w);
          addText(w.sent);
          for (const rel of w.related || []) addText(rel.w);
        }
      }
    }
  }

  // Workbooks
  for (const f of await walkFiles(join(projectRoot, 'src/content/workbooks'))) {
    if (!f.endsWith('.json')) continue;
    const doc = JSON.parse(await readFile(f, 'utf8'));
    if (doc.grade !== grade) continue;
    for (const unit of doc.units || []) {
      for (const w of unit.words || []) addText(w.w);
      for (const p of unit.puzzles || []) addText(p.full);
      for (const s of unit.sentences || []) {
        if (Array.isArray(s.words) && s.words.length) addText(s.words.join(' '));
      }
    }
  }

  const urls = [];
  for (const slug of [...slugs].sort()) {
    for (const gender of ['female', 'male']) {
      const candidate = join(distRoot, 'audio', gender, `${slug}.mp3`);
      try {
        await stat(candidate);
        urls.push(`/audio/${gender}/${slug}.mp3`);
      } catch {
        // Skip missing file
      }
    }
  }
  return urls;
}

function buildServiceWorkerSource(buildId, shellAssets) {
  return `// Auto-generated Service Worker for Học Cùng Con (${buildId})
const SHELL_CACHE = 'hcc-shell-${buildId}';
const PAGES_CACHE = 'hcc-pages-v1';
const AUDIO_RUNTIME_CACHE = 'hcc-audio-runtime-v1';
const OFFLINE_PACKS_CACHE = 'hcc-offline-packs-v1';
const SHELL_ASSETS = ${JSON.stringify(shellAssets)};

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      Promise.allSettled(SHELL_ASSETS.map((url) => cache.add(url)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  const keep = new Set([SHELL_CACHE, PAGES_CACHE, AUDIO_RUNTIME_CACHE, OFFLINE_PACKS_CACHE]);
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => !keep.has(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache service worker or live manifest data
  if (url.pathname === '/sw.js' || url.pathname === '/pwa-manifest-data.json') return;

  // 1. Offline Audio MP3: CacheFirst across downloaded packs + runtime cache
  if (url.pathname.startsWith('/audio/')) {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(AUDIO_RUNTIME_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 2. Immutable static assets (_astro, icons, manifest): CacheFirst
  if (url.pathname.startsWith('/_astro/') || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest') {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // 3. HTML pages: NetworkFirst with offline fallback & auto-cache
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copyForPages = res.clone();
            const copyForPack = res.clone();
            caches.open(PAGES_CACHE).then((c) => c.put(req, copyForPages));
            caches.open(OFFLINE_PACKS_CACHE).then((c) =>
              c.match(req).then((hit) => {
                if (hit) return c.put(req, copyForPack);
              })
            );
          }
          return res;
        })
        .catch(() =>
          caches.match(req)
            .then((m) => m || caches.match(url.pathname.endsWith('/') ? url.pathname : url.pathname + '/'))
            .then((m) => m || caches.match('/'))
        )
    );
  }
});
`;
}

/** @returns {import('astro').AstroIntegration} */
export default function pwaAssetsIntegration() {
  let projectRoot = process.cwd();
  return {
    name: 'hcc-pwa-assets',
    hooks: {
      'astro:config:done': ({ config }) => {
        projectRoot = fileURLToPath(config.root);
      },
      'astro:build:done': async ({ dir, logger }) => {
        const distRoot = fileURLToPath(dir);
        const allFiles = await walkFiles(distRoot);

        const shellAssets = ['/', '/offline/', '/manifest.webmanifest'];
        const gradePages = { 'lop-1': [], 'lop-3': [] };

        for (const fullPath of allFiles) {
          const rel = relative(distRoot, fullPath).replaceAll('\\', '/');
          if (rel.startsWith('_astro/') || rel.startsWith('icons/')) {
            shellAssets.push('/' + rel);
          } else if (rel.endsWith('/index.html')) {
            const route = '/' + rel.slice(0, -'index.html'.length);
            if (route.startsWith('/lop-1/')) gradePages['lop-1'].push(route);
            else if (route.startsWith('/lop-3/')) gradePages['lop-3'].push(route);
          }
        }

        const grades = {};
        for (const g of ['lop-1', 'lop-3']) {
          const audio = await collectGradeAudioUrls(projectRoot, distRoot, g);
          grades[g] = {
            pages: gradePages[g].sort(),
            audio,
          };
        }

        const buildId = crypto
          .createHash('sha1')
          .update(shellAssets.join('|') + '|' + Date.now())
          .digest('hex')
          .slice(0, 10);

        const manifestData = { buildId, shellAssets, grades };
        await writeFile(join(distRoot, 'pwa-manifest-data.json'), JSON.stringify(manifestData), 'utf8');
        await writeFile(join(distRoot, 'sw.js'), buildServiceWorkerSource(buildId, shellAssets), 'utf8');

        logger.info(
          `PWA ready (${buildId}): ${shellAssets.length} shell assets, lop-1 (${grades['lop-1'].pages.length} pages, ${grades['lop-1'].audio.length} mp3), lop-3 (${grades['lop-3'].pages.length} pages, ${grades['lop-3'].audio.length} mp3).`
        );
      },
    },
  };
}
