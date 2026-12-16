import os
def read_tool(args, root):
    real = os.path.realpath(args["path"])
    if os.path.commonpath([real, root]) != root:
        raise ValueError("denied")
    with open(args["path"], "r") as f:
        return f.read()
