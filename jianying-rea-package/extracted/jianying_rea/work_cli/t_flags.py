import json,os,subprocess,tempfile,sys
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
CLI=r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
W=os.path.dirname(os.path.abspath(__file__))
def v(extra):
    art={"type":"draft_patch","baseRevision":0,"targetProjectId":"p","runId":"local-run","operations":[]}
    art.update(extra)
    fd,p=tempfile.mkstemp(suffix=".json",dir=W); os.close(fd)
    open(p,"w",encoding="utf-8").write(json.dumps(art,ensure_ascii=False))
    e=os.environ.copy(); e["JIANYING_AGENT_RUNTIME_TOKEN"]="t"
    r=subprocess.run([CLI,"draft","validate-patch","--input",p],capture_output=True,encoding="utf-8",errors="replace",env=e)
    os.unlink(p); return r.returncode, r.stdout.strip()
for tag,ex in [("lyraCommands=[]",{"lyraCommands":[]}),
               ("lyraCommands 缺失",{}),
               ("edit args=[]",{"lyraCommands":[{"subcommand":"edit","args":[]}]}),
               ("edit --tool 无值",{"lyraCommands":[{"subcommand":"edit","args":["--tool"]}]}),
               ("edit --target 无值",{"lyraCommands":[{"subcommand":"edit","args":["--target"]}]}),
               ("edit --query 无值",{"lyraCommands":[{"subcommand":"edit","args":["--query"]}]}),
               ("extract --format 无值",{"lyraCommands":[{"subcommand":"extract","args":["--format"]}]}),
               ("extract []",{"lyraCommands":[{"subcommand":"extract","args":[]}]}),
               ("subcommand 大小写 EDIT",{"lyraCommands":[{"subcommand":"EDIT","args":[]}]}),
               ("lyraCommands 非数组",{"lyraCommands":{}})]:
    rc,out=v(ex); print("%-24s rc=%d %s"%(tag,rc,out[:170]))
