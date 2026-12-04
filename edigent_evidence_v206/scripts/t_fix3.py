import json, subprocess, os
py = r"D:\edigent-206\install\runtime\python\python.exe"
pyc = r"D:\edigent-206\install\engine\fixnames.pyc"
env = dict(os.environ); env["PYTHONIOENCODING"]="utf-8"
c = {"mode":"tr","names":["宋亚轩","赵太阳"],
     "tr":[{"text":"宋亚宣说他要走",
            "words":[[0,1,"宋"],[1,2,"亚"],[2,3,"宣"],[3,4,"说"],[4,5,"他"],[5,6,"要"],[6,7,"走"]]}]}
p = subprocess.run([py, pyc], input=json.dumps(c, ensure_ascii=False).encode("utf-8"), capture_output=True, env=env)
open(r"D:\edigent-206\runtest\fixnames_tr2.json","w",encoding="utf-8").write(p.stdout.decode("utf-8","replace"))
print(p.stdout.decode("utf-8","replace"))
