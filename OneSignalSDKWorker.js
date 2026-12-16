importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js');

const BASE = 'https://script.google.com/macros/s/AKfycbxyibRoUj7FiPi8M9q_p0GRuvUfcQWMhELs4H8NfYboPRk7-VNIRiU8lxmteTilvjms/exec';
const DB_NAME = 'rt-badge-warga';
const STORE = 'kv';
const KEY_SEEN = 'seen';
const CACHE = 'rt0207-v1';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

/* Cache: ambil dari internet dulu, pakai salinan hanya saat offline.
   Hanya file di GitHub Pages; data Apps Script tidak disimpan. */
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          event.waitUntil(caches.open(CACHE).then(c => c.put(req, copy)));
        }
        return res;
      })
      .catch(async () => (await caches.match(req)) || Response.error())
  );
});

function openDb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function dbGet(key) {
  const db = await openDb();
  return new Promise((res, rej) => {
    const q = db.transaction(STORE, 'readonly').objectStore(STORE).get(key);
    q.onsuccess = () => res(q.result === undefined ? null : q.result);
    q.onerror = () => rej(q.error);
  });
}
async function dbSet(key, val) {
  const db = await openDb();
  return new Promise((res, rej) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(val, key);
    tx.oncomplete = () => res();
    tx.onerror = () => rej(tx.error);
  });
}

async function cekInfo() {
  try {
    const r = await fetch(BASE + '?action=badge&t=' + Date.now());
    const d = await r.json();
    const ids = d.info.map(x => String(x.id));
    let seen = await dbGet(KEY_SEEN);
    if (seen === null) { await dbSet(KEY_SEEN, ids); seen = ids; }
    const unseen = ids.filter(id => seen.indexOf(id) < 0).length;
    if ('setAppBadge' in self.navigator) {
      if (unseen > 0) await self.navigator.setAppBadge(unseen);
      else await self.navigator.clearAppBadge();
    }
  } catch (e) { /* offline atau gagal: badge dibiarkan */ }
}

self.addEventListener('periodicsync', e => {
  if (e.tag === 'cek-info') e.waitUntil(cekInfo());
});

self.addEventListener('message', e => {
  if (e.data === 'cek-info') e.waitUntil(cekInfo());
});
