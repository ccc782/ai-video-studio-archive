import sys,json
sys.path.insert(0,"."); sys.stdout.reconfigure(encoding="utf-8",errors="replace")
from lyra import lyra
SID="B4638F99-3F2B-40C5-A09C-420B225B901D"
for sc in ["layout","identify","attribute","timeline","summary","full"]:
    o,e,r=lyra(["draft","extract","--ref","local://cli_probe_a","--scope",sc,"--seg-id",SID],quiet=True)
    print("[%s+seg-id] rc=%d %s"%(sc,r,o[:260]))
