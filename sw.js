/**
 * BGP Bangladesh service worker: the site opens offline with the data it last
 * showed, and can be installed as an app.
 *
 * Everything goes to the network first, so a visitor who is online always gets
 * the deployed files and the newest data (the site has no build step that
 * could name each deploy in a cache name). Each answer is kept for when the
 * network is gone: offline, the start page and its files come from the cache
 * with the last data seen, and any other page of the site gets offline.html.
 * History snapshots (over 1 MB each) are kept only once opened, the newest
 * HISTORY_KEEP of them.
 *
 * Change VERSION when the caching here changes: the new worker drops the old
 * caches. tests-js/service-worker.test.js keeps PRECACHE in step with the files.
 */
'use strict';

const VERSION = '1';
const SHELL = `bgp-shell-${VERSION}`;
const HISTORY = `bgp-history-${VERSION}`;
const HISTORY_KEEP = 8;
const D3 = 'https://d3js.org/d3.v7.min.js';
const START = new URL('./', self.location).href;
const OFFLINE = new URL('offline.html', self.location).href;

// Everything the start page loads before it can draw.
const PRECACHE = [
  './',
  'offline.html',
  'manifest.webmanifest',
  'favicon.ico',
  'assets/css/styles.css',
  'assets/img/favicon.svg',
  'assets/img/icon-192.png',
  'assets/img/apple-touch-icon.png',
  'assets/js/main.js',
  'assets/js/wasm-bridge.js',
  'assets/js/api/data-processor.js',
  'assets/js/api/ripestat.js',
  'assets/js/data/changes.js',
  'assets/js/data/network-data.js',
  'assets/js/ui/chart-a11y.js',
  'assets/js/ui/colors.js',
  'assets/js/ui/controls.js',
  'assets/js/ui/export.js',
  'assets/js/ui/filters.js',
  'assets/js/ui/format.js',
  'assets/js/ui/glossary.js',
  'assets/js/ui/loading.js',
  'assets/js/ui/modal.js',
  'assets/js/ui/my-network.js',
  'assets/js/ui/my-path.js',
  'assets/js/ui/names.js',
  'assets/js/ui/page-scroll.js',
  'assets/js/ui/search.js',
  'assets/js/ui/tab-strip.js',
  'assets/js/ui/timeline.js',
  'assets/js/ui/tooltip.js',
  'assets/js/viz/bar-country.js',
  'assets/js/viz/bar-gateway.js',
  'assets/js/viz/bar-list.js',
  'assets/js/viz/force-graph.js',
  'assets/js/viz/force-layout.js',
  'assets/js/viz/hierarchical.js',
  'assets/js/viz/layered-path-view.js',
  'assets/js/viz/layered-path.js',
  'assets/js/viz/sankey.js',
  'assets/js/viz/table.js',
  'assets/js/workers/route-analyzer.worker.js',
  'data/btrc_iig_licenses.json',
  'data/btrc_igw_licenses.json',
  'data/BD/viz_data.json',
  'data/BD/metadata.json',
  'data/BD/history/index.json',
  'data/BD/history/changes.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // From the HTTP cache where it can: the page has just downloaded most of these.
    await cache.addAll(PRECACHE);
    // The page loads D3 without CORS, so its answer is opaque, which addAll refuses.
    try { await cache.put(D3, await fetch(D3, { mode: 'no-cors' })); } catch { /* fetched again on the next visit */ }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = [SHELL, HISTORY];
    for (const name of await caches.keys()) {
      if (name.startsWith('bgp-') && !keep.includes(name)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.href === D3) {
    event.respondWith(fresh(event, SHELL));
  } else if (url.href.startsWith(START)) {   // this site only, not RIPEstat or the IP lookups
    if (req.mode === 'navigate') event.respondWith(page(event, url));
    else event.respondWith(fresh(event, /\/history\/\d{8}T\d{6}Z\.json$/.test(url.pathname) ? HISTORY : SHELL));
  }
});

/** Network first; a good answer replaces the kept copy, which serves when offline. */
async function fresh(event, name) {
  const req = event.request;
  try {
    const res = await fetch(req);
    if (res.ok || res.type === 'opaque') event.waitUntil(keep(name, req, res.clone()));
    return res;
  } catch (err) {
    const hit = await caches.match(req, { cacheName: name, ignoreVary: true });
    if (hit) return hit;
    throw err;
  }
}

async function keep(name, req, res) {
  const cache = await caches.open(name);
  await cache.delete(req);   // put it last, so trimming drops the longest unused
  await cache.put(req, res);
  if (name !== HISTORY) return;
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - HISTORY_KEEP))) await cache.delete(old);
}

/** Pages: the start page from the network, or its kept copy offline; any other page offline gets offline.html. */
async function page(event, url) {
  const start = url.pathname === new URL(START).pathname || url.href.split(/[?#]/)[0] === `${START}index.html`;
  try {
    const res = await fetch(event.request);
    if (start && res.ok) event.waitUntil(keep(SHELL, new Request(START), res.clone()));
    return res;
  } catch {
    const saved = start && await caches.match(START, { cacheName: SHELL });
    if (saved) return saved;
    const offline = await caches.match(OFFLINE, { cacheName: SHELL });
    if (!offline) return Response.error();
    // offline.html may answer at any address of the site: point its link at the start page.
    const html = (await offline.text()).replaceAll('href="./"', `href="${START}"`);
    return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}
