// frontend/js/utils.js

// Performance utilities for efficient DOM manipulation
const domCache = new Map();

// Efficient DOM query with caching
export function $(selector, context = document) {
    const key = `${selector}:${context.nodeName || 'document'}`;
    if (domCache.has(key)) {
        return domCache.get(key);
    }
    const element = context.querySelector(selector);
    if (element) {
        domCache.set(key, element);
    }
    return element;
}

// Batch DOM updates to prevent layout thrashing
export function batchDOMUpdates(callback) {
    if (window.requestAnimationFrame) {
        requestAnimationFrame(callback);
    } else {
        setTimeout(callback, 16); // Fallback for older browsers
    }
}

// Efficient element creation with attributes
export function createElement(tag, attributes = {}, children = []) {
    const element = document.createElement(tag);
    
    // Set attributes efficiently
    Object.entries(attributes).forEach(([key, value]) => {
        if (key === 'className') {
            element.className = value;
        } else if (key === 'textContent') {
            element.textContent = value;
        } else if (key === 'innerHTML') {
            element.innerHTML = value;
        } else {
            element.setAttribute(key, value);
        }
    });
    
    // Append children
    children.forEach(child => {
        if (typeof child === 'string') {
            element.appendChild(document.createTextNode(child));
        } else {
            element.appendChild(child);
        }
    });
    
    return element;
}

// Efficient class manipulation
export function toggleClass(element, className, force) {
    if (element.classList) {
        return element.classList.toggle(className, force);
    }
    // Fallback for older browsers
    const hasClass = element.className.includes(className);
    if (force === undefined) {
        force = !hasClass;
    }
    if (force && !hasClass) {
        element.className += ` ${className}`;
    } else if (!force && hasClass) {
        element.className = element.className.replace(new RegExp(`\\b${className}\\b`, 'g'), '').trim();
    }
    return force;
}

// Debounced scroll handler for performance
export function createScrollHandler(callback, delay = 100) {
    let ticking = false;
    let lastScrollY = window.scrollY;
    
    return function() {
        if (!ticking) {
            requestAnimationFrame(() => {
                if (Math.abs(window.scrollY - lastScrollY) > 5) {
                    callback();
                    lastScrollY = window.scrollY;
                }
                ticking = false;
            });
            ticking = true;
        }
    };
}

// Import vendor loader
import { loadMarked } from './vendors.js';

// Existing markdown function with performance improvements
export async function markdownToHtml(markdown) {
    if (!markdown) return '';
    
    try {
        // Dynamically load marked library if needed
        const marked = await loadMarked();
        return marked.parse(markdown);
    } catch (error) {
        console.warn('Failed to load marked library, using fallback:', error);
        
        // Simple fallback for basic markdown
        return markdown
            .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
            .replace(/\*(.*?)\*/g, '<em>$1</em>')
            .replace(/`(.*?)`/g, '<code>$1</code>')
            .replace(/^### (.*$)/gim, '<h3>$1</h3>')
            .replace(/^## (.*$)/gim, '<h2>$1</h2>')
            .replace(/^# (.*$)/gim, '<h1>$1</h1>')
            .replace(/\n/g, '<br>');
    }
}

export function extractPythonCode(responseText) {
    if (typeof responseText !== 'string') return '';
    const match = responseText.match(/```python\n([\s\S]*?)```/);
    return match ? match[1].trim() : responseText;
}
