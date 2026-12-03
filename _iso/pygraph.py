#!/usr/bin/env python3
"""Python semantic layer for the REA isolation harness.

REA's JavaScript provider cannot parse Python, so the dominant language in a
Python repository is reconstructed here with Python's own AST: module graph,
imports, endpoints, env keys, filesystem/database sinks, process spawns and
hardcoded literals. Every row keeps file:line provenance.

Usage: pygraph.py <repo_root> <out_dir> [--skip tests,...]
"""
import ast
import json
import os
import re
import sys
from collections import Counter, defaultdict

SKIP_DIRS = {".git", "__pycache__", ".venv", "venv", "node_modules", ".mypy_cache", "dist", "build"}

URL_RE = re.compile(r"https?://[^\s\"'`<>{}\\]{4,200}")
PATH_RE = re.compile(r"^/api/[\w\-/{}.$:]+$")
ENV_RE = re.compile(r"\b[A-Z][A-Z0-9_]{2,}\b")

NET_CALLS = {
    "requests.get", "requests.post", "requests.put", "requests.patch", "requests.delete",
    "requests.request", "requests.Session", "httpx.get", "httpx.post", "httpx.Client",
    "httpx.AsyncClient", "aiohttp.ClientSession", "urllib.request.urlopen", "websocket.create_connection",
}
PROC_CALLS = {"subprocess.run", "subprocess.Popen", "subprocess.call", "subprocess.check_output",
              "os.system", "os.popen", "os.execv", "os.spawnv"}
DB_CALLS = {"sqlite3.connect", "sqlite3.Connection", "psycopg2.connect", "MySQLdb.connect"}
FILE_WRITE_FUNCS = {"open", "write_text", "write_bytes", "dump", "savefig"}
BROWSER_HINTS = {"playwright", "selenium", "undetected_chromedriver", "pyppeteer", "camoufox", "patchright"}

STDLIB_HINT = {
    "os", "sys", "re", "json", "time", "datetime", "pathlib", "typing", "logging", "sqlite3",
    "subprocess", "threading", "queue", "random", "hashlib", "base64", "uuid", "csv", "io",
    "collections", "dataclasses", "enum", "math", "shutil", "tempfile", "traceback", "urllib",
    "http", "socket", "ssl", "argparse", "textwrap", "concurrent", "functools", "itertools",
    "contextlib", "abc", "copy", "glob", "struct", "signal", "platform", "secrets", "string",
    "email", "smtplib", "imaplib", "sched", "statistics", "asyncio", "warnings", "inspect",
}


def call_name(node):
    parts = []
    cur = node
    while isinstance(cur, ast.Attribute):
        parts.append(cur.attr)
        cur = cur.value
    if isinstance(cur, ast.Name):
        parts.append(cur.id)
    return ".".join(reversed(parts))


