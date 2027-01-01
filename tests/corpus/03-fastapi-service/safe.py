import subprocess
def run_safe(arg):
    return subprocess.run(["ls", arg], shell=False)
def query_safe(cur, uid):
    cur.execute("SELECT * FROM users WHERE id = %s", (uid,))
