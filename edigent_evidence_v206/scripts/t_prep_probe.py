import json, subprocess, os, time, sys
py = r"D:\edigent-206\install\runtime\python\python.exe"
pyc = r"D:\edigent-206\install\engine\prepare.pyc"
env = dict(os.environ)
env["EDIGENT_FFMPEG"]=r"D:\edigent-206\install\runtime\ffmpeg\ffmpeg.exe"
env["EDIGENT_FFPROBE"]=r"D:\edigent-206\install\runtime\ffmpeg\ffprobe.exe"
env["EDIGENT_MODELS"]=r"D:\edigent-206\install\models"
env["PYTHONIOENCODING"]="utf-8"
req = {"mode":"probe","src": r"D:\BaiduNetdiskDownload\1.飘柔直接宣告倒闭？.mp4"}
p = subprocess.run([py, pyc], input=json.dumps(req, ensure_ascii=False).encode("utf-8"), capture_output=True, env=env)
print("rc",p.returncode)
print(p.stdout.decode("utf-8","replace")[:2000])
print("ERR",p.stderr.decode("utf-8","replace")[:800])
