// Service Worker for Engineering Modeling Platform
// Provides offline capabilities and performance optimizations

const CACHE_NAME = 'engineering-platform-v1';
const STATIC_CACHE_NAME = 'static-v1';
const DYNAMIC_CACHE_NAME = 'dynamic-v1';

// Static assets to cache immediately
const STATIC_ASSETS = [
    '/',
    '/index.html',
    '/style.css',
    '/js/main.js',
    '/js/state.js',
    '/js/utils.js',
    '/js/vendors.js'
];

// API endpoints to cache with different strategies
const API_CACHE_PATTERNS = [
    /\/api\/test-ai-connection$/,
    /\/api\/knowledge\/process$/
];

// Cache-first strategy for static assets
const CACHE_FIRST_PATTERNS = [
    /\.(?:js|css|html|png|jpg|jpeg|gif|svg|ico|woff|woff2|ttf|eot)$/
];

// Network-first strategy for API calls
const NETWORK_FIRST_PATTERNS = [
    /\/api\//
];

self.addEventListener('install', event => {
    console.log('Service Worker installing...');
    
    event.waitUntil(
        caches.open(STATIC_CACHE_NAME)
            .then(cache => {
                console.log('Caching static assets...');
                return cache.addAll(STATIC_ASSETS);
            })
            .then(() => {
                return self.skipWaiting();
            })
            .catch(error => {
                console.error('Cache installation failed:', error);
            })
    );
});

self.addEventListener('activate', event => {
    console.log('Service Worker activating...');
    
    event.waitUntil(
        caches.keys()
            .then(cacheNames => {
                return Promise.all(
                    cacheNames.map(cacheName => {
                        if (cacheName !== STATIC_CACHE_NAME && 
                            cacheName !== DYNAMIC_CACHE_NAME) {
                            console.log('Deleting old cache:', cacheName);
                            return caches.delete(cacheName);
                        }
                    })
                );
            })
            .then(() => {
                return self.clients.claim();
            })
    );
});

self.addEventListener('fetch', event => {
    const { request } = event;
    const url = new URL(request.url);
    
    // Skip non-GET requests
    if (request.method !== 'GET') {
        return;
    }
    
    // Handle different types of requests with appropriate strategies
    if (matchesPattern(request.url, CACHE_FIRST_PATTERNS)) {
        // Cache-first strategy for static assets
        event.respondWith(cacheFirst(request));
    } else if (matchesPattern(request.url, NETWORK_FIRST_PATTERNS)) {
        // Network-first strategy for API calls
        event.respondWith(networkFirst(request));
    } else if (url.origin === location.origin) {
        // Stale-while-revalidate for same-origin requests
        event.respondWith(staleWhileRevalidate(request));
    }
});

// Cache-first strategy: Check cache first, fallback to network
async function cacheFirst(request) {
    try {
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            return cachedResponse;
        }
        
        const networkResponse = await fetch(request);
        if (networkResponse.ok) {
            const cache = await caches.open(STATIC_CACHE_NAME);
            cache.put(request, networkResponse.clone());
        }
        return networkResponse;
    } catch (error) {
        console.error('Cache-first strategy failed:', error);
        return new Response('Offline', { 
            status: 503,
            statusText: 'Service Unavailable'
        });
    }
}

// Network-first strategy: Try network first, fallback to cache
async function networkFirst(request) {
    try {
        const networkResponse = await fetch(request);
        
        if (networkResponse.ok) {
            // Cache successful API responses for short time
            const cache = await caches.open(DYNAMIC_CACHE_NAME);
            const clonedResponse = networkResponse.clone();
            
            // Add timestamp for cache expiration
            const headers = new Headers(clonedResponse.headers);
            headers.set('sw-cache-timestamp', Date.now().toString());
            
            const modifiedResponse = new Response(clonedResponse.body, {
                status: clonedResponse.status,
                statusText: clonedResponse.statusText,
                headers: headers
            });
            
            cache.put(request, modifiedResponse);
        }
        
        return networkResponse;
    } catch (error) {
        console.warn('Network request failed, trying cache:', error);
        
        const cachedResponse = await caches.match(request);
        if (cachedResponse) {
            // Check if cached response is not too old (5 minutes)
            const timestamp = cachedResponse.headers.get('sw-cache-timestamp');
            if (timestamp) {
                const age = Date.now() - parseInt(timestamp);
                if (age < 5 * 60 * 1000) { // 5 minutes
                    return cachedResponse;
                }
            }
        }
        
        throw error;
    }
}

// Stale-while-revalidate: Return cached version immediately, update in background
async function staleWhileRevalidate(request) {
    const cache = await caches.open(DYNAMIC_CACHE_NAME);
    const cachedResponse = await cache.match(request);
    
    // Fetch in background to update cache
    const fetchPromise = fetch(request).then(networkResponse => {
        if (networkResponse.ok) {
            cache.put(request, networkResponse.clone());
        }
        return networkResponse;
    });
    
    // Return cached version immediately if available
    return cachedResponse || await fetchPromise;
}

// Helper function to check if URL matches any pattern
function matchesPattern(url, patterns) {
    return patterns.some(pattern => pattern.test(url));
}

// Clean up old cache entries periodically
self.addEventListener('message', event => {
    if (event.data && event.data.type === 'CLEAN_CACHE') {
        event.waitUntil(
            caches.open(DYNAMIC_CACHE_NAME)
                .then(cache => {
                    return cache.keys().then(requests => {
                        const now = Date.now();
                        const oldRequests = requests.filter(request => {
                            return cache.match(request).then(response => {
                                if (!response) return false;
                                const timestamp = response.headers.get('sw-cache-timestamp');
                                if (!timestamp) return false;
                                return now - parseInt(timestamp) > 24 * 60 * 60 * 1000; // 24 hours
                            });
                        });
                        
                        return Promise.all(
                            oldRequests.map(request => cache.delete(request))
                        );
                    });
                })
        );
    }
});