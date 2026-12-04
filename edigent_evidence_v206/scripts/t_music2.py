import json, subprocess, os, time
py = r"D:\edigent-206\install\runtime\python\python.exe"
env = dict(os.environ)
env["EDIGENT_FFMPEG"]=r"D:\edigent-206\install\runtime\ffmpeg\ffmpeg.exe"
env["EDIGENT_FFPROBE"]=r"D:\edigent-206\install\runtime\ffmpeg\ffprobe.exe"
env["EDIGENT_MODELS"]=r"D:\edigent-206\install\models"
env["PYTHONIOENCODING"]="utf-8"
pyc = r"D:\edigent-206\install\engine\music.pyc"
idx = r"D:\edigent-206\runtest\music_db.json"
if os.path.exists(idx): os.remove(idx)
base = r"D:\edigent-206\install\public\tutorial"
req = {"mode":"index","index":idx,
       "files":[{"path":base+r"\bgm_happy.mp3","key":"happy","name":"开心"},
                {"path":base+r"\bgm_calm.mp3","key":"calm","name":"平静"},
                {"path":base+r"\bgm_sneaky.mp3","key":"sneaky","name":"诡异"},
                {"path":base+r"\sfx\ding.mp3","key":"ding","name":"叮"}]}
t0=time.time()
p = subprocess.run([py, pyc], input=json.dumps(req, ensure_ascii=False).encode("utf-8"), capture_output=True, env=env)
el=time.time()-t0
print("rc",p.returncode,"el",round(el,2))
print(p.stdout.decode("utf-8","replace")[:2000])
print("ERR",p.stderr.decode("utf-8","replace")[:600])
print("=== db exists:", os.path.exists(idx), os.path.getsize(idx) if os.path.exists(idx) else 0)
if os.path.exists(idx):
    d=json.load(open(idx,encoding="utf-8"))
    for k,v in d.items():
        print(" ", k, "->", {kk:vv for kk,vv in v.items() if kk not in ("beats","downbeats","energy","emb")})
