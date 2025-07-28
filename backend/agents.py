import base64
import io
import os
import subprocess
import tempfile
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
        return self._execute_code(code_with_params, data_filepath)

    def _execute_code(self, code: str, data_filepath: str = None) -> ExecutionResult:
        with tempfile.TemporaryDirectory() as temp_dir:
            code_path = os.path.join(temp_dir, "script.py")
            image_path = os.path.join(temp_dir, "plot.png")

            # Create a dedicated environment for the script to run
            env = os.environ.copy()
            env["PYTHONPATH"] = os.getcwd()
            env["MPLBACKEND"] = "Agg" # Ensure matplotlib does not try to open a GUI

            # The script needs to know where to save the plot
            code_with_plot_handling = f"import os\nimage_path = r'{image_path}'\n" + code

            with open(code_path, "w", encoding="utf-8") as f:
                f.write(code_with_plot_handling)

            # If a data file is provided, copy it to the temp directory
            if data_filepath and os.path.exists(data_filepath):
                shutil.copy(data_filepath, os.path.join(temp_dir, "data.csv"))

            f_stdout = io.StringIO()
            f_stderr = io.StringIO()

            try:
                with redirect_stdout(f_stdout), redirect_stderr(f_stderr):
                    # Execute the script in the temporary directory
                    exec(open(code_path).read(), {'__file__': code_path})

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
