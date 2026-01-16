/**
 * Service Worker
 * Provides offline functionality and caching for PWA
 */

const CACHE_NAME = 'object-detection-v1.0.0';

// Assets to cache for offline functionality
const ASSETS_TO_CACHE = [
    '/',
    '/index.html',
    '/style.css',
    '/app.js',
    '/camera.js',
    '/tracker.js',
    '/counter.js',
    '/label_renderer.js',
    '/dashboard.js',
    '/detection_worker.js',
    '/utils.js',
    '/manifest.json',
    // TensorFlow.js will be cached from CDN
    'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.15.0/dist/tf.min.js'
];

// Model files (if present)
const MODEL_FILES = [
    '/web_model/model.json'
    // weights.bin files will be cached dynamically
];

/**
 * Install event - cache all assets
 */
self.addEventListener('install', (event) => {
    console.log('[SW] Installing service worker...');

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[SW] Caching app shell');

                // Cache app shell first
                return cache.addAll(ASSETS_TO_CACHE)
                    .then(() => {
                        console.log('[SW] App shell cached successfully');

                        // Try to cache model files (may not exist yet)
                        return cache.addAll(MODEL_FILES).catch((error) => {
                            console.warn('[SW] Model files not found (this is ok if not yet downloaded):', error);
                        });
                    });
            })
            .then(() => {
                console.log('[SW] Installation complete');
                return self.skipWaiting(); // Activate immediately
            })
            .catch((error) => {
                console.error('[SW] Installation failed:', error);
            })
    );
});

/**
 * Activate event - clean up old caches
 */
self.addEventListener('activate', (event) => {
    console.log('[SW] Activating service worker...');

    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((name) => {
                            // Delete old caches
                            return name !== CACHE_NAME && name.startsWith('object-detection-');
                        })
                        .map((name) => {
                            console.log('[SW] Deleting old cache:', name);
                            return caches.delete(name);
                        })
                );
            })
            .then(() => {
                console.log('[SW] Activation complete');
                return self.clients.claim(); // Take control immediately
            })
    );
});

/**
 * Fetch event - serve from cache, fallback to network
 */
self.addEventListener('fetch', (event) => {
    const { request } = event;

    // Skip cross-origin requests
    if (!request.url.startsWith(self.location.origin) &&
        !request.url.includes('cdn.jsdelivr.net')) {
        return;
    }

    event.respondWith(
        caches.match(request)
            .then((cachedResponse) => {
                // Return cached version if available
                if (cachedResponse) {
                    console.log('[SW] Serving from cache:', request.url);

                    // Update cache in background for CDN resources
                    if (request.url.includes('cdn.jsdelivr.net')) {
                        fetchAndUpdateCache(request);
                    }

                    return cachedResponse;
                }

                // Not in cache - fetch from network
                console.log('[SW] Fetching from network:', request.url);

                return fetch(request)
                    .then((response) => {
                        // Check if response is valid
                        if (!response || response.status !== 200 || response.type === 'error') {
                            return response;
                        }

                        // Clone response (can only be consumed once)
                        const responseToCache = response.clone();

                        // Cache successful GET requests
                        if (request.method === 'GET') {
                            caches.open(CACHE_NAME)
                                .then((cache) => {
                                    console.log('[SW] Caching new resource:', request.url);
                                    cache.put(request, responseToCache);
                                });
                        }

                        return response;
                    })
                    .catch((error) => {
                        console.error('[SW] Fetch failed:', error);

                        // Offline fallback
                        if (request.destination === 'document') {
                            return caches.match('/index.html');
                        }

                        // Return error for other requests
                        return new Response('Network error', {
                            status: 408,
                            headers: { 'Content-Type': 'text/plain' }
                        });
                    });
            })
    );
});

/**
 * Fetches and updates cache in background
 */
function fetchAndUpdateCache(request) {
    fetch(request)
        .then((response) => {
            if (response && response.status === 200) {
                caches.open(CACHE_NAME)
                    .then((cache) => {
                        cache.put(request, response);
                    });
            }
        })
        .catch((error) => {
            console.warn('[SW] Background update failed:', error);
        });
}

/**
 * Message event - handle messages from clients
 */
self.addEventListener('message', (event) => {
    const { type, data } = event.data;

    switch (type) {
        case 'SKIP_WAITING':
            self.skipWaiting();
            break;

        case 'CLEAR_CACHE':
            event.waitUntil(
                caches.delete(CACHE_NAME)
                    .then(() => {
                        console.log('[SW] Cache cleared');
                        event.ports[0].postMessage({ success: true });
                    })
            );
            break;

        case 'CACHE_MODEL':
            // Cache model files when requested
            event.waitUntil(
                cacheModelFiles(data.modelPath)
                    .then(() => {
                        event.ports[0].postMessage({ success: true });
                    })
                    .catch((error) => {
                        event.ports[0].postMessage({ success: false, error: error.message });
                    })
            );
            break;

        default:
            console.log('[SW] Unknown message type:', type);
    }
});

/**
 * Caches model files
 */
async function cacheModelFiles(modelPath) {
    const cache = await caches.open(CACHE_NAME);

    // Fetch model.json
    const modelResponse = await fetch(modelPath);
    const modelData = await modelResponse.json();

    // Cache model.json
    await cache.put(modelPath, modelResponse.clone());

    // Cache weight files
    if (modelData.weightsManifest) {
        for (const manifest of modelData.weightsManifest) {
            for (const path of manifest.paths) {
                const weightPath = modelPath.replace('model.json', path);
                try {
                    const weightResponse = await fetch(weightPath);
                    await cache.put(weightPath, weightResponse);
                    console.log('[SW] Cached weight file:', weightPath);
                } catch (error) {
                    console.error('[SW] Failed to cache weight file:', weightPath, error);
                }
            }
        }
    }

    console.log('[SW] Model files cached');
}

/**
 * Sync event - background sync for offline data
 */
self.addEventListener('sync', (event) => {
    console.log('[SW] Background sync:', event.tag);

    if (event.tag === 'sync-detections') {
        event.waitUntil(syncDetections());
    }
});

/**
 * Syncs detection data when back online
 */
async function syncDetections() {
    // Placeholder for syncing detection data
    // Could be used to upload detection logs when connection is restored
    console.log('[SW] Syncing detection data...');
}

/**
 * Push event - handle push notifications (future feature)
 */
self.addEventListener('push', (event) => {
    const data = event.data ? event.data.json() : {};

    const options = {
        body: data.body || 'New detection available',
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        data: data
    };

    event.waitUntil(
        self.registration.showNotification(data.title || 'Object Detection', options)
    );
});

/**
 * Notification click event
 */
self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    event.waitUntil(
        clients.openWindow('/')
    );
});

console.log('[SW] Service worker script loaded');
