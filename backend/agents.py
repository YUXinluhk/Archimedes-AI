import base64
import io
import os
import shutil
import subprocess
import tempfile
import traceback
from abc import ABC, abstractmethod
from contextlib import redirect_stdout, redirect_stderr
from typing import Dict, Any

import matplotlib.pyplot as plt
import numpy as np
import scipy
import sympy as sp



class ExecutionResult:
    def __init__(self, success: bool, output: str, error: str, image: str = None):
        self.success = success
        self.output = output
        self.error = error
        self.image = image


class SolverAgent(ABC):
    @abstractmethod
    def run(self, code: str, params: Dict[str, Any]) -> ExecutionResult:
        pass


class PythonAgent(SolverAgent):
    def run(self, code: str, params: Dict[str, Any], data_filepath: str = None) -> ExecutionResult:
        # This is a simple injection, a more robust solution would be to
        # pass parameters in a more secure way.
        code_with_params = f"params = {params}\n{code}"
        return self._execute_code(code_with_params, params, data_filepath)

    def _execute_code(self, code: str, params: Dict[str, Any], data_filepath: str = None) -> ExecutionResult:
        # Create a persistent output directory if it doesn't exist
        output_dir = os.path.join(os.path.dirname(__file__), "output")
        os.makedirs(output_dir, exist_ok=True)
        
        image_path = os.path.join(output_dir, "plot.png")

        with tempfile.TemporaryDirectory() as temp_dir:
            code_path = os.path.join(temp_dir, "script.py")

            # Create a dedicated environment for the script to run
            env = os.environ.copy()
            env["PYTHONPATH"] = os.getcwd()
            env["MPLBACKEND"] = "Agg" # Ensure matplotlib does not try to open a GUI

            # The script needs to know where to save the plot
            code_with_plot_handling = f"import os\nimage_path = r'{image_path}'\n" + code
            # Intercept plt.show() and replace it with saving the figure
            code_with_plot_handling = code_with_plot_handling.replace("plt.show()", f"plt.savefig(r'{image_path}')")
            code_with_plot_handling += "\n\nif 'main' in locals() and __name__ != '__main__':\n    main()"


            with open(code_path, "w", encoding="utf-8") as f:
                f.write(code_with_plot_handling)

            # If a data file is provided, copy it to the temp directory
            if data_filepath and os.path.exists(data_filepath):
                shutil.copy(data_filepath, os.path.join(temp_dir, "data.csv"))

            f_stdout = io.StringIO()
            f_stderr = io.StringIO()

            try:
                # Provide a controlled global scope for the executed code
                script_globals = {
                    '__file__': code_path,
                    'os': os,
                    'np': np,
                    'sp': sp,
                    'scipy': scipy,
                    'plt': plt,
                    'params': params,
                    'data_filepath': os.path.join(temp_dir, "data.csv") if data_filepath else None
                }
                with redirect_stdout(f_stdout), redirect_stderr(f_stderr):
                    # Execute the script in the temporary directory, ensuring UTF-8 encoding is used for reading
                    exec(open(code_path, "r", encoding="utf-8").read(), script_globals)

                output = f_stdout.getvalue()
                error = f_stderr.getvalue()

                image_b64 = None
                if os.path.exists(image_path):
                    with open(image_path, "rb") as f:
                        image_b64 = base64.b64encode(f.read()).decode('utf-8')

                return ExecutionResult(success=not error, output=output, error=error, image=image_b64)
            except Exception as e:
                error_str = f_stderr.getvalue() + "\n" + traceback.format_exc()
                return ExecutionResult(success=False, output=f_stdout.getvalue(), error=error_str)
