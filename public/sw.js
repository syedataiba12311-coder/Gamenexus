// --- GameNexus Service Worker Logic ---

// Open the IndexedDB database
function openDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('GameNexusDB', 1);
    request.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('game_files')) {
        db.createObjectStore('game_files', { keyPath: 'url' });
      }
    };
    request.onsuccess = (e) => resolve(e.target.result);
    request.onerror = (e) => reject(e.target.error);
  });
}

// Retrieve a file from IndexedDB
function getFile(url) {
  return openDB().then(db => {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('game_files', 'readonly');
      const store = tx.objectStore('game_files');
      const request = store.get(url);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  });
}

// Force immediate activation
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

// Intercept requests for /stored-games/<gameId>/...
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  
  if (url.pathname.startsWith('/stored-games/')) {
    event.respondWith(
      getFile(url.pathname).then(file => {
        if (file) {
          return new Response(file.content, {
            headers: { 'Content-Type': file.mimeType }
          });
        }
        return new Response('File not found in local cache', { status: 404 });
      }).catch(err => {
        console.error('Service Worker IndexedDB error:', err);
        return new Response('Error loading file from cache', { status: 500 });
      })
    );
  }
});

