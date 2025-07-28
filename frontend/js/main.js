import * as state from './state.js';
import { initializeUI, renderKnowledgeFiles } from './ui.js';
import { initializeEventListeners, redisplayWorkflow } from './handlers.js';

document.addEventListener('DOMContentLoaded', () => {
    // Initialize all modules
    state.initializeState();
    initializeUI();
    initializeEventListeners();
    renderKnowledgeFiles();
    redisplayWorkflow();
});
