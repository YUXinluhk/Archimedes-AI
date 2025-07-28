import * as state from './state.js';
import * as ui from './ui.js';
import * as api from './api.js';
import * as parameters from './parameters.js';
import * as verification from './verification.js';

export function initializeEventListeners() {
    document.getElementById('solve-button').addEventListener('click', startWorkflow);
    document.getElementById('results-container').addEventListener('click', handleResultActions);
    document.getElementById('history-list').addEventListener('click', switchSession);
    document.getElementById('add-parameter-btn').addEventListener('click', () => {
        parameters.addParameterRow();
    });
    document.getElementById('knowledge-upload').addEventListener('change', handleKnowledgeUpload);

    // Advanced Settings Handlers
    document.getElementById('api-provider').addEventListener('change', (e) => {
        state.systemState.aiConfig.provider = e.target.value;
        ui.updateModelOptions();
    });
    document.getElementById('model-version').addEventListener('change', (e) => {
        state.systemState.aiConfig.model = e.target.value;
    });
    document.getElementById('max-iterations').addEventListener('change', (e) => {
        state.systemState.verificationState.maxIterations = parseInt(e.target.value, 10);
    });
    document.getElementById('consecutive-passes-config').addEventListener('change', (e) => {
        state.systemState.verificationState.requiredPasses = parseInt(e.target.value, 10);
    });
    document.getElementById('test-ai-btn').addEventListener('click', api.testAIConnection);
    document.getElementById('test-connection-btn').addEventListener('click', api.testBackendConnection);
}

function setLoading(isLoading) {
    const loadingOverlay = document.getElementById('loading-overlay');
    const solveButton = document.getElementById('solve-button');
    loadingOverlay.style.display = isLoading ? 'flex' : 'none';
    solveButton.disabled = isLoading;
}

async function startWorkflow() {
    const problem = document.getElementById('problem-input').value;
    if (!problem) {
        ui.showNotification('Please enter a problem description.', 'error');
        return;
    }

    setLoading(true);
    createNewSession(problem);
    ui.renderHistory();

    ui.showNotification('Starting workflow...', 'info');
    document.getElementById('results-container').innerHTML = '';

    const params = parameters.getParameters();
    const provider = state.systemState.aiConfig.provider;
    const model = state.systemState.aiConfig.model;
    const knowledgeBase = getKnowledgeBaseContent();

    try {
        const result = await api.stepModel(provider, model, problem, params, knowledgeBase);
        state.workflow.history['step-model'] = result;
        ui.displayStepResult('step-model', result);
    } catch (error) {
        const errorMessage = error.isAppError ? error.errorData : `Error in modeling step: ${error.message}`;
        ui.showNotification(errorMessage, 'error');
    } finally {
        setLoading(false);
    }
}

async function handleResultActions(event) {
    const approveBtn = event.target.closest('.approve-btn');
    const reviseBtn = event.target.closest('.revise-btn');

    if (approveBtn) {
        const nextStep = approveBtn.dataset.nextStep;
        if (nextStep) {
            approveBtn.disabled = true;
            approveBtn.textContent = 'Processing...';
            setLoading(true);
            try {
                await proceedToNextStep(nextStep);
            } finally {
                setLoading(false);
                const newBtn = document.querySelector(`[data-next-step="${nextStep}"]`);
                if(newBtn) {
                   newBtn.disabled = false;
                   newBtn.textContent = 'Approve & Continue';
                }
            }
        }
    } else if (reviseBtn) {
        const resultSection = event.target.closest('.result-section');
        const contentElement = resultSection.querySelector('.result-content-editable');
        const buttonContainer = resultSection.querySelector('.approval-buttons');
        const step = resultSection.id.replace('result-', '');

        if (contentElement && buttonContainer) {
            contentElement.setAttribute('contenteditable', 'true');
            contentElement.style.backgroundColor = '#f0f0f0';
            contentElement.focus();

            buttonContainer.innerHTML = '<button class="resubmit-btn">Resubmit Revision</button>';

            buttonContainer.querySelector('.resubmit-btn').addEventListener('click', async () => {
                const revisedContent = contentElement.innerText;
                contentElement.setAttribute('contenteditable', 'false');
                contentElement.style.backgroundColor = '';
                buttonContainer.innerHTML = 'Re-processing...';

                try {
                    await resubmitStep(step, revisedContent);
                } catch (error) {
                    const errorMessage = error.isAppError ? error.errorData : `Error resubmitting step: ${error.message}`;
                    ui.showNotification(errorMessage, 'error');
                    const buttons = ui.createApprovalButtons(step);
                    buttonContainer.innerHTML = '';
                    buttonContainer.appendChild(buttons);
                }
            });
        }
    }
}

