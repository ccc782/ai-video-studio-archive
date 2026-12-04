import sys, os, io, json, traceback
sys.path.insert(0, r"D:\edigent-206\install\engine")
os.environ["EDIGENT_FFMPEG"]=r"D:\edigent-206\install\runtime\ffmpeg\ffmpeg.exe"
os.environ["EDIGENT_FFPROBE"]=r"D:\edigent-206\install\runtime\ffmpeg\ffprobe.exe"
os.environ["EDIGENT_MODELS"]=r"D:\edigent-206\install\models"
os.environ["EDIGENT_U2NET"]=r"D:\edigent-206\install\models\face\face_detection_yunet_2023mar.onnx"
import track
req = {"video": r"D:\edigent-206\runtest\p90.mp4",
       "segs":[{"start":0.0,"end":6.0,"src":20.0}],
       "start":0.0,"end":4.0,"at":1.0,"anchor":[0.5,0.4]}
sys.stdin = io.StringIO(json.dumps(req)+"\n")
try:
    track.main()
except Exception:
    traceback.print_exc()
