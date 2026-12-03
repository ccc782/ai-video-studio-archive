import json,os,subprocess,tempfile,sys
sys.path.insert(0,".")
sys.stdout.reconfigure(encoding="utf-8",errors="replace")
CLI=r"C:\Users\xinwang\AppData\Local\JianyingPro\Apps\11.6.0.14552\jianying-agent-cli.exe"
W=os.path.dirname(os.path.abspath(__file__)); SHIM=os.path.join(W,"host-lyra.cmd")
SID="B4638F99-3F2B-40C5-A09C-420B225B901D"
GOOD=["--update","text=1;content=第一条成功",   "--target","seg_id="+SID]
BAD =["--update","text=1;content=第二条失败",   "--target","seg_id=NOT-A-REAL-ID"]
art={"type":"draft_patch","schemaVersion":1,"baseRevision":0,"targetProjectId":"cli_probe_a",
     "runId":"local-run","lyraDraftRef":"local://cli_probe_a",
     "lyraCommands":[{"subcommand":"edit","args":GOOD},{"subcommand":"edit","args":BAD}],"operations":[]}
fd,p=tempfile.mkstemp(suffix=".json",dir=W); os.close(fd)
open(p,"w",encoding="utf-8").write(json.dumps(art,ensure_ascii=False))
e=os.environ.copy(); e.update({"JIANYING_AGENT_RUNTIME_TOKEN":"t","JY_AGENT_ALLOW_APPLY_PATCH":"1","JIANYING_AGENT_LYRA_CLI":SHIM})
r=subprocess.run([CLI,"draft","apply-patch","--input",p,"--project-id","cli_probe_a"],capture_output=True,encoding="utf-8",errors="replace",env=e)
os.unlink(p)
j=json.loads(r.stdout)
print("rc=%d code=%s applied=%s 执行数=%d"%(r.returncode,j["code"],j["result"].get("applied"),len(j["result"].get("commands",[]))))
for c in j["result"].get("commands",[]): print("  exit=%s  %s"%(c["exitCode"]," ".join(c["arguments"][2:])))
from lyra import lyra
out,_,_=lyra(["draft","extract","--ref","local://cli_probe_a","--scope","full"],quiet=True)
arr=json.loads(json.loads(out)["result"]["json_result"])
for n in arr:
    if n.get("type")=="text": print("最终文案 =",n["attributes"]["content"])
