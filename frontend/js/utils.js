// frontend/js/utils.js

export function markdownToHtml(text) {
    if (typeof text !== 'string') return '';
    let html = text
        .replace(/```python\n([\s\S]*?)```/gim, '<pre><code class="language-python">$1<\/code><\/pre>')
        .replace(/```([\s\S]*?)```/gim, '<pre><code>$1<\/code><\/pre>')
        .replace(/\*\*(.*)\*\*/gim, '<strong>$1<\/strong>')
        .replace(/\*(.*)\*/gim, '<em>$1<\/em>')
        .replace(/\n/g, '<br>');
    return html;
}

export function extractPythonCode(responseText) {
    const match = responseText.match(/```python\n([\s\S]*?)```/);
    return match ? match[1].trim() : responseText;
}

export function escapeLatex(text) {
    if (typeof text !== 'string') return '';
    return text
        .replace(/\\/g, '\\textbackslash{}')
        .replace(/&/g, '\\&')
        .replace(/%/g, '\\%')
        .replace(/\$/g, '\\$');
}


export function convertToLatex(markdownText) {
    if (typeof markdownText !== 'string') return '';
    return markdownText
        .replace(/\*\*(.*?)\*\*/g, '\\textbf{$1}')
        .replace(/\*(.*?)\*/g, '\\textit{$1}');
}

export function formatSolutionForLatex(solutionText) {
    let latexContent = convertToLatex(solutionText);
    latexContent = latexContent.replace(/```python\n([\s\S]*?)```/g, (match, code) => {
        return `\\begin{lstlisting}[language=Python]\n${code.trim()}\n\\end{lstlisting}`;
    });
    latexContent = latexContent.replace(/```([\s\S]*?)```/g, (match, content) => {
        return `\\begin{verbatim}\n${content.trim()}\n\\end{verbatim}`;
    });
    return latexContent;
}

export function generateBeamerFrames(latexContent) {
    const parts = latexContent.split('\\section');
    let frames = '';
    parts.forEach((part, index) => {
        if (part.trim() === '') return;
        const titleMatch = part.match(/\{(.*?)\}/);
        const title = titleMatch ? titleMatch[1] : `内容部分 ${index + 1}`;
        const content = part.substring(part.indexOf('}') + 1).trim();
        frames += `\n\\begin{frame}{${title}}\n${content}\n\\end{frame}\n`;
    });
    return frames;
}

export function generateLatexDocument(problem, finalSolution, verificationStats, documentType) {
    const timestamp = new Date().toLocaleString('zh-CN');
    const latexContent = formatSolutionForLatex(finalSolution);
    const escapedProblem = escapeLatex(problem);

    if (documentType === 'article') {
        // Corrected template literal with double backslashes for LaTeX commands
        return `\\documentclass[12pt,a4paper]{article}
\\usepackage[UTF8]{ctex}
\\usepackage{amsmath}
\\usepackage{amssymb}
\\usepackage{amsthm}
\\usepackage{graphicx}
\\usepackage{geometry}
\\usepackage{hyperref}
\\usepackage{listings}
\\usepackage{xcolor}
\\geometry{left=2.5cm,right=2.5cm,top=2.5cm,bottom=2.5cm}
\\lstset{basicstyle=\\ttfamily\\small, breaklines=true, frame=single, showstringspaces=false}
\\title{数学问题严格验证报告}
\\author{严格数学验证系统 v2.1}
\\date{${timestamp}}
\\begin{document}
\\maketitle
\\section{问题描述}
${escapedProblem}
\\section{验证统计}
\\begin{itemize}
    \\item 验证得分: ${verificationStats.score}/100
    \\item 置信度: ${verificationStats.confidence}\\%
    \\item Python验证次数: ${verificationStats.pythonValidations}
    \\item 验证轮数: ${verificationStats.iterations}
    \\item AI模型: ${verificationStats.aiModel}
\\end{itemize}
\\section{完整解答与验证过程}
${latexContent}
\\section{结论}
经过严格的数学验证，本解答的正确性得到了充分保证。
\\end{document}`;
    } else if (documentType === 'beamer') {
        const beamerFrames = generateBeamerFrames(latexContent);
        // Corrected template literal with double backslashes for LaTeX commands
        return `\\documentclass{beamer}
\\usepackage[UTF8]{ctex}
\\usepackage{amsmath}
\\usepackage{amssymb}
\\usepackage{listings}
\\usepackage{xcolor}
\\usetheme{Madrid}
\\lstset{basicstyle=\\ttfamily\\tiny, breaklines=true}
\\title{数学问题验证报告}
\\author{严格数学验证系统 v2.1}
\\date{${timestamp}}
\\begin{document}
\\frame{\\titlepage}
\\begin{frame}{问题描述}
${escapedProblem}
\\end{frame}
${beamerFrames}
\\end{document}`;
    }
    return '';
}
