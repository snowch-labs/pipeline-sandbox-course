// SANDBOX SPIKE ONLY. Minimal cross-origin isolation shim written for the spike.
// It adds COOP and COEP to navigation responses in its scope and nothing else.
// Every other request, including runtime and source files, goes to the network
// untouched (no respondWith), and nothing is stored in Cache Storage.
const coep = new URL(self.location.href).searchParams.get('coep');
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith((async () => {
    const response = await fetch(event.request);
    if (response.status === 0 || !['require-corp', 'credentialless'].includes(coep)) return response;
    const headers = new Headers(response.headers);
    headers.set('Cross-Origin-Opener-Policy', 'same-origin');
    headers.set('Cross-Origin-Embedder-Policy', coep);
    return new Response(response.body, {status: response.status, statusText: response.statusText, headers});
  })());
});
