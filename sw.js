/* Netcook Service Worker
   - App-Hülle (HTML, CSS, JS, Schriften, Icons) wird vorgeladen -> App startet auch offline
   - HTML: zuerst Netz, sonst Cache (damit Updates sofort ankommen)
   - Eigene statische Dateien: Cache, im Hintergrund aktualisieren
   - Supabase und andere fremde Adressen: nie cachen (Daten und Anmeldung immer frisch) */
const VERSION = 'netcook-2026-12-07-d';
const HUELLE = [
  './', './index.html', './impressum.html', './datenschutz.html', './nutzungsbedingungen.html', './manifest.json',
  './css/theme-b.css?v=20261207d', './css/rechtliches.css?v=20261207d',
  './js/config.js?v=20261207d', './js/vendor/supabase-2.120.0.js', './js/meine-rezepte.js?v=20261207d', './js/melden.js?v=20261207d', './js/netz-online.js?v=20261207d', './js/mitteilungen.js?v=20261207d',
  './js/beitraege.js?v=20261207d', './js/produkte.js?v=20261207d', './js/start.js?v=20261207d', './js/messung.js?v=20261207d', './js/sitzung.js?v=20261207d', './js/einladen.js?v=20261207d', './js/chat.js?v=20261207d', './js/aushelfen.js?v=20261207d', './js/hof.js?v=20261207d', './js/marke.js?v=20261207d', './js/moderation.js?v=20261207d', './js/kalkulation.js?v=20261207d', './js/haccp.js?v=20261207d', './js/jobs.js?v=20261207d', './js/dienstplan.js?v=20261207d',
  './fonts/inter-latin-wght-normal.woff2', './fonts/fraunces-latin-wght-normal.woff2',
  './icons/netcook-192.png', './icons/netcook-512.png', './icons/netcook-180.png', './icons/favicon-32.png', './icons/favicon-16.png', './icons/logo-mark-96.png', './icons/logo-siegel-480.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => Promise.all(HUELLE.map((u) => c.add(u).catch(() => null)))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase, WhatsApp usw. nie anfassen

  if (req.mode === 'navigate' || (req.headers.get('accept') || '').includes('text/html')) {
    e.respondWith(
      fetch(req).then((res) => { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); return res; })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html')))
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => {
      const netz = fetch(req).then((res) => { if (res.ok) { const cp = res.clone(); caches.open(VERSION).then((c) => c.put(req, cp)); } return res; }).catch(() => hit);
      return hit || netz;
    })
  );
});
