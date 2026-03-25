// This app intentionally does not use a service worker.
// File kept only to avoid confusion when replacing older versions.
self.addEventListener('install', function () {
  self.skipWaiting();
});
