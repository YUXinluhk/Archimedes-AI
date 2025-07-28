import os
import requests
import traceback
import configparser
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Response, BackgroundTasks, Request
from fastapi.responses import JSONResponse
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import Dict, Any, List, Optional
import io
import base64
import json
from contextlib import redirect_stdout, redirect_stderr
import tempfile
import shutil
import subprocess
import zipfile
from fastapi.responses import StreamingResponse

# Third-party libraries
import numpy as np
import sympy as sp
import scipy
import matplotlib.pyplot as plt
import google.generativeai as genai

# --- Error Handling ---
class AppError(Exception):
    def __init__(self, error_code: str, message: str, suggestion: str = "No suggestion provided."):
        self.error_code = error_code
        self.message = message
        self.suggestion = suggestion
        super().__init__(self.message)

# Define specific error codes
class ErrorCodes:
    AI_API_TIMEOUT = "AI_API_TIMEOUT"
    AI_API_ERROR = "AI_API_ERROR"
    FILE_NOT_FOUND = "FILE_NOT_FOUND"
    PYTHON_EXECUTION_ERROR = "PYTHON_EXECUTION_ERROR"
    INVALID_INPUT = "INVALID_INPUT"
    UNKNOWN_ERROR = "UNKNOWN_ERROR"

# --- Config Parser Setup ---
config = configparser.ConfigParser()
config.read('backend/config.ini')

# Get the absolute path of the directory where this script is located
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

# --- FastAPI and CORS Setup ---
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

@app.exception_handler(AppError)
async def app_exception_handler(request: Request, exc: AppError):
    return JSONResponse(
        status_code=400, # Using 400 for client errors, can be adjusted
        content={
            "error_code": exc.error_code,
            "message": exc.message,
            "suggestion": exc.suggestion,
        },
    )

@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={
            "error_code": ErrorCodes.UNKNOWN_ERROR,
            "message": "An unexpected server error occurred.",
            "suggestion": "Please contact support or try again later.",
            "detail": str(exc) # Optional: for debugging
        },
    )

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:8080", "http://127.0.0.1:8080"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- Environment and API Key Loading ---
load_dotenv()
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
DEEPSEEK_API_KEY = os.getenv("DEEPSEEK_API_KEY")
TEXLIVE_PATH = r"D:\texlive\2025\bin\windows\pdflatex.exe"

# Configure the Google Generative AI client
if GEMINI_API_KEY:
    try:
        genai.configure(api_key=GEMINI_API_KEY)
    except Exception as e:
        print(f"Warning: Failed to configure Google GenAI client: {e}")


import re

# --- Pydantic Models ---
class AIRequest(BaseModel):
    provider: str
    model: str
    task: str
    data: Dict[str, Any]
    parameters: Optional[Dict[str, Any]] = None

class ExecuteRequest(BaseModel):
    code: str

class ConnectionTestRequest(BaseModel):
    provider: str

class AITestRequest(BaseModel):
    provider: str
    model: str
    
class IterationData(BaseModel):
    iteration_number: int
    solution_attempt: Optional[str] = None
    theoretical_report: Optional[str] = None
    python_code: Optional[str] = None
    python_output: Optional[str] = None
    python_error: Optional[str] = None
    image_text: Optional[str] = None # New field for the image description

class LatexReportRequest(BaseModel):
    problem: str
    final_status: str
    iteration_history: List[IterationData]
    provider: str
    model: str



# --- Prompt Loading ---
def load_prompt(filename: str, data: Dict[str, Any], base_folder: str = "prompts") -> str:
    try:
        filepath = os.path.join(BASE_DIR, base_folder, filename)
        with open(filepath, "r", encoding="utf-8") as f:
            prompt_template = f.read()
        
        # Use safe substitution to avoid errors from placeholders in the data
        result = prompt_template
        for key, value in data.items():
            result = result.replace(f"{{{key}}}", str(value))
        return result
    except FileNotFoundError:
        raise AppError(
            error_code=ErrorCodes.FILE_NOT_FOUND,
            message=f"Prompt file not found: {filename}",
            suggestion="Please check that the prompt files exist in the correct directory."
        )
    except KeyError as e:
        raise AppError(
            error_code=ErrorCodes.INVALID_INPUT,
            message=f"Missing data for prompt placeholder: {e}",
            suggestion="Ensure all required data fields are provided for the prompt."
        )


