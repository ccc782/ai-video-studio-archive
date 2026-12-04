import json, subprocess, os, time
py = r"D:\edigent-206\install\runtime\python\python.exe"
pyc = r"D:\edigent-206\install\engine\prepare.pyc"
env = dict(os.environ)
env["EDIGENT_FFMPEG"]=r"D:\edigent-206\install\runtime\ffmpeg\ffmpeg.exe"
env["EDIGENT_FFPROBE"]=r"D:\edigent-206\install\runtime\ffmpeg\ffprobe.exe"
env["PYTHONIOENCODING"]="utf-8"
req = {"only":"transcript",
       "out": r"D:\edigent-206\runtest\prep_piaorou",
       "models": r"D:\edigent-206\install\models"}
t0=time.time()
p = subprocess.run([py, pyc], input=json.dumps(req, ensure_ascii=False).encode("utf-8"), capture_output=True, env=env, timeout=2400)
el=time.time()-t0
print("rc",p.returncode,"elapsed",round(el,2))
o=p.stdout.decode("utf-8","replace"); e=p.stderr.decode("utf-8","replace")
print("OUT-TAIL:", o[-1500:])
print("ERR:", e[-1500:])
open(r"D:\edigent-206\runtest\prep_asr.out.json","w",encoding="utf-8").write(json.dumps({"rc":p.returncode,"elapsed":round(el,2),"stdout":o,"stderr":e[:4000]},ensure_ascii=False,indent=2))
