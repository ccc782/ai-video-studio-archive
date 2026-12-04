import json, subprocess, os, time
py = r"D:\edigent-206\install\runtime\python\python.exe"
pyc = r"D:\edigent-206\install\engine\prepare.pyc"
env = dict(os.environ)
env["EDIGENT_FFMPEG"]=r"D:\edigent-206\install\runtime\ffmpeg\ffmpeg.exe"
env["EDIGENT_FFPROBE"]=r"D:\edigent-206\install\runtime\ffmpeg\ffprobe.exe"
env["PYTHONIOENCODING"]="utf-8"
req = {"src": r"D:\BaiduNetdiskDownload\1.飘柔直接宣告倒闭？.mp4",
       "out": r"D:\edigent-206\runtest\prep_full",
       "models": r"D:\edigent-206\install\models"}
t0=time.time()
p = subprocess.run([py, pyc], input=json.dumps(req, ensure_ascii=False).encode("utf-8"), capture_output=True, env=env, timeout=3600)
el=time.time()-t0
o=p.stdout.decode("utf-8","replace"); e=p.stderr.decode("utf-8","replace")
print("rc",p.returncode,"elapsed",round(el,2))
print("LAST:", o.strip().splitlines()[-1] if o.strip() else "")
open(r"D:\edigent-206\runtest\prep_full.out.json","w",encoding="utf-8").write(json.dumps({"rc":p.returncode,"elapsed":round(el,2),"stdout":o[-4000:],"stderr":e[:2000]},ensure_ascii=False,indent=2))
