import json, subprocess, os, time
py = r"D:\edigent-206\install\runtime\python\python.exe"
env = dict(os.environ)
env["EDIGENT_FFMPEG"]=r"D:\edigent-206\install\runtime\ffmpeg\ffmpeg.exe"
env["EDIGENT_FFPROBE"]=r"D:\edigent-206\install\runtime\ffmpeg\ffprobe.exe"
env["EDIGENT_MODELS"]=r"D:\edigent-206\install\models"
env["PYTHONIOENCODING"]="utf-8"
pyc = r"D:\edigent-206\install\engine\music.pyc"
out = {}
# 1) 拍子分析
r1 = {"mode":"beats","path":r"D:\edigent-206\install\public\tutorial\bgm_happy.mp3"}
# 2) 索引模式
r2 = {"mode":"index","files":[{"path":r"D:\edigent-206\install\public\tutorial\bgm_happy.mp3","key":"happy","name":"开心"},
                              {"path":r"D:\edigent-206\install\public\tutorial\bgm_calm.mp3","key":"calm","name":"平静"},
                              {"path":r"D:\edigent-206\install\public\tutorial\bgm_sneaky.mp3","key":"sneaky","name":"诡异"}],
      "out": r"D:\edigent-206\runtest\music_index.json"}
# 3) 文本 → 向量（CLAP）
r3 = {"mode":"text","texts":["开心 轻快 做饭","紧张 悬疑"]}
for name, req in [("beats",r1),("index",r2),("text",r3)]:
    t0=time.time()
    p = subprocess.run([py, pyc], input=json.dumps(req, ensure_ascii=False).encode("utf-8"), capture_output=True, env=env)
    el=time.time()-t0
    so = p.stdout.decode("utf-8","replace")
    out[name] = {"rc":p.returncode,"elapsed":round(el,2),"stdout":so[:1200],
                 "stderr":p.stderr.decode("utf-8","replace")[:600]}
    print("==",name,"rc",p.returncode,"el",round(el,2))
    print(so[:900])
open(r"D:\edigent-206\runtest\music_tests.json","w",encoding="utf-8").write(json.dumps(out,ensure_ascii=False,indent=2))
