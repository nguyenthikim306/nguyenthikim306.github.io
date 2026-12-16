// Proxy-pass service worker.
// Intercepts GET <scope>download/<encoded-target-url> and streams the target
// file through, forcing it to save as an attachment. Everything else passes
// through untouched.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== location.origin) return;

  // Works at both "/" (user site) and "/repo-name/" (project site) scopes.
  const prefix = new URL(self.registration.scope).pathname + 'download/';
  if (!url.pathname.startsWith(prefix)) return;

  let target;
  try {
    target = new URL(decodeURIComponent(url.pathname.slice(prefix.length)));
  } catch {
    event.respondWith(text(400, 'Invalid target URL'));
    return;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    event.respondWith(text(400, 'Only http(s) targets are allowed'));
    return;
  }

  event.respondWith(proxy(event, target));
});

async function proxy(event, target) {
  // Forward only what matters for caching/resumability.
  const headers = {};
  for (const h of ['range', 'if-none-match', 'if-modified-since']) {
    if (event.request.headers.has(h)) headers[h] = event.request.headers.get(h);
  }

  let upstream;
  try {
    upstream = await fetch(target.href, { headers, credentials: 'omit' });
  } catch (err) {
    return text(502, `Upstream fetch failed (offline, DNS, or missing CORS headers): ${err.message}`);
  }
  if (!upstream.ok && upstream.status !== 206) {
    return text(upstream.status, `Upstream responded ${upstream.status}`);
  }

  const name = decodeURIComponent(target.pathname.split('/').pop() || 'download').replace(/"/g, '');
  const out = new Headers(upstream.headers);
  out.set('Content-Disposition', `attachment; filename="${name}"`);
  out.set('X-Proxied-By', 'service-worker');

  const body = trackProgress(upstream, event.clientId, Number(out.get('Content-Length')) || 0);
  return new Response(body, { status: upstream.status, headers: out });
}

// Stream upstream bytes through a counting TransformStream, posting progress
// to the requesting page (throttled to ~1 message per MB).
function trackProgress(upstream, clientId, total) {
  let received = 0;
  let lastReported = 0;
  return upstream.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      received += chunk.byteLength;
      if (clientId && received - lastReported >= 1e6) {
        lastReported = received;
        post(clientId, { type: 'progress', received, total });
      }
      controller.enqueue(chunk);
    },
    flush() {
      if (clientId) post(clientId, { type: 'done', received, total });
    },
  }));
}

function post(id, msg) {
  self.clients.get(id).then((client) => client && client.postMessage(msg));
}

function text(status, message) {
  return new Response(message, {
    status,
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
}
