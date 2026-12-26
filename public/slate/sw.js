/*
 * Slate is now part of Daymark. A browser that still runs Slate's old worker gets this one in its place.
 * It clears the saved copy of the app and then removes itself. It never touches anyone's lists.
 */
self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((names) => Promise.all(names.filter((name) => name.startsWith('slate-app-')).map((name) => caches.delete(name))))
    .then(() => self.registration.unregister()));
});
