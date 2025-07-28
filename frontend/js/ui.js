import * as state from './state.js';
import { markdownToHtml } from './utils.js';

export function initializeUI() {
    updateModelOptions();
    updateConnectionStatus();
    initializeCitationTooltips();
}

export function initializeCitationTooltips() {
    const resultsContainer = document.getElementById('results-container');
    let tooltip = null;

    resultsContainer.addEventListener('mouseover', (event) => {
        if (event.target.classList.contains('citation')) {
            const resultSection = event.target.closest('.result-section');
            if (!resultSection || !resultSection.dataset.citations) return;

            const citations = JSON.parse(resultSection.dataset.citations);
            const sourceIndex = parseInt(event.target.dataset.sourceIndex, 10);
            const citation = citations.find(c => c.id === sourceIndex);

            if (citation) {
                tooltip = document.createElement('div');
                tooltip.className = 'citation-tooltip';
                tooltip.innerHTML = `<strong>Source:</strong><p>${citation.text}</p>`;
                document.body.appendChild(tooltip);

                const rect = event.target.getBoundingClientRect();
                tooltip.style.left = `${rect.left}px`;
                tooltip.style.top = `${rect.bottom + 5}px`;
            }
        }
    });

    resultsContainer.addEventListener('mouseout', (event) => {
        if (event.target.classList.contains('citation') && tooltip) {
            tooltip.remove();
            tooltip = null;
        }
    });
}

export function updateModelOptions() {
    const provider = document.getElementById('api-provider').value;
    state.systemState.aiConfig.provider = provider; // This line is added
    const models = state.providerModels[provider] || [];
    const modelSelect = document.getElementById('model-version');
    modelSelect.innerHTML = models.map(m => `<option value="${m.value}">${m.text}</option>`).join('');
    if (models.length > 0) {
        state.systemState.aiConfig.model = models[0].value;
    }
}

export function updateConnectionStatus() {
    const statusIndicator = document.getElementById('ai-connection-status');
    if (state.systemState.aiConfig.isConnected) {
        statusIndicator.className = 'status-indicator status-connected';
    } else {
        statusIndicator.className = 'status-indicator status-disconnected';
    }
}