# --- AI Call Handlers ---
async def call_ai_provider(provider: str, model: str, prompt: str) -> str:
    if provider == "google":
        return await call_gemini_api(model, prompt)
    elif provider == "openai":
        return await call_openai_api(model, prompt)
    elif provider == "deepseek":
        return await call_deepseek_api(model, prompt)
    else:
        raise HTTPException(status_code=400, detail="Invalid AI provider.")

async def call_gemini_api(model: str, prompt: str) -> str:
    try:
        model_instance = genai.GenerativeModel(model)
        response = await model_instance.generate_content_async(prompt)
        if response.parts:
            return "".join(part.text for part in response.parts)
        else:
            raise AppError(
                error_code=ErrorCodes.AI_API_ERROR,
                message="The AI model did not provide a valid response.",
                suggestion="The model's response was empty. This might be a temporary issue. Please try again."
            )
    except requests.exceptions.Timeout:
        raise AppError(
            error_code=ErrorCodes.AI_API_TIMEOUT,
            message="Google GenAI API request timed out.",
            suggestion="The request took too long to complete. Check your network connection or try again later."
        )
    except Exception as e:
        raise AppError(
            error_code=ErrorCodes.AI_API_ERROR,
            message=f"Google GenAI Error: {str(e)}",
            suggestion="An unexpected error occurred with the Google GenAI API. Check API keys and service status."
        )

async def call_openai_api(model: str, prompt: str) -> str:
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {OPENAI_API_KEY}"}
    json_payload = {"model": model, "messages": [{"role": "user", "content": prompt}]}
    try:
        response = requests.post("https://api.openai.com/v1/chat/completions", headers=headers, json=json_payload, timeout=120)
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"]
    except requests.exceptions.Timeout:
        raise AppError(
            error_code=ErrorCodes.AI_API_TIMEOUT,
            message="OpenAI API request timed out.",
            suggestion="The request took too long to complete. Check your network connection or try again later."
        )
    except requests.exceptions.RequestException as e:
        raise AppError(
            error_code=ErrorCodes.AI_API_ERROR,
            message=f"OpenAI API Error: {str(e)}",
            suggestion="An error occurred with the OpenAI API. Check your API key, model name, and network status."
        )

async def call_deepseek_api(model: str, prompt: str) -> str:
    headers = {"Content-Type": "application/json", "Authorization": f"Bearer {DEEPSEEK_API_KEY}"}
    json_payload = {"model": model, "messages": [{"role": "user", "content": prompt}]}
    try:
        response = requests.post("https://api.deepseek.com/v1/chat/completions", headers=headers, json=json_payload, timeout=120)
        response.raise_for_status()
        return response.json()["choices"][0]["message"]["content"]
    except requests.exceptions.Timeout:
        raise AppError(
            error_code=ErrorCodes.AI_API_TIMEOUT,
            message="DeepSeek API request timed out.",
            suggestion="The request took too long to complete. Check your network connection or try again later."
        )
    except requests.exceptions.RequestException as e:
        raise AppError(
            error_code=ErrorCodes.AI_API_ERROR,
            message=f"DeepSeek API Error: {str(e)}",
            suggestion="An error occurred with the DeepSeek API. Check your API key, model name, and network status."
        )


# --- API Endpoints ---
class AITestRequest(BaseModel):
    provider: str
    model: str

