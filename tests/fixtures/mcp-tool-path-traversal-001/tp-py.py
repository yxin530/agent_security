def read_tool(args):
    with open(args["path"], "r") as f:
        return f.read()
