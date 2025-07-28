# 项目：阿基米德 (Archimedes) - 前后端API通信文档

本文档详细定义了前端（`frontend/js/*.js`）与后端（`backend/main.py`）之间的REST API接口。

## 1. 通用数据结构

### 1.1. 错误响应体

当API调用失败时，后端会返回一个标准的错误JSON对象。

```json
{
  "error_code": "string",  // 例如: "PYTHON_EXECUTION_ERROR"
  "message": "string",     // 对错误的描述
  "suggestion": "string"   // 给用户的建议
}
```

## 2. API端点详解

---

### 2.1. 测试AI连接

-   **Endpoint**: `POST /api/test-ai-connection`
-   **用途**: 检查后端是否能成功调用指定的AI供应商（如Google, OpenAI）。
-   **前端调用**: `testAIConnection(provider, model)` in `api.js`
-   **请求体 (Request Body)**:
    ```json
    {
      "provider": "string", // "google", "openai", "deepseek"
      "model": "string"     // 模型名称, e.g., "gemini-1.5-flash"
    }
    ```
-   **成功响应 (Success Response)**:
    ```json
    {
      "success": true,
      "message": "Successfully connected to [provider] and received a response."
    }
    ```

---

### 2.2. 知识库文件处理

-   **Endpoint**: `POST /api/knowledge/process`
-   **用途**: 上传一个文本文件（如`.txt`, `.md`），后端会将其处理并加入到知识库中。
-   **前端调用**: `uploadKnowledgeFile(file)` in `fileHandlers.js` (通过 `api.js` 的 `postFile` 调用)
-   **请求体 (Request Body)**: `FormData`，包含一个名为 `file` 的文件对象。
-   **成功响应 (Success Response)**:
    ```json
    {
      "status": "success",
      "filename": "string",
      "chunks_added": "integer"
    }
    ```

---

### 2.3. 工作流步骤 1: 建模 (Model)

-   **Endpoint**: `POST /api/step/model`
-   **用途**: 接收用户的问题和参数，调用AI生成初步的计算模型和AI自身的审查意见。
-   **前端调用**: `stepModel(provider, model, problem, parameters)` in `api.js`
-   **请求体 (Request Body)**:
    ```json
    {
      "provider": "string",
      "model": "string",
      "problem": "string",    // 用户输入的问题描述
      "parameters": {}        // 用户定义的参数, e.g., {"stiffness": 100}
    }
    ```
-   **成功响应 (Success Response)**:
    ```json
    {
      "computational_result": "string", // AI生成的计算模型文本
      "ai_review": "string",            // AI对模型的审查意见
      "citations": [                    // 引用的知识库来源
        { "id": "integer", "text": "string" }
      ]
    }
    ```

---

### 2.4. 工作流步骤 2: 生成脚本 (Generate Script)

-   **Endpoint**: `POST /api/step/generate-script`
-   **用途**: 基于上一步的建模结果（或用户修改后的版本），生成可执行的仿真脚本。
-   **前端调用**: `stepGenerateScript(provider, model, modeling_result, parameters, revised_content)` in `api.js`
-   **请求体 (Request Body)**:
    ```json
    {
      "provider": "string",
      "model": "string",
      "modeling_result": "string", // 上一步产出的模型
      "parameters": {},
      "revised_content": "string | null" // 如果用户修改了模型，则传入修改后的内容
    }
    ```
-   **成功响应 (Success Response)**:
    ```json
    {
      "computational_result": "string", // AI生成的Python/Abaqus等脚本
      "ai_review": "string",            // AI对脚本的审查意见
      "citations": []                   // 引用信息
    }
    ```

---

### 2.5. 工作流步骤 3: 执行 (Execute)

-   **Endpoint**: `POST /api/step/execute`
-   **用途**: 执行上一步生成的脚本，并返回执行结果。
-   **前端调用**: `stepExecute(script, parameters)` in `api.js`
-   **请求体 (Request Body)**:
    ```json
    {
      "script": "string",   // 待执行的脚本
      "parameters": {}      // 脚本执行时需要的参数
    }
    ```