@app.post("/api/test-ai-connection")
async def test_ai_connection(request: AITestRequest):
    try:
        # A simple prompt to test the AI model
        test_prompt = "Hello, can you hear me?"
        response = await call_ai_provider(request.provider, request.model, test_prompt)
        if response:
            return {"success": True, "message": f"Successfully connected to {request.provider} and received a response."}
        else:
            raise AppError(
                error_code=ErrorCodes.AI_API_ERROR,
                message="AI provider returned an empty response.",
                suggestion="The connection was successful, but the AI model did not provide a response. This might be a temporary issue."
            )
    except AppError as e:
        # Re-raise AppError to be caught by the exception handler
        raise e
    except Exception as e:
        # Catch any other unexpected errors
        raise AppError(
            error_code=ErrorCodes.AI_API_ERROR,
            message=f"An unexpected error occurred while testing AI connection: {str(e)}",
            suggestion="Please check your API keys, model configuration, and the provider's status page."
        )

@app.post("/api/test-connection")
async def test_connection(request: ConnectionTestRequest):
    urls = {
        "google": "https://generativelanguage.googleapis.com",
        "openai": "https://api.openai.com",
        "deepseek": "https://api.deepseek.com"
    }
    url = urls.get(request.provider)
    if not url:
        raise AppError(error_code=ErrorCodes.INVALID_INPUT, message="Invalid provider.")
    try:
        requests.get(url, timeout=10)
        return {"status": "success", "provider": request.provider, "message": f"Successfully connected to {request.provider}."}
    except requests.exceptions.RequestException as e:
        raise AppError(
            error_code=ErrorCodes.AI_API_ERROR,
            message=f"Connection to {request.provider} failed: {str(e)}",
            suggestion="Could not connect to the AI provider. Check your network or the provider's status page."
        )

@app.post("/api/call-ai")
async def call_ai_endpoint(request: AIRequest):
    prompt_file_map = {
        "initial_solution": ("prompts", "step1_initial_solution_prompt.txt"),
        "self_improve_solution": ("prompts", "step2_self_improvement_prompt.txt"),
        "verify": ("prompts", "step3_verification_prompt.txt"),
        "correct_solution": ("prompts", "step_correct_solution_prompt.txt"),
        "generate_python_solution": ("prompts", "generate_python_solution_prompt.txt"),
        "analyze_python_result": ("prompts", "analyze_python_result_prompt.txt"),
        "fix_python_code": ("prompts", "fix_python_code_prompt.txt"),
        "fix_latex_code": ("prompts", "fix_latex_code_prompt.txt"),
        "review_and_synthesis": ("prompts", "step5_review_and_synthesis_prompt.txt"),
        "generate_latex_report": ("prompts", "generate_latex_report_prompt.txt"),
        "modeling": ("prompts_applied", "step1_modeling_prompt.txt"),
        "model_review": ("prompts_applied", "step2_model_review_prompt.txt"),
        "simulation_script": ("prompts_applied", "step3_simulation_script_prompt.txt"),
        "synthesis": ("prompts_applied", "step4_synthesis_prompt.txt"),
        "plot_analysis": ("prompts_applied", "step5_plot_analysis_prompt.txt"),
        "generate_matlab_script": ("prompts", "generate_matlab_script.txt"),
        "generate_abaqus_script": ("prompts", "generate_abaqus_script.txt"),
        "parse_solver_output": ("prompts", "parse_solver_output.txt"),
        "optimize_parameters": ("prompts", "optimize_parameters_prompt.txt"),
    }
    
    prompt_info = prompt_file_map.get(request.task)
    if not prompt_info:
        raise HTTPException(status_code=400, detail=f"Invalid task type: {request.task}")

    base_folder, prompt_filename = prompt_info
    prompt_data = {k: v for k, v in request.data.items() if v is not None}
    if request.parameters:
        prompt_data['parameters'] = str(request.parameters)
    prompt = load_prompt(prompt_filename, prompt_data, base_folder=base_folder)
    
    response_text = await call_ai_provider(request.provider, request.model, prompt)
    return {"response": response_text}