class Collector(ast.NodeVisitor):
    def __init__(self, rel):
        self.rel = rel
        self.funcs = []
        self.classes = []
        self.imports = []
        self.urls = []
        self.api_paths = []
        self.env_keys = []
        self.net = []
        self.proc = []
        self.db = []
        self.writes = []
        self.secrets = []
        self.browser = []
        self.handlers = []      # web routes: decorator path + method
        self.consts = []
        self._stack = []

    def line(self, node):
        return getattr(node, "lineno", 0)

    def visit_Import(self, node):
        for a in node.names:
            self.imports.append((a.name, self.line(node)))
        self.generic_visit(node)

    def visit_ImportFrom(self, node):
        mod = node.module or ""
        if node.level:
            self.imports.append(("." * node.level + mod, self.line(node)))
        elif mod:
            self.imports.append((mod, self.line(node)))
        self.generic_visit(node)

    def visit_ClassDef(self, node):
        self.classes.append((node.name, self.line(node), len(node.body)))
        self.generic_visit(node)

    def visit_FunctionDef(self, node):
        self._visit_func(node)

    def visit_AsyncFunctionDef(self, node):
        self._visit_func(node)

    def _visit_func(self, node):
        qual = ".".join(self._stack + [node.name])
        args = [a.arg for a in node.args.args] + [a.arg for a in node.args.kwonlyargs]
        self.funcs.append({
            "name": qual,
            "line": self.line(node),
            "end_line": getattr(node, "end_lineno", None),
            "args": args,
            "doc": (ast.get_docstring(node) or "")[:200],
        })
        for dec in node.decorator_list:
            d = call_name(dec.func if isinstance(dec, ast.Call) else dec)
            if d.endswith(("route", "get", "post", "put", "delete", "patch")) and isinstance(dec, ast.Call):
                lit = [a.value for a in dec.args if isinstance(a, ast.Constant) and isinstance(a.value, str)]
                if lit:
                    self.handlers.append({"route": lit[0], "method": d, "fn": qual, "line": self.line(dec)})
        self._stack.append(node.name)
        self.generic_visit(node)
        self._stack.pop()

    def visit_Assign(self, node):
        for t in node.targets:
            if isinstance(t, ast.Name) and t.id.isupper():
                v = node.value
                if isinstance(v, ast.Constant) and isinstance(v.value, (str, int, float)):
                    self.consts.append({"name": t.id, "value": str(v.value)[:120], "line": self.line(node)})
        self.generic_visit(node)

    def visit_Constant(self, node):
        if isinstance(node.value, str):
            s = node.value
            for m in URL_RE.finditer(s):
                self.urls.append((m.group(0), self.line(node)))
            if PATH_RE.match(s):
                self.api_paths.append((s, self.line(node)))
            if re.search(r"(sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z\-_]{20,}|ghp_[A-Za-z0-9]{20,}|xox[baprs]-)", s):
                self.secrets.append((s[:80], self.line(node)))
            if self._stack and self._stack[0] in ("", ) and ENV_RE.fullmatch(s) and s.isupper() and len(s) > 3:
                self.env_keys.append((s, self.line(node)))
        self.generic_visit(node)

    def visit_Subscript(self, node):
        if isinstance(node.value, ast.Attribute) and node.value.attr == "environ":
            k = node.slice
            if isinstance(k, ast.Constant) and isinstance(k.value, str):
                self.env_keys.append((k.value, self.line(node)))
        self.generic_visit(node)

    def visit_Call(self, node):
        name = call_name(node.func)
        ln = self.line(node)
        if name in NET_CALLS or name.endswith((".request", ".post", ".get")) and name.split(".")[0] in (
                "requests", "httpx", "session", "client", "s"):
            self.net.append({"call": name, "line": ln})
        if name in PROC_CALLS:
            self.proc.append({"call": name, "line": ln})
        if name in DB_CALLS:
            self.db.append({"call": name, "line": ln})
        if name in ("open", "Path.write_text", "Path.write_bytes", "json.dump", "yaml.safe_dump"):
            mode = ""
            for a in node.args[1:]:
                if isinstance(a, ast.Constant) and isinstance(a.value, str):
                    mode = a.value
            for kw in node.keywords:
                if kw.arg == "mode" and isinstance(kw.value, ast.Constant):
                    mode = kw.value.value
            if "w" in mode or "a" in mode or name.startswith(("Path.write", "json.dump", "yaml.safe_dump")):
                self.writes.append({"call": name, "mode": mode or "w", "line": ln})
        if name in ("os.getenv", "os.environ.get"):
            if node.args and isinstance(node.args[0], ast.Constant) and isinstance(node.args[0].value, str):
                self.env_keys.append((node.args[0].value, ln))
        self.generic_visit(node)


