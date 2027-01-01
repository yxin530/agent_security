import subprocess
def run_user_cmd(user_input):
    return subprocess.run(f"ls {user_input}", shell=True)
def query_user(cur, uid):
    cur.execute(f"SELECT * FROM users WHERE id = {uid}")
