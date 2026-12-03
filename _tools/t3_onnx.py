"""任务3：ONNX 模型分析。"""
import json, os, struct

M = r"C:\Users\xinwang\AppData\Local\Programs\ChatCut\resources\models"
OUT = r"C:\AI Video Studio工程参考\chatcut_rea"

for fn in os.listdir(M):
    p = os.path.join(M, fn)
    sz = os.path.getsize(p)
    print("=== %s  %.1f MB ===" % (fn, sz / 1048576))
    if fn.endswith(".onnx"):
        # ONNX protobuf 头：读前面若干字节找 metadata
        with open(p, "rb") as f:
            head = f.read(200)
        print("  magic:", head[:8].hex())
        # 尝试用 onnx 库
        try:
            import onnx
            m = onnx.load(p, load_external_data=False)
            print("  ir_version:", m.ir_version)
            print("  producer:", m.producer_name, m.producer_version)
            print("  graph name:", m.graph.name)
            print("  inputs:")
            for i in m.graph.input:
                dims = [d.dim_value or d.dim_param for d in i.type.tensor_type.shape.dim]
                print("    %-24s %s" % (i.name, dims))
            print("  outputs:")
            for o in m.graph.output:
                dims = [d.dim_value or d.dim_param for d in o.type.tensor_type.shape.dim]
                print("    %-24s %s" % (o.name, dims))
            print("  nodes:", len(m.graph.node))
            print("  opsets:", [(o.domain, o.version) for o in m.opset_import])
            print("  metadata:", [(p.key, p.value[:60]) for p in m.metadata_props])
        except ImportError:
            print("  onnx 库未安装")
        except Exception as e:
            print("  解析失败:", type(e).__name__, str(e)[:200])
