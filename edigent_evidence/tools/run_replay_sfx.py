import json, subprocess, sys
payload=json.dumps({"total":3.0,"ui_end":2.4,"logo_t":2.6,"out":r"C:\AI Video Studio工程参考\edigent_evidence\replay_sfx_test.wav"})
p=subprocess.run([sys.executable,r"C:\AI\engine\replay_sfx.pyc"],input=payload.encode(),capture_output=True,timeout=90)
print("exit:",p.returncode)
print("stdout:",p.stdout.decode("utf-8","replace")[-1000:])
print("stderr:",p.stderr.decode("utf-8","replace")[-500:])