@app.post("/api/generate-latex-report")
async def generate_latex_report(request: LatexReportRequest):
    """
    Generates a LaTeX report and returns it along with any generated images in a ZIP file.
    """
    try:
        history_str = ""
        # ... (history serialization logic remains the same)
        for item in request.iteration_history:
            history_str += f"### Iteration {item.iteration_number}\n\n"
            if item.solution_attempt:
                history_str += f"**Solution Attempt:**\n```\n{item.solution_attempt}\n```\n\n"
            if item.theoretical_report:
                history_str += f"**Theoretical Verification Report:**\n```\n{item.theoretical_report}\n```\n\n"
            if item.python_code:
                history_str += f"**Python Verification Code:**\n```python\n{item.python_code}\n```\n\n"
            if item.python_output:
                history_str += f"**Python Execution Output:**\n```\n{item.python_output}\n```\n\n"
            if item.python_error:
                history_str += f"**Python Execution Error:**\n```\n{item.python_error}\n```\n\n"
            if item.image_text:
                history_str += f"**Image Generated:** {item.image_text}\n\n"
            history_str += "---\n\n"

        prompt_data = {
            "problem": request.problem,
            "final_status": request.final_status,
            "iteration_history": history_str,
            "image_include_code": "" # Default to empty
        }

        # Check if a plot exists and add the include command to the prompt data
        image_path = os.path.join(BASE_DIR, "output", "plot.png")
        if os.path.exists(image_path):
            prompt_data["image_include_code"] = (
                "\\begin{figure}[h!]\n"
                "\\centering\n"
                "\\includegraphics[width=0.8\\textwidth]{plot.png}\n"
                "\\caption{Plot generated by the simulation.}\n"
                "\\label{fig:simplot}\n"
                "\\end{figure}"
            )

        prompt = load_prompt("latex_report_v2.txt", prompt_data)
        latex_content = await call_ai_provider(request.provider, request.model, prompt)

        # --- ZIP File Creation ---
        zip_buffer = io.BytesIO()
        with zipfile.ZipFile(zip_buffer, "a", zipfile.ZIP_DEFLATED, False) as zip_file:
            # Add LaTeX file
            zip_file.writestr("report.tex", latex_content.encode("utf-8"))
            # Add image file if it exists
            if os.path.exists(image_path):
                zip_file.write(image_path, "plot.png")
        
        zip_buffer.seek(0)
        return StreamingResponse(
            zip_buffer,
            media_type="application/x-zip-compressed",
            headers={"Content-Disposition": "attachment; filename=report.zip"}
        )

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate LaTeX report: {str(e)}\n{traceback.format_exc()}")




from fastapi import UploadFile, File
from .workflow import run_engineering_workflow
from .optimization_workflow import run_optimization_workflow
from .knowledge import knowledge_base_instance

class WorkflowRequest(BaseModel):
    provider: str
    model: str
    problem: str
    parameters: Dict[str, Any]
    solver_preference: str

class OptimizationRequest(BaseModel):
    provider: str
    model: str
    problem: str
    initial_parameters: Dict[str, Any]
    solver_preference: str
    optimization_goal: str
    max_iterations: int = 5

@app.post("/api/upload-data")
async def upload_data(file: UploadFile = File(...)):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".csv") as temp_file:
        temp_file.write(await file.read())
        return {"filepath": temp_file.name}

@app.post("/api/knowledge/process")
async def process_knowledge(file: UploadFile = File(...)):
    """
    Processes an uploaded knowledge file, chunks it, and adds it to the knowledge base.
    """
    try:
        content = await file.read()
        text = content.decode('utf-8')
        knowledge_base_instance.add_document(text)
        return {"status": "success", "filename": file.filename, "chunks_added": len(knowledge_base_instance.chunks)}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process knowledge file: {str(e)}")

class StepModelRequest(BaseModel):
    provider: str
    model: str
    problem: str
    parameters: Dict[str, Any]
    knowledge_base: Optional[str] = None
    # No revision needed here as the 'problem' field is the editable content

class StepGenerateScriptRequest(BaseModel):
    provider: str
    model: str
    modeling_result: str
    parameters: Dict[str, Any]
    knowledge_base: Optional[str] = None
    revised_content: Optional[str] = None