export function displayResult(title, content, type, imageB64 = null) {
    const resultsContainer = document.getElementById('results-container');
    const resultDiv = document.createElement('div');
    resultDiv.className = `result-section ${type}`;

    const htmlContent = markdownToHtml(content);
    let imageHtml = '';
    if (imageB64) {
        imageHtml = `<div class="result-image"><img src="data:image/png;base64,${imageB64}" alt="Generated Plot"></div>`;
    }

    resultDiv.innerHTML = `
        <div class="result-header">${title}</div>
        <div class="result-content">${htmlContent}</div>
        ${imageHtml}
    `;
    resultsContainer.prepend(resultDiv);
    resultDiv.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

export function updateStatusDisplay() {
    document.getElementById('current-iteration').textContent = state.systemState.verificationState.currentIteration;
    document.getElementById('consecutive-passes').textContent = state.systemState.verificationState.consecutivePasses;
    document.getElementById('total-errors').textContent = state.systemState.errorReports.length;
    const pySuccess = state.systemState.verificationState.pythonValidations - state.systemState.verificationState.pythonFailures;
    document.getElementById('python-validations').textContent = `${pySuccess}/${state.systemState.verificationState.pythonValidations}`;
}

export function updateErrorLogDisplay(errorReports) {
    const errorLogElement = document.getElementById('error-log-content');
    if (errorReports && errorReports.length > 0) {
        const formattedErrors = errorReports.map((report, index) =>
            `<strong>错误 #${index + 1}:</strong><br><pre>${report}</pre>`
        ).join('<hr>');
        errorLogElement.innerHTML = formattedErrors;
    } else {
        errorLogElement.textContent = '暂无错误';
    }
}

export function updateFailureReasonDisplay(reason) {
    const reasonContainer = document.getElementById('failure-reason-display');
    const reasonContent = document.getElementById('failure-reason-content');
    if (reason) {
        reasonContent.innerHTML = markdownToHtml(reason);
        reasonContainer.style.display = 'block';
    } else {
        reasonContainer.style.display = 'none';
    }
}

export function showNotification(message, type = 'info', duration = 5000) {
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;

    let content = '';
    if (typeof message === 'object' && message.message) {
        // Structured error object
        content = `
            <strong>${message.error_code || 'Error'}</strong>
            <p>${message.message}</p>
            ${message.suggestion ? `<p><em>Suggestion: ${message.suggestion}</em></p>` : ''}
        `;
    } else {
        // Simple string message
        content = `<span>${message}</span>`;
    }

    notification.innerHTML = content;
    document.body.appendChild(notification);

    // Add a close button
    const closeButton = document.createElement('button');
    closeButton.innerHTML = '&times;';
    closeButton.className = 'notification-close-btn';
    closeButton.onclick = () => {
        notification.classList.remove('show');
        setTimeout(() => {
            if (document.body.contains(notification)) {
                document.body.removeChild(notification);
            }
        }, 500);
    };
    notification.appendChild(closeButton);

    setTimeout(() => notification.classList.add('show'), 10);

    // Auto-hide after duration
    setTimeout(() => {
        if (document.body.contains(notification)) {
            notification.classList.remove('show');
            setTimeout(() => {
                if (document.body.contains(notification)) {
                    document.body.removeChild(notification);
                }
            }, 500);
        }
    }, duration);
}

export function updateMainStepStatus(stepNumber, status) {
    const stepElement = document.getElementById(`main-step-${stepNumber}`);
    if (stepElement) {
        stepElement.classList.remove('active', 'completed', 'failed');
        if (status) stepElement.classList.add(status);
    }
}

export function createApprovalButtons(currentStep) {
    const buttonContainer = document.createElement('div');
    buttonContainer.className = 'approval-buttons';

    const approveButton = document.createElement('button');
    approveButton.className = 'approve-btn';
    approveButton.textContent = 'Approve & Continue';
    approveButton.dataset.nextStep = state.workflow.getNextStep(currentStep);

    const reviseButton = document.createElement('button');
    reviseButton.className = 'revise-btn';
    reviseButton.textContent = 'Request Revision';

    buttonContainer.appendChild(reviseButton);
    buttonContainer.appendChild(approveButton);

    return buttonContainer;
}

export function updateStepVisualization(currentStep) {
    const steps = document.querySelectorAll('.verification-step');
    steps.forEach(step => {
        step.classList.remove('active', 'completed');
    });

    const stepOrder = state.workflow.stepOrder;
    const currentIndex = stepOrder.indexOf(currentStep);

    for (let i = 0; i < currentIndex; i++) {
        document.getElementById(stepOrder[i]).classList.add('completed');
    }

    const currentStepElement = document.getElementById(currentStep);
    if (currentStepElement) {
        currentStepElement.classList.add('active');
    }
}

export function renderKnowledgeFiles() {
    const fileList = document.getElementById('knowledge-file-list');
    fileList.innerHTML = '';
    state.knowledge.files.forEach(file => {
        const fileItem = document.createElement('li');
        fileItem.textContent = file.filename;
        fileList.appendChild(fileItem);
    });
}

export function addCopyButtonsToCodeBlocks(container) {
    const codeBlocks = container.querySelectorAll('pre');
    codeBlocks.forEach(block => {
        const copyButton = document.createElement('button');
        copyButton.className = 'copy-btn';
        copyButton.textContent = 'Copy';
        copyButton.addEventListener('click', () => {
            const code = block.querySelector('code') ? block.querySelector('code').innerText : block.innerText;
            navigator.clipboard.writeText(code).then(() => {
                copyButton.textContent = 'Copied!';
                setTimeout(() => {
                    copyButton.textContent = 'Copy';
                }, 2000);
            }).catch(err => {
                console.error('Failed to copy text: ', err);
            });
        });
        block.appendChild(copyButton);
    });
}

export function activateTab(tabButton) {
    if (!tabButton) return;

    // Deactivate all tabs and panels first
    document.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach(panel => panel.classList.remove('active'));

    // Activate the clicked tab and its corresponding panel
    tabButton.classList.add('active');
    const targetPanelId = tabButton.dataset.tabTarget;
    const targetPanel = document.querySelector(targetPanelId);
    if (targetPanel) {
        targetPanel.classList.add('active');
    }
}

export function displayStepResult(step, result) {
    const tabList = document.getElementById('tab-list');
    const contentContainer = document.getElementById('tab-content-container');
    
    // --- Check if tab already exists, if so, remove it to redraw ---
    const existingTab = document.querySelector(`[data-tab-target="#panel-${step}"]`);
    if (existingTab) existingTab.remove();
    const existingPanel = document.getElementById(`panel-${step}`);
    if (existingPanel) existingPanel.remove();

    // --- Create Tab Button ---
    const tabButton = document.createElement('li');
    tabButton.className = 'tab-button';
    tabButton.dataset.tabTarget = `#panel-${step}`;
    const stepTitles = {
        'step-model': '1. Model',
        'step-generate-script': '2. Script',
        'step-execute': '3. Execute',
        'step-synthesize': '4. Synthesize'
    };
    tabButton.textContent = stepTitles[step] || 'Result';
    tabList.appendChild(tabButton);

    // --- Create Tab Panel ---
    const tabPanel = document.createElement('div');
    tabPanel.className = 'tab-panel';
    tabPanel.id = `panel-${step}`;

    let contentHtml = '';
    // ... (rest of the rendering logic is the same as our robust version)
    if (!result) {
        console.error("displayStepResult called with null or undefined result for step:", step);
        return;
    }
    const computationalResult = result.computational_result;
    const aiReview = result.ai_review;
    const synthesisReport = result.synthesis_report;

    if (step === 'step-generate-script') {
        if (typeof computationalResult === 'string') {
            const codeMatch = computationalResult.match(/```(?:python\n)?[\s\S]*?```/);
            const code = (codeMatch && codeMatch[1]) ? codeMatch[1].trim() : computationalResult;
            contentHtml += `<div class="result-part"><h4>Computational Result:</h4><pre><code class="language-python result-content-editable">${code}</code></pre></div>`;
        } else if (computationalResult) {
            contentHtml += `<div class="result-part"><h4>Computational Result:</h4><pre><code>${JSON.stringify(computationalResult, null, 2)}</code></pre></div>`;
        }
    } else if (step === 'step-execute') {
        if (typeof computationalResult === 'object' && computationalResult !== null) {
            contentHtml += `<h4>Computational Result:</h4>`;
            if (computationalResult.output) {
                contentHtml += `<div class="result-part"><h5>Output:</h5><pre><code>${computationalResult.output}</code></pre></div>`;
            }
            if (computationalResult.image) {
                contentHtml += `<div class="result-part"><h5>Generated Plot:</h5><img src="data:image/png;base64,${computationalResult.image}" alt="Generated Plot" class="result-image"></div>`;
            }
        } else if (computationalResult) {
             contentHtml += `<div class="result-part"><h4>Computational Result:</h4><pre><code>${String(computationalResult)}</code></pre></div>`;
        }
    } else if (synthesisReport) {
        contentHtml += `<div class="result-part synthesis-report"><h4>Synthesis Report:</h4><div class="result-content">${markdownToHtml(synthesisReport)}</div></div>`;
        // Also render the image if it exists in the synthesis response
        if (result.image) {
            contentHtml += `<div class="result-part"><h5>Generated Plot:</h5><img src="data:image/png;base64,${result.image}" alt="Generated Plot" class="result-image"></div>`;
        }
    } else {
         if (computationalResult) {
            contentHtml += `<div class="result-part"><h4>Computational Result:</h4><div class="result-content-editable">${markdownToHtml(String(computationalResult))}</div></div>`;
        }
    }

    // --- AI Review (Common to most steps) ---
    if (aiReview) {
        contentHtml += `<div class="result-part ai-review"><h4>AI Review:</h4><details><summary>View AI Review</summary><div class="result-content">${markdownToHtml(aiReview)}</div></details></div>`;
    }

    // --- Citations (Common to most steps) ---
    if (result.citations && result.citations.length > 0) {
        tabPanel.dataset.citations = JSON.stringify(result.citations);
    }

    tabPanel.innerHTML = contentHtml;
    addCopyButtonsToCodeBlocks(tabPanel);

    // Add approval buttons if there is a next step
    const nextStep = state.workflow.getNextStep(step);
    if (nextStep) {
        const buttons = createApprovalButtons(step);
        tabPanel.appendChild(buttons);
    }
    
    contentContainer.appendChild(tabPanel);

    // --- Activate the new tab ---
    activateTab(tabButton);

    // If Prism.js is available, highlight the new code blocks
    if (window.Prism) {
        Prism.highlightAllUnder(tabPanel);
    }
}
