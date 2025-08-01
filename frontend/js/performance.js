// Performance monitoring and optimization utilities

class PerformanceMonitor {
    constructor() {
        this.metrics = new Map();
        this.observers = [];
        this.initialized = false;
        this.init();
    }

    init() {
        if (this.initialized) return;
        
        // Monitor Core Web Vitals
        this.observeCoreWebVitals();
        
        // Monitor resource loading
        this.observeResourceTiming();
        
        // Monitor long tasks
        this.observeLongTasks();
        
        // Monitor DOM interactions
        this.observeUserInteractions();
        
        this.initialized = true;
        console.log('Performance monitoring initialized');
    }

    observeCoreWebVitals() {
        // First Contentful Paint (FCP)
        if ('PerformanceObserver' in window) {
            const observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    if (entry.name === 'first-contentful-paint') {
                        this.recordMetric('FCP', entry.startTime);
                    }
                }
            });
            observer.observe({ entryTypes: ['paint'] });
            this.observers.push(observer);
        }

        // Largest Contentful Paint (LCP)
        if ('PerformanceObserver' in window) {
            const observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    this.recordMetric('LCP', entry.startTime);
                }
            });
            observer.observe({ entryTypes: ['largest-contentful-paint'] });
            this.observers.push(observer);
        }

        // Cumulative Layout Shift (CLS)
        if ('PerformanceObserver' in window) {
            let clsValue = 0;
            const observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    if (!entry.hadRecentInput) {
                        clsValue += entry.value;
                        this.recordMetric('CLS', clsValue);
                    }
                }
            });
            observer.observe({ entryTypes: ['layout-shift'] });
            this.observers.push(observer);
        }

        // First Input Delay (FID)
        if ('PerformanceObserver' in window) {
            const observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    this.recordMetric('FID', entry.processingStart - entry.startTime);
                }
            });
            observer.observe({ entryTypes: ['first-input'] });
            this.observers.push(observer);
        }
    }

    observeResourceTiming() {
        if ('PerformanceObserver' in window) {
            const observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    // Track slow resources
                    if (entry.duration > 1000) { // Resources taking > 1s
                        this.recordMetric('slow-resource', {
                            name: entry.name,
                            duration: entry.duration,
                            size: entry.transferSize
                        });
                    }
                }
            });
            observer.observe({ entryTypes: ['resource'] });
            this.observers.push(observer);
        }
    }

    observeLongTasks() {
        if ('PerformanceObserver' in window) {
            const observer = new PerformanceObserver((list) => {
                for (const entry of list.getEntries()) {
                    this.recordMetric('long-task', {
                        duration: entry.duration,
                        startTime: entry.startTime
                    });
                }
            });
            observer.observe({ entryTypes: ['longtask'] });
            this.observers.push(observer);
        }
    }

    observeUserInteractions() {
        const interactionTypes = ['click', 'input', 'scroll'];
        
        interactionTypes.forEach(type => {
            document.addEventListener(type, (event) => {
                const startTime = performance.now();
                
                // Use requestAnimationFrame to measure the time to next paint
                requestAnimationFrame(() => {
                    const endTime = performance.now();
                    const duration = endTime - startTime;
                    
                    if (duration > 100) { // Interactions taking > 100ms
                        this.recordMetric('slow-interaction', {
                            type,
                            duration,
                            target: event.target.tagName
                        });
                    }
                });
            }, { passive: true });
        });
    }

    recordMetric(name, value) {
        if (!this.metrics.has(name)) {
            this.metrics.set(name, []);
        }
        
        this.metrics.get(name).push({
            value,
            timestamp: Date.now()
        });

        // Log important metrics
        if (['FCP', 'LCP', 'FID'].includes(name)) {
            console.log(`${name}: ${typeof value === 'number' ? value.toFixed(2) : value}ms`);
        }

        // Warn about performance issues
        if (name === 'long-task' && value.duration > 50) {
            console.warn(`Long task detected: ${value.duration.toFixed(2)}ms`);
        }

        if (name === 'slow-interaction' && value.duration > 200) {
            console.warn(`Slow interaction detected: ${value.type} took ${value.duration.toFixed(2)}ms`);
        }
    }

    getMetrics() {
        const result = {};
        for (const [name, values] of this.metrics) {
            result[name] = values;
        }
        return result;
    }

    getSummary() {
        const summary = {};
        
        for (const [name, values] of this.metrics) {
            if (values.length === 0) continue;
            
            const numericValues = values
                .map(v => typeof v.value === 'number' ? v.value : v.value.duration || 0)
                .filter(v => !isNaN(v));
            
            if (numericValues.length > 0) {
                summary[name] = {
                    count: values.length,
                    average: numericValues.reduce((a, b) => a + b, 0) / numericValues.length,
                    min: Math.min(...numericValues),
                    max: Math.max(...numericValues),
                    latest: numericValues[numericValues.length - 1]
                };
            }
        }
        
        return summary;
    }

    // Performance optimization suggestions
    getOptimizationSuggestions() {
        const suggestions = [];
        const summary = this.getSummary();

        // FCP optimization
        if (summary.FCP && summary.FCP.latest > 1800) {
            suggestions.push('First Contentful Paint is slow. Consider reducing CSS blocking time and optimizing font loading.');
        }

        // LCP optimization
        if (summary.LCP && summary.LCP.latest > 2500) {
            suggestions.push('Largest Contentful Paint is slow. Consider optimizing images and critical resource loading.');
        }

        // FID optimization
        if (summary.FID && summary.FID.latest > 100) {
            suggestions.push('First Input Delay is high. Consider reducing JavaScript execution time and using code splitting.');
        }

        // CLS optimization
        if (summary.CLS && summary.CLS.latest > 0.1) {
            suggestions.push('Cumulative Layout Shift is high. Consider adding size attributes to images and reserving space for dynamic content.');
        }

        // Long tasks
        if (summary['long-task'] && summary['long-task'].count > 0) {
            suggestions.push('Long tasks detected. Consider breaking up large JavaScript operations and using web workers.');
        }

        return suggestions;
    }

    // Clean up observers
    destroy() {
        this.observers.forEach(observer => {
            observer.disconnect();
        });
        this.observers = [];
        this.metrics.clear();
        this.initialized = false;
    }
}