-   **成功响应 (Success Response)**:
    ```json
    {
      "computational_result": {
        "output": "string",       // 脚本的标准输出
        "image": "string | null"  // Base64编码的PNG图片，如果没有则为null
      },
      "ai_review": "string"       // AI对执行结果的初步分析（占位）
    }
    ```

---

### 2.6. 工作流步骤 4: 综合 (Synthesize)

-   **Endpoint**: `POST /api/step/synthesize`
-   **用途**: 将整个工作流的历史记录发送给AI，生成最终的总结性报告。
-   **前端调用**: `stepSynthesize(provider, model, history)` in `api.js`
-   **请求体 (Request Body)**:
    ```json
    {
      "provider": "string",
      "model": "string",
      "history": {} // 一个包含所有步骤输入输出的复杂对象
    }
    ```
-   **成功响应 (Success Response)**:
    ```json
    {
      "synthesis_report": "string", // AI生成的最终报告
      "citations": []               // 引用信息
    }
    ```
---

## 3. 前后端通信审查结论与待办事项 (v2025.07.28)

以下是基于当前代码库的审查发现的功能差距点。

### 3.1. [功能差距] 前端未渲染后端返回的“引用”信息

-   **问题描述**: 后端的RAG（检索增强生成）功能会返回AI回答所依据的知识库来源，但在前端界面上完全没有体现。
-   **后端能力**: `/api/step/model`, `/api/step/generate-script`, `/api/step/synthesize` 三个端点均会返回一个 `citations` 数组，其中包含了引用的来源ID和文本。后端同时也会返回一个处理过的文本，其中用 `[source]` 标记了引用的位置。
-   **前端现状**: `ui.js` 在 `displayStepResult` 函数中虽然接收了 `citations` 数组并将其存入元素的 `dataset`，但并未进一步处理，也没有将文本中的 `[source]` 标记替换为用户可见的、可交互的引用链接。
-   **影响**: 用户无法追溯AI生成内容的来源，RAG功能对用户无效。
-   **修复建议 (TODO)**:
    1.  修改 `ui.js` 中的 `displayStepResult` 函数。
    2.  在显示 `ai_review` 或 `synthesis_report` 等内容时，解析后端返回的文本。
    3.  根据 `citations` 数组，将文本中的 `[source]` 标记动态替换为类似 `<span class="citation" data-source-index="1">1</span>` 的HTML元素。
    4.  确保 `initializeCitationTooltips` 函数能为这些动态生成的 `<span>` 元素正确绑定鼠标悬浮事件，以显示来源文本。

### 3.2. [功能差距] 上传的数据文件路径未传递给“执行”步骤

-   **问题描述**: 用户可以上传数据文件（如CSV），但这个文件在后续的“执行”步骤中无法被使用，因为文件路径信息没有被正确地传递。
-   **后端能力**: `/api/step/execute` 接口可以接收一个可选的 `data_filepath` 参数，以便在执行Python脚本时，脚本能访问到这个文件。`/api/upload-data` 接口用于上传文件并返回其在服务器上的临时路径。
-   **前端现状**: `handlers.js` 中虽然有上传文件的逻辑，但获取到的 `filepath` 是一个局部变量，没有存储在当前会话的全局状态中。因此，当工作流进展到执行步骤时，该文件路径信息已经丢失。
-   **影响**: 无法执行任何依赖外部数据文件的仿真脚本，极大限制了工具的实用性。
-   **修复建议 (TODO)**:
    1.  在 `frontend/js/state.js` 的工作流状态对象中，增加一个新字段，如 `uploadedDataPath: null`。
    2.  在 `handlers.js` 的文件上传逻辑中，当 `api.uploadData` 成功返回路径后，将该路径保存到状态中：`state.workflow.uploadedDataPath = result.filepath`。
    3.  在 `handlers.js` 的 `proceedToNextStep` 函数中，当准备调用 `api.stepExecute` 时，从 `state.workflow.uploadedDataPath` 读取路径，并将其作为 `data_filepath` 参数传入请求体。