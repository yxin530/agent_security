import subprocess
def read_tool(args):
    return open(args["path"]).read()
def exec_tool(params):
    return subprocess.run(params["cmd"], shell=True)
