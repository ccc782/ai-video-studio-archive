import importlib.util, sys, os
sys.path.insert(0, r"C:\AI\engine")
for name in ["cutsnap","mediafx","userpy","timemap","track"]:
    p = rf"C:\AI\engine\{name}.pyc"
    try:
        spec = importlib.util.spec_from_file_location(name+"_probe", p)
        m = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(m)
        pub = [k for k in dir(m) if not k.startswith("_")]
        print(f"{name}: IMPORT OK  symbols={pub}")
    except Exception as e:
        print(f"{name}: FAIL {type(e).__name__}: {e}")