class StepExecuteRequest(BaseModel):
    script: str
    parameters: Dict[str, Any]
    data_filepath: Optional[str] = None

class StepSynthesizeRequest(BaseModel):
    provider: str
    model: str
    history: Dict[str, Any]
    knowledge_base: Optional[str] = None


def process_citations(text: str, knowledge_base: str) -> (str, list):
    """
    Processes the AI's response to replace [source] markers with citation spans
    and extracts the cited sources from the knowledge base.
    """
    if not knowledge_base:
        return text, []

    # Split knowledge base into sentences for matching
    knowledge_sentences = re.split(r'(?<=[.!?])\s+', knowledge_base)

    citations = []
    processed_text = text

    # Find all sentences ending with the [source] marker
    # The regex looks for a sentence ending with punctuation, optional whitespace, and then the marker.
    source_pattern = r'([^.!?]*[.!?])(\s*\[source\])'

    matches = list(re.finditer(source_pattern, text, re.IGNORECASE))

    # Reverse matches to not mess up indices when replacing
    for i, match in enumerate(reversed(matches)):
        cited_sentence_ai = match.group(1).strip()

        # Find the best matching sentence in the knowledge base
        # This is a simple substring search. More advanced methods could be used.
        best_match = None
        highest_similarity = 0.0

        for kb_sentence in knowledge_sentences:
            # Simple similarity check
            if cited_sentence_ai.lower() in kb_sentence.lower():
                similarity = len(cited_sentence_ai) / len(kb_sentence)
                if similarity > highest_similarity:
                    highest_similarity = similarity
                    best_match = kb_sentence

        source_text = best_match if best_match else "Source not found in knowledge base."

        # Add to citations list if not already present
        if source_text not in [c['text'] for c in citations]:
            citations.append({"id": len(citations) + 1, "text": source_text})

        citation_index = next((c['id'] for c in citations if c['text'] == source_text), 0)

        # Replace the [source] marker with a span
        replacement_html = f'<span class="citation" data-source-index="{citation_index}">{citation_index}</span>'

        # Replace the specific match in the text
        start, end = match.span(2)
        processed_text = processed_text[:start] + replacement_html + processed_text[end:]

    return processed_text, citations


@app.post("/api/step/model")
async def step_model(request: StepModelRequest):
    """
    Handles the modeling step, now with RAG.
    """
    relevant_chunks = knowledge_base_instance.get_relevant_chunks(request.problem)
    knowledge_section = f"**Background Knowledge:**\n---\n{''.join(relevant_chunks)}\n---\n" if relevant_chunks else ""

    modeling_prompt = (
        f"{knowledge_section}"
        f"**Your Task:**\n"
        f"Analyze the following engineering problem and provide a detailed physical and mathematical model.\n"
        f"Problem: {request.problem}\n"
        f"Parameters: {json.dumps(request.parameters)}\n\n"
        f"**Output Instructions:**\n"
        f"- Clearly state the governing equations.\n"
        f"- Define the boundary conditions.\n"
        f"- Describe the analytical steps required for a solution.\n"
        f"- **IMPORTANT: Do NOT generate any Python or other programming code in this step.**"
    )

    # AI generates the model
    modeling_result_raw = await call_ai_provider(request.provider, request.model, modeling_prompt)
    modeling_result, citations1 = process_citations(modeling_result_raw, "\n".join(relevant_chunks))

    # AI reviews its own generated model
    review_prompt = f"{knowledge_section}**Your Task:**\nReview the following modeling result:\n{modeling_result}"
    ai_review_raw = await call_ai_provider(request.provider, request.model, review_prompt)
    ai_review, citations2 = process_citations(ai_review_raw, "\n".join(relevant_chunks))

    return {"computational_result": modeling_result, "ai_review": ai_review, "citations": citations1 + citations2}

