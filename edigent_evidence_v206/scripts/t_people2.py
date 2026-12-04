import json, subprocess, os, time
py = r"D:\edigent-206\install\runtime\python\python.exe"
env = dict(os.environ)
env["EDIGENT_FFMPEG"]=r"D:\edigent-206\install\runtime\ffmpeg\ffmpeg.exe"
env["EDIGENT_FFPROBE"]=r"D:\edigent-206\install\runtime\ffmpeg\ffprobe.exe"
env["EDIGENT_MODELS"]=r"D:\edigent-206\install\models"
env["PYTHONIOENCODING"]="utf-8"
req = {"items":[{"src": r"D:\BaiduNetdiskDownload\1.飘柔直接宣告倒闭？.mp4",
                 "arch": r"D:\edigent-206\runtest\arch_piaorou.json",
                 "key": "piaorou"}],
       "thumbs": r"D:\edigent-206\runtest\people_piaorou",
       "out": r"D:\edigent-206\runtest\people_piaorou.json"}
t0=time.time()
p = subprocess.run([py, r"D:\edigent-206\install\engine\people.pyc"],
                   input=json.dumps(req, ensure_ascii=False).encode("utf-8"), capture_output=True, env=env)
el=time.time()-t0
print("rc",p.returncode,"elapsed",round(el,2))
print(p.stdout.decode("utf-8","replace")[:4000])
print("ERR",p.stderr.decode("utf-8","replace")[:1500])