def main():
    root = sys.argv[1]
    out_dir = sys.argv[2]
    skip_tests = "--skip-tests" in sys.argv

    files = []
    for dp, dn, fn in os.walk(root):
        dn[:] = [d for d in dn if d not in SKIP_DIRS]
        for f in fn:
            if f.endswith(".py"):
                p = os.path.join(dp, f)
                files.append(os.path.relpath(p, root).replace("\\", "/"))
    files.sort()

    modules = {}
    total_loc = 0
    parse_fail = []
    third = Counter()
    internal = Counter()

    for rel in files:
        if skip_tests and rel.startswith("tests/"):
            continue
        p = os.path.join(root, rel)
        with open(p, "r", encoding="utf-8", errors="replace") as fh:
            src = fh.read()
        loc = src.count("\n") + 1
        total_loc += loc
        try:
            tree = ast.parse(src, filename=rel)
        except SyntaxError as e:
            parse_fail.append({"file": rel, "error": str(e)[:200]})
            continue
        c = Collector(rel)
        c.visit(tree)
        modname = rel[:-3].replace("/", ".")
        imps = sorted(set(c.imports))
        for name, _ in imps:
            head = name.lstrip(".").split(".")[0]
            if name.startswith("."):
                internal[name] += 1
            elif head in STDLIB_HINT:
                pass
            else:
                third[head] += 1
        modules[rel] = {
            "module": modname,
            "loc": loc,
            "doc": (ast.get_docstring(tree) or "")[:300],
            "classes": c.classes,
            "functions": c.funcs,
            "imports": [{"name": n, "line": l} for n, l in imps],
            "urls": sorted(set(c.urls)),
            "api_paths": sorted(set(c.api_paths)),
            "env_keys": sorted(set(c.env_keys)),
            "net_calls": c.net,
            "proc_calls": c.proc,
            "db_calls": c.db,
            "writes": c.writes,
            "secrets": sorted(set(c.secrets)),
            "handlers": c.handlers,
            "consts": c.consts,
        }

    # internal module edges: resolve the imported dotted name against real modules
    by_modname = {v["module"]: rel for rel, v in modules.items()}
    edges = []
    unresolved = Counter()
    for rel, v in modules.items():
        pkg = os.path.dirname(rel).replace("/", ".")
        for imp in v["imports"]:
            n = imp["name"]
            target = None
            if n.startswith("."):
                base = pkg.split(".") if pkg else []
                up = len(n) - len(n.lstrip("."))
                base = base[:len(base) - (up - 1)] if up > 1 else base
                n = ".".join([p for p in base if p] + ([n.lstrip(".")] if n.lstrip(".") else []))
            for cand in (n, n + ".__init__"):
                if cand and cand in by_modname and by_modname[cand] != rel:
                    target = by_modname[cand]
                    break
            if target is None and n:
                hits = [m for m in by_modname if m.startswith(n + ".")]
                if len(hits) == 1:
                    target = by_modname[hits[0]]
                elif len(hits) > 1:
                    unresolved[n] += 1
            if target:
                edges.append({"from": rel, "to": target, "line": imp["line"]})

    agg = {
        "files": len(modules),
        "total_loc": total_loc,
        "classes": sum(len(v["classes"]) for v in modules.values()),
        "functions": sum(len(v["functions"]) for v in modules.values()),
        "third_party": dict(third.most_common(40)),
        "urls": sorted({u for v in modules.values() for u, _ in v["urls"]}),
        "api_paths": sorted({p for v in modules.values() for p, _ in v["api_paths"]}),
        "env_keys": sorted({k for v in modules.values() for k, _ in v["env_keys"]}),
        "secrets": sorted({s for v in modules.values() for s, _ in v["secrets"]}),
        "net_calls": sum(len(v["net_calls"]) for v in modules.values()),
        "proc_calls": sum(len(v["proc_calls"]) for v in modules.values()),
        "db_calls": sum(len(v["db_calls"]) for v in modules.values()),
        "writes": sum(len(v["writes"]) for v in modules.values()),
        "routes": sorted({(h["route"], h["method"], h["line"], k) for k, v in modules.items() for h in v["handlers"]}),
        "parse_failures": parse_fail,
    }

    graph = {
        "root": root,
        "aggregate": {k: v for k, v in agg.items() if k != "routes"},
        "routes": [{"route": r, "method": m, "line": l, "file": f} for r, m, l, f in agg["routes"]],
        "module_edges": edges,
        "modules": modules,
    }

    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "py-graph.json"), "w", encoding="utf-8") as fh:
        json.dump(graph, fh, ensure_ascii=False, indent=1)

    # ---------------- markdown ----------------
    L = []
    L.append("# Python semantic layer")
    L.append("")
    L.append("| metric | value |")
    L.append("|---|---|")
    L.append("| modules | %d |" % agg["files"])
    L.append("| LOC | %d |" % agg["total_loc"])
    L.append("| classes | %d |" % agg["classes"])
    L.append("| functions | %d |" % agg["functions"])
    L.append("| internal edges | %d |" % len(edges))
    L.append("| net calls | %d |" % agg["net_calls"])
    L.append("| process spawns | %d |" % agg["proc_calls"])
    L.append("| db connects | %d |" % agg["db_calls"])
    L.append("| file writes | %d |" % agg["writes"])
    L.append("| parse failures | %d |" % len(parse_fail))
    L.append("")

    L.append("## Third-party imports")
    L.append("")
    L.append(", ".join("`%s`(%d)" % (k, v) for k, v in third.most_common(40)))
    L.append("")

    if agg["urls"]:
        L.append("## External endpoints (literal)")
        L.append("")
        for u in agg["urls"]:
            L.append("- `%s`" % u)
        L.append("")

    if agg["routes"]:
        L.append("## HTTP routes declared")
        L.append("")
        L.append("| route | method | file:line |")
        L.append("|---|---|---|")
        for r, m, l, f in agg["routes"]:
            L.append("| `%s` | %s | %s:%s |" % (r, m, f, l))
        L.append("")

    if agg["env_keys"]:
        L.append("## Config keys")
        L.append("")
        L.append(", ".join("`%s`" % k for k in agg["env_keys"]))
        L.append("")

    if agg["secrets"]:
        L.append("## Secret-shaped literals")
        L.append("")
        for s in agg["secrets"]:
            L.append("- `%s`" % s)
        L.append("")

    with open(os.path.join(out_dir, "py-report.md"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(L))

    print("py-graph.json + py-report.md ->", out_dir)
    print("modules=%d loc=%d third_party=%d edges=%d routes=%d"
          % (agg["files"], agg["total_loc"], len(third), len(edges), len(agg["routes"])))


if __name__ == "__main__":
    main()