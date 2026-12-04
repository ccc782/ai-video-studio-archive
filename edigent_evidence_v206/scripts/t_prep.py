import json, subprocess, os, time, sys
py = r"D:\edigent-206\install\runtime\python\python.exe"
env = dict(os.environ)
env["EDIGENT_FFMPEG"]=r"D:\edigent-206\install\runtime\ffmpeg\ffmpeg.exe"
env["EDIGENT_FFPROBE"]=r"D:\edigent-206\install\runtime\ffmpeg\ffprobe.exe"
env["EDIGENT_MODELS"]=r"D:\edigent-206\install\models"
env["PYTHONIOENCODING"]="utf-8"
req = {"src": r"D:\BaiduNetdiskDownload\1.飘柔直接宣告倒闭？.mp4",
       "out": r"D:\edigent-206\runtest\prep_piaorou"}
t0=time.time()
p = subprocess.Popen([py, r"D:\edigent-206\install\engine\prepare.pyc"],
                     stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env)
out,err = p.communicate(json.dumps(req, ensure_ascii=False).encode("utf-8"), timeout=1800)
el=time.time()-t0
rec = {"rc":p.returncode,"elapsed":round(el,2),
       "stdout":out.decode("utf-8","replace"),
       "stderr":err.decode("utf-8","replace")[:4000]}
open(r"D:\edigent-206\runtest\prep_piaorou.out.json","w",encoding="utf-8").write(json.dumps(rec,ensure_ascii=False,indent=2))
print("rc",p.returncode,"elapsed",round(el,2))
print(out.decode("utf-8","replace")[-3000:])
print("ERR",err.decode("utf-8","replace")[-1500:])