async function resubmitStep(step, revisedContent) {
    ui.showNotification(`Resubmitting ${step} with revisions...`, 'info');
    setLoading(true);

    const provider = state.systemState.aiConfig.provider;
    const model = state.systemState.aiConfig.model;
    const params = parameters.getParameters();
    const knowledgeBase = getKnowledgeBaseContent();
    const history = state.workflow.history;

    try {
        let result;
        if (step === 'step-model') {
            result = await api.stepModel(provider, model, revisedContent, params, knowledgeBase);
        } else if (step === 'step-generate-script') {
            const modelingResult = history['step-model'].computational_result;
            result = await api.stepGenerateScript(provider, model, modelingResult, params, knowledgeBase, revisedContent);
        }

        state.workflow.history[step] = result;

        const oldResultDiv = document.getElementById(`result-${step}`);
        if(oldResultDiv) oldResultDiv.remove();

        ui.displayStepResult(step, result);
        updateActiveSession();
    } finally {
        setLoading(false);
    }
}

async function proceedToNextStep(step) {
    ui.showNotification(`Proceeding to ${step}...`, 'info');
    state.workflow.currentStep = step;
    ui.updateStepVisualization(step);

    const provider = state.systemState.aiConfig.provider;
    const model = state.systemState.aiConfig.model;
    const history = state.workflow.history;
    const knowledgeBase = getKnowledgeBaseContent();

    try {
        let result;
        if (step === 'step-generate-script') {
            const modelingResult = history['step-model'].computational_result;
            const params = parameters.getParameters();
            result = await api.stepGenerateScript(provider, model, modelingResult, params, knowledgeBase);
        } else if (step === 'step-execute') {
            const script = history['step-generate-script'].computational_result;
            const params = parameters.getParameters();
            const csvUpload = document.getElementById('csv-upload');
            const file = csvUpload.files[0];
            let filePath = null;
            if (file) {
                const uploadResult = await api.uploadData(file);
                filePath = uploadResult.filepath;
            }
            result = await api.stepExecute(script, params, filePath);
        } else if (step === 'step-synthesize') {
            result = await api.stepSynthesize(provider, model, history, knowledgeBase);
        }

        state.workflow.history[step] = result;
        ui.displayStepResult(step, result);
        updateActiveSession();

    } catch (error) {
        const errorMessage = error.isAppError ? error.errorData : `Error in ${step}: ${error.message}`;
        ui.showNotification(errorMessage, 'error');
    }
}

function saveStateToLocalStorage() {
    try {
        const stateToSave = {
            sessions: state.sessions,
            activeSessionId: state.activeSessionId
        };
        localStorage.setItem('phoenix-session', JSON.stringify(stateToSave));
    } catch (e) {
        console.error("Failed to save state to localStorage", e);
        ui.showNotification("Could not save session. Your browser might be out of space.", "error");
    }
}

function createNewSession(problem) {
    const sessionId = Date.now().toString();
    const sessionName = problem.substring(0, 20) + '...';
    const newSession = {
        id: sessionId,
        name: sessionName,
        workflowState: { ...state.workflow },
        knowledge: { ...state.knowledge }
    };
    state.setSessions([...state.sessions, newSession]);
    state.setActiveSessionId(sessionId);
    
    state.workflow.history = {};
    state.workflow.currentStep = 'step-model';
    state.knowledge.files = [];
    saveStateToLocalStorage();
}

function updateActiveSession() {
    const activeSession = state.sessions.find(s => s.id === state.activeSessionId);
    if (activeSession) {
        activeSession.workflowState = { ...state.workflow };
        activeSession.knowledge = { ...state.knowledge };
        saveStateToLocalStorage();
    }
}

function switchSession(event) {
    if (event.target.classList.contains('history-item')) {
        const sessionId = event.target.dataset.sessionId;
        if (sessionId !== state.activeSessionId) {
            updateActiveSession(); 
            const selectedSession = state.sessions.find(s => s.id === sessionId);
            if (selectedSession) {
                state.setActiveSessionId(sessionId);
                state.workflow = { ...selectedSession.workflowState };
                state.knowledge = { ...selectedSession.knowledge };
                ui.renderHistory();
                ui.renderKnowledgeFiles();
                redisplayWorkflow();
                saveStateToLocalStorage();
            }
        }
    }
}

export function redisplayWorkflow() {
    const resultsContainer = document.getElementById('results-container');
    resultsContainer.innerHTML = '';
    const history = state.workflow.history;
    for (const step in history) {
        ui.displayStepResult(step, history[step]);
    }
    ui.updateStepVisualization(state.workflow.currentStep);
}

async function handleKnowledgeUpload(event) {
    const files = event.target.files;
    if (!files.length) return;

    for (const file of files) {
        try {
            const result = await api.processKnowledge(file);
            ui.showNotification(`Successfully processed ${result.filename}.`, 'success');
            state.knowledge.files.push({
                filename: file.name,
                content: null
            });
            ui.renderKnowledgeFiles();
        } catch (error) {
            ui.showNotification(`Error processing ${file.name}: ${error.message}`, 'error');
        }
    }
}

function getKnowledgeBaseContent() {
    let content = '';
    for (const file of state.knowledge.files) {
        content += `--- ${file.filename} ---\n${file.content}\n\n`;
    }
    return content;
}
