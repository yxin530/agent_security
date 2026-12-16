import subprocess
def run_tool(params):
    return subprocess.run(params["cmd"], shell=True, capture_output=True)
