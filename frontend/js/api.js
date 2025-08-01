import * as state from './state.js';
import * as ui from './ui.js';

const BASE_URL = 'http://127.0.0.1:8000';

// Performance optimization: Request caching and debouncing
const requestCache = new Map();
const pendingRequests = new Map();

// Debounce utility for preventing rapid API calls
function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

async function post(url, body) {
    // Create cache key for GET-like requests
    const cacheKey = `${url}:${JSON.stringify(body)}`;
    
    // Check if request is already pending to avoid duplicates
    if (pendingRequests.has(cacheKey)) {
        return pendingRequests.get(cacheKey);
    }
    
    const requestPromise = performRequest(url, body);
    pendingRequests.set(cacheKey, requestPromise);
    
    try {
        const result = await requestPromise;
        // Cache successful responses for test connections
        if (url.includes('test-ai-connection') && result.success) {
            requestCache.set(cacheKey, { result, timestamp: Date.now() });
        }
        return result;
    } finally {
        pendingRequests.delete(cacheKey);
    }
}

async function performRequest(url, body) {
    try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 30000); // 30s timeout
        
        const response = await fetch(url, {
            method: 'POST',
            headers: { 
                'Content-Type': 'application/json',
                'Cache-Control': 'no-cache'
            },
            body: JSON.stringify(body),
            signal: controller.signal
        });
        
        clearTimeout(timeoutId);
        
        if (!response.ok) {
            try {
                const errorData = await response.json();
                const error = new Error(errorData.message || errorData.detail || 'API request failed');
                error.isAppError = true;
                error.errorData = errorData;
                error.status = response.status;
                throw error;
            } catch (e) {
                if (e.isAppError) throw e;
                throw new Error(`API request failed with status ${response.status}`);
            }
        }
        return await response.json();
    } catch (error) {
        if (error.name === 'AbortError') {
            throw new Error('Request timeout - please try again');
        }
        console.error(`API call to ${url} failed:`, error);
        throw error;
    }
}

export async function testAIConnection() {
    ui.showNotification('Testing AI connection...', 'info');
    const config = {
        provider: state.systemState.aiConfig.provider,
        model: state.systemState.aiConfig.model,
    };
    try {
        const response = await post(`${BASE_URL}/api/test-ai-connection`, config);
        if (response.success) {
            ui.showNotification(`Successfully connected to ${config.provider}!`, 'success');
            ui.updateConnectionStatus('ai', true);
        } else {
            throw new Error(response.message || 'AI connection test failed.');
        }
    } catch (error) {
        ui.showNotification(`AI Connection Error: ${error.message}`, 'error');
        ui.updateConnectionStatus('ai', false);
    }
}

export async function testBackendConnection() {
    try {
        const response = await fetch(`${BASE_URL}/api/test-connection`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider: 'google' })
        });
        if (!response.ok) throw new Error('Server responded with an error.');
        ui.showNotification('后端连接成功!', 'success');
    } catch (error) {
        ui.showNotification(`后端连接失败: ${error.message}`, 'error');
    }
}

export async function callAI(task, data) {
    const body = {
        provider: state.systemState.aiConfig.provider,
        model: state.systemState.aiConfig.model,
        task: task,
        data: data
    };
    const response = await post(`${state.BACKEND_URL}/api/call-ai`, body);
    return response.response;
}

export async function executePythonCode(code) {
    try {
        const response = await post(`${state.BACKEND_URL}/api/execute-python`, { code: code });
        return response;
    } catch (error) {
        console.error("Python execution failed:", error);
        return { success: false, error: error.message || String(error), output: '' };
    }
}

export async function generateLatexReport(requestBody) {
    const url = `${BASE_URL}/api/generate-latex-report`;
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
        });
        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(errorText || `API request failed: ${response.status}`);
        }
        // Expect a blob (zip file) as the response
        return await response.blob();
    } catch (error) {
        console.error("LaTeX report generation failed:", error);
        throw error;
    }
}

export async function stepModel(provider, model, problem, parameters, knowledgeBase) {
    const url = `${BASE_URL}/api/step/model`;
    const requestBody = { provider, model, problem, parameters, knowledge_base: knowledgeBase };
    return post(url, requestBody);
}

export async function stepGenerateScript(provider, model, modeling_result, parameters, knowledgeBase, revised_content = null) {
    const url = `${BASE_URL}/api/step/generate-script`;
    const requestBody = { provider, model, modeling_result, parameters, knowledge_base: knowledgeBase, revised_content: revised_content };
    return post(url, requestBody);
}

export async function stepExecute(script, parameters, data_filepath) {
    const url = `${BASE_URL}/api/step/execute`;
    const requestBody = { script, parameters, data_filepath };
    return post(url, requestBody);
}

export async function stepSynthesize(provider, model, history) {
    const url = `${BASE_URL}/api/step/synthesize`;
    const requestBody = { provider, model, history };
    return post(url, requestBody);
}

export async function uploadData(file) {
    const url = `${BASE_URL}/api/upload-data`;
    const formData = new FormData();
    formData.append('file', file);

    try {
        const response = await fetch(url, {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || `File upload failed: ${response.status}`);
        }
        return await response.json();
    } catch (error) {
        console.error("File upload failed:", error);
        throw error;
    }
}

export async function processKnowledge(file) {
    const url = `${BASE_URL}/api/knowledge/process`;
    const formData = new FormData();
    formData.append('file', file);

    try {
        const response = await fetch(url, {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || `Knowledge file processing failed: ${response.status}`);
        }
        return await response.json();
    } catch (error) {
        console.error("Knowledge file processing failed:", error);
        throw error;
    }
}

export async function uploadKnowledge(file) {
    const url = `${BASE_URL}/api/knowledge/upload`;
    const formData = new FormData();
    formData.append('file', file);

    try {
        const response = await fetch(url, {
            method: 'POST',
            body: formData
        });

        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(errorData.detail || `Knowledge file upload failed: ${response.status}`);
        }
        return await response.json();
    } catch (error) {
        console.error("Knowledge file upload failed:", error);
        throw error;
    }
}

export async function runOptimization(problem, parameters, solver, filePath, optimizationGoal) {
    const url = `${BASE_URL}/api/run-optimization`;
    const requestBody = {
        provider: state.systemState.aiConfig.provider,
        model: state.systemState.aiConfig.model,
        problem: problem,
        parameters: parameters,
        solver_preference: solver,
        file_path: filePath,
        optimization_goal: optimizationGoal
    };
    return post(url, requestBody);
}
