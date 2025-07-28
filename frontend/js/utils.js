// frontend/js/utils.js

export function markdownToHtml(text) {
    if (typeof text !== 'string') return '';
    // Use the globally available `marked` library, loaded from marked.min.js
    if (window.marked) {
        return window.marked.parse(text);
    }
    // Fallback to a very simple conversion if marked.js is not loaded
    console.warn("Marked.js library not found. Using basic markdown conversion.");
    return text
        .replace(/\*\*(.*)\*\*/gim, '<strong>$1<\/strong>')
        .replace(/\*(.*)\*/gim, '<em>$1<\/em>')
        .replace(/\n/g, '<br>');
}

export function extractPythonCode(responseText) {
    if (typeof responseText !== 'string') return '';
    const match = responseText.match(/```python\n([\s\S]*?)```/);
    return match ? match[1].trim() : responseText;
}
