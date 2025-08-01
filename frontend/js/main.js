// Import CSS for webpack processing
import '../style.css';

// Core modules
import * as state from './state.js';
// Import performance monitoring
import './performance.js';

// Performance optimization: Only import what we need immediately
const initializeApp = async () => {
    try {
        // Initialize core state first
        state.initializeState();
        
        // Lazy load non-critical modules
        const [
            { initializeUI, renderKnowledgeFiles },
            { initializeEventListeners, redisplayWorkflow }
        ] = await Promise.all([
            import('./ui.js'),
            import('./handlers.js')
        ]);

        // Initialize UI components
        initializeUI();
        initializeEventListeners();
        renderKnowledgeFiles();
        redisplayWorkflow();
    } catch (error) {
        console.error('Failed to initialize application:', error);
        // Show user-friendly error message
        document.body.innerHTML = `
            <div style="padding: 20px; text-align: center; color: #e74c3c;">
                <h2>应用加载失败</h2>
                <p>请刷新页面重试</p>
            </div>
        `;
    }
};

// Service Worker registration for performance optimization
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(registration => {
                console.log('SW registered: ', registration);
                
                // Clean cache periodically
                setInterval(() => {
                    registration.active?.postMessage({ type: 'CLEAN_CACHE' });
                }, 24 * 60 * 60 * 1000); // 24 hours
            })
            .catch(registrationError => {
                console.log('SW registration failed: ', registrationError);
            });
    });
}

// Use more efficient event listener
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    initializeApp();
}
