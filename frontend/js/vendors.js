// Vendor library management with performance optimizations

// CDN fallbacks for external libraries
const CDN_URLS = {
    marked: 'https://cdn.jsdelivr.net/npm/marked@9.1.6/marked.min.js',
    jszip: 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'
};

// Library loading cache
const loadedLibraries = new Set();
const libraryPromises = new Map();

/**
 * Dynamically load external library with fallbacks
 * @param {string} name - Library name
 * @param {string} localPath - Local path to library
 * @param {string} globalName - Global variable name when loaded
 * @returns {Promise} - Promise that resolves when library is loaded
 */
export async function loadLibrary(name, localPath, globalName) {
    // Return cached promise if already loading
    if (libraryPromises.has(name)) {
        return libraryPromises.get(name);
    }
    
    // Return immediately if already loaded
    if (loadedLibraries.has(name) && window[globalName]) {
        return Promise.resolve(window[globalName]);
    }
    
    const loadPromise = new Promise(async (resolve, reject) => {
        try {
            // Try loading local version first
            await loadScript(localPath, globalName);
            loadedLibraries.add(name);
            resolve(window[globalName]);
        } catch (localError) {
            console.warn(`Failed to load local ${name}, trying CDN:`, localError);
            
            try {
                // Fallback to CDN
                if (CDN_URLS[name]) {
                    await loadScript(CDN_URLS[name], globalName);
                    loadedLibraries.add(name);
                    resolve(window[globalName]);
                } else {
                    throw new Error(`No CDN URL available for ${name}`);
                }
            } catch (cdnError) {
                console.error(`Failed to load ${name} from CDN:`, cdnError);
                reject(new Error(`Could not load ${name} library`));
            }
        }
    });
    
    libraryPromises.set(name, loadPromise);
    return loadPromise;
}

/**
 * Load script dynamically
 * @param {string} src - Script source URL
 * @param {string} globalName - Expected global variable name
 * @returns {Promise} - Promise that resolves when script loads
 */
function loadScript(src, globalName) {
    return new Promise((resolve, reject) => {
        // Check if already loaded
        if (window[globalName]) {
            resolve(window[globalName]);
            return;
        }
        
        const script = document.createElement('script');
        script.src = src;
        script.async = true;
        script.defer = true;
        
        script.onload = () => {
            if (window[globalName]) {
                resolve(window[globalName]);
            } else {
                reject(new Error(`${globalName} not found after loading ${src}`));
            }
        };
        
        script.onerror = () => {
            reject(new Error(`Failed to load script: ${src}`));
        };
        
        // Add timeout for slow networks
        const timeout = setTimeout(() => {
            script.remove();
            reject(new Error(`Timeout loading script: ${src}`));
        }, 15000);
        
        script.onload = () => {
            clearTimeout(timeout);
            if (window[globalName]) {
                resolve(window[globalName]);
            } else {
                reject(new Error(`${globalName} not found after loading ${src}`));
            }
        };
        
        document.head.appendChild(script);
    });
}

// Convenient functions for specific libraries
export async function loadMarked() {
    return loadLibrary('marked', './js/lib/marked.min.js', 'marked');
}

export async function loadJSZip() {
    return loadLibrary('jszip', './js/lib/jszip.min.js', 'JSZip');
}

// Preload critical libraries during idle time
export function preloadLibraries() {
    if ('requestIdleCallback' in window) {
        requestIdleCallback(() => {
            // Preload marked for markdown rendering
            loadMarked().catch(() => {
                console.info('Marked preload failed, will load on demand');
            });
        });
    }
}

// Initialize preloading
if (document.readyState === 'complete') {
    preloadLibraries();
} else {
    window.addEventListener('load', preloadLibraries);
}