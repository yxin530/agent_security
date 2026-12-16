import subprocess
def run_tool(params):
    return subprocess.run(["ls", params["dir"]], shell=False, capture_output=True)