@app.post("/api/step/generate-script")
async def step_generate_script(request: StepGenerateScriptRequest):
    """
    Handles the script generation step, now with RAG.
    """
    query = request.modeling_result
    relevant_chunks = knowledge_base_instance.get_relevant_chunks(query)
    knowledge_section = f"**Background Knowledge:**\n---\n{''.join(relevant_chunks)}\n---\n" if relevant_chunks else ""

    # If user provides revised content, use it. Otherwise, generate from AI.
    if request.revised_content:
        simulation_script = request.revised_content
    else:
        script_prompt = f"{knowledge_section}**Your Task:**\nBased on the modeling result, generate a simulation script.\nModeling Result:\n{request.modeling_result}\nParameters: {json.dumps(request.parameters)}"
        simulation_script = await call_ai_provider(request.provider, request.model, script_prompt)

    # AI always reviews the script that is being passed to the next step
    review_prompt = f"{knowledge_section}**Your Task:**\nReview the following generated script:\n```python\n{simulation_script}\n```"
    ai_review_raw = await call_ai_provider(request.provider, request.model, review_prompt)
    ai_review, citations = process_citations(ai_review_raw, "\n".join(relevant_chunks))


    return {"computational_result": simulation_script, "ai_review": ai_review, "citations": citations}

@app.post("/api/step/execute")
async def step_execute(request: StepExecuteRequest):
    """
    Executes a Python script, extracting it from a Markdown block if necessary.
    """
    raw_script = request.script
    code_to_execute = raw_script

    # Regex to find code within ```python ... ``` or ``` ... ```
    match = re.search(r"```(?:python\n)?(.*?)```", raw_script, re.DOTALL)
    if match:
        code_to_execute = match.group(1).strip()

    from .agents import PythonAgent
    agent = PythonAgent()
    execution_result = agent.run(code_to_execute, request.parameters, request.data_filepath)

    if not execution_result.success:
        raise AppError(
            error_code=ErrorCodes.PYTHON_EXECUTION_ERROR,
            message=f"Python execution failed: {execution_result.error}",
            suggestion="The Python script failed to execute. Check the script for errors and try again."
        )

    # This is a placeholder for AI review of the execution
    ai_review = "AI analysis of the execution result would go here."

    return {
        "computational_result": {
            "output": execution_result.output,
            "image": execution_result.image,
        },
        "ai_review": ai_review,
    }

@app.post("/api/step/synthesize")
async def step_synthesize(request: StepSynthesizeRequest):
    query = json.dumps(request.history)
    relevant_chunks = knowledge_base_instance.get_relevant_chunks(query)
    knowledge_section = f"**Background Knowledge:**\n---\n{''.join(relevant_chunks)}\n---\n" if relevant_chunks else ""
    synthesis_prompt = f"{knowledge_section}**Your Task:**\nSynthesize a final report based on the following history:\n{json.dumps(request.history, indent=2)}"
    synthesis_report_raw = await call_ai_provider(request.provider, request.model, synthesis_prompt)
    synthesis_report, citations = process_citations(synthesis_report_raw, "\n".join(relevant_chunks))

    # Check if an image exists in the history and pass it through in the response
    image_b64 = None
    if 'step-execute' in request.history and \
       isinstance(request.history['step-execute'].get('computational_result'), dict) and \
       'image' in request.history['step-execute']['computational_result']:
        image_b64 = request.history['step-execute']['computational_result']['image']

    return {"synthesis_report": synthesis_report, "citations": citations, "image": image_b64}


@app.post("/api/run-workflow", deprecated=True)
async def run_workflow_endpoint(request: WorkflowRequest, data_filepath: str = None):
    return await run_engineering_workflow(
        request.provider,
        request.model,
        request.problem,
        request.parameters,
        request.solver_preference,
        data_filepath,
    )

@app.post("/api/run-optimization")
async def run_optimization_endpoint(request: OptimizationRequest, data_filepath: str = None):
    return await run_optimization_workflow(
        request.provider,
        request.model,
        request.problem,
        request.initial_parameters,
        request.solver_preference,
        request.optimization_goal,
        request.max_iterations,
        data_filepath,
    )

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