// Memory usage monitoring
export function monitorMemoryUsage() {
    if ('memory' in performance) {
        const memory = performance.memory;
        return {
            used: Math.round(memory.usedJSHeapSize / 1048576), // MB
            total: Math.round(memory.totalJSHeapSize / 1048576), // MB
            limit: Math.round(memory.jsHeapSizeLimit / 1048576) // MB
        };
    }
    return null;
}

// Bundle size analysis
export function analyzeBundleSize() {
    const resources = performance.getEntriesByType('resource');
    const jsFiles = resources.filter(r => r.name.endsWith('.js'));
    const cssFiles = resources.filter(r => r.name.endsWith('.css'));
    
    return {
        javascript: {
            count: jsFiles.length,
            totalSize: jsFiles.reduce((sum, file) => sum + (file.transferSize || 0), 0),
            files: jsFiles.map(file => ({
                name: file.name.split('/').pop(),
                size: file.transferSize,
                loadTime: file.duration
            }))
        },
        css: {
            count: cssFiles.length,
            totalSize: cssFiles.reduce((sum, file) => sum + (file.transferSize || 0), 0),
            files: cssFiles.map(file => ({
                name: file.name.split('/').pop(),
                size: file.transferSize,
                loadTime: file.duration
            }))
        }
    };
}

// Create global performance monitor instance
const performanceMonitor = new PerformanceMonitor();

// Export for external use
export { performanceMonitor };

// Add to window for debugging
if (typeof window !== 'undefined') {
    window.performanceMonitor = performanceMonitor;
    window.monitorMemoryUsage = monitorMemoryUsage;
    window.analyzeBundleSize = analyzeBundleSize;
}