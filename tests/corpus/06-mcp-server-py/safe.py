import os, subprocess
def read_safe(args, root):
    real = os.path.realpath(args["path"])
    if os.path.commonpath([real, root]) != root: raise ValueError("denied")
    return open(args["path"]).read()
def exec_safe(params):
    return subprocess.run(["echo", params["msg"]], shell=False)
