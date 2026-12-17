// Proxy-pass service worker. Every request except the landing page and this
// script is forwarded to the origin, and the origin's response is returned
// as-is. No redirects: a download either flows through the worker or fails
// with an error response.
//
// Only CORS-safelisted headers are forwarded so every request stays "simple"
// and the browser never sends an OPTIONS preflight (X-Forwarded-* were
// dropped for this reason).

const ORIGIN_HOST = 'mythic-7-dawn.club';

const PASS_THROUGH = ['accept', 'accept-language', 'range', 'if-none-match', 'if-modified-since'];

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;

  // Works at both "/" (user site) and "/repo-name/" (project site) scopes.
  const base = new URL(self.registration.scope).pathname;
  const local =
    url.pathname === base ||
    url.pathname === base + 'index.html' ||
    url.pathname === base + 'sw.js';
  if (local) return;

  event.respondWith(proxy(event.request, url));
});

async function proxy(request, url) {
  const headers = new Headers();
  for (const name of PASS_THROUGH) {
    if (request.headers.has(name)) headers.set(name, request.headers.get(name));
  }

  const originUrl = new URL(url);
  originUrl.hostname = ORIGIN_HOST;
  originUrl.protocol = 'https:';

  const init = { method: request.method, headers, credentials: 'omit' };
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    init.duplex = 'half';
  }

  try {
    // The origin answers with access-control-allow-origin, so this returns
    // the origin's response — status, headers and body — as-is.
    return await fetch(originUrl.href, init);
  } catch (err) {
    return new Response(`Proxy fetch failed: ${err.message}`, {
      status: 502,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}
