import * as state from './state.js';
import { initializeUI, renderHistory, renderKnowledgeFiles } from './ui.js';
import { initializeEventListeners, redisplayWorkflow } from './handlers.js';
import { initialize as initializeParameters } from './parameters.js';

document.addEventListener('DOMContentLoaded', () => {
    // Initialize all modules
    state.initializeState();
    state.loadStateFromLocalStorage();
    initializeUI();
    initializeEventListeners();
    initializeParameters();
    renderHistory();
    renderKnowledgeFiles();
    redisplayWorkflow();
});
