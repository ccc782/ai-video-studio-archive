import json, subprocess, os, sys
py = r"D:\edigent-206\install\runtime\python\python.exe"
pyc = r"D:\edigent-206\install\engine\fixnames.pyc"
env = dict(os.environ)
env["EDIGENT_FFMPEG"]=r"D:\edigent-206\install\runtime\ffmpeg\ffmpeg.exe"
env["EDIGENT_FFPROBE"]=r"D:\edigent-206\install\runtime\ffmpeg\ffprobe.exe"
env["EDIGENT_MODELS"]=r"D:\edigent-206\install\models"
env["PYTHONIOENCODING"]="utf-8"
cases = [
 {"mode":"check","names":["宋亚轩","赵太阳"],"texts":[{"id":"a","text":"今天宋亚宣来了"},{"id":"b","text":"照太阳出来了"},{"id":"c","text":"宋亚轩本人"}]},
 {"mode":"tr","names":["宋亚轩","赵太阳"],"tr":[{"text":"宋亚宣说他要走","words":[["宋",0,1],["亚",1,2],["宣",2,3],["说",3,4],["他",4,5],["要",5,6],["走",6,7]]}]},
]
for c in cases:
    p = subprocess.run([py, pyc], input=json.dumps(c, ensure_ascii=False).encode("utf-8"),
                       capture_output=True, env=env)
    print("MODE", c["mode"], "rc", p.returncode)
    print("OUT", p.stdout.decode("utf-8","replace"))
    if p.stderr: print("ERR", p.stderr.decode("utf-8","replace")[:800])
    print("-"*60)
