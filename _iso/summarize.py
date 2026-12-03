#!/usr/bin/env python3
"""Stage-2 digest for a REA evidence bundle.

Reads out/rea-facts.json and writes out/summary.json + out/summary.md.
Schema-tolerant: unknown sections degrade to counts instead of failing.
"""
import json
import os
import re
import sys
from collections import Counter, defaultdict

INTEREST_KEY = re.compile(
    r"(channel|endpoint|route|url|uri|scheme|host|path|key|storage|pattern|origin|src|target)$",
    re.I,
)
CAP = 60


def scalar(v):
    return isinstance(v, (str, int, float, bool))


def walk_props(node, bucket, prefix):
    for obs in node.get("observations") or []:
        if not isinstance(obs, dict):
            continue
        props = obs.get("properties")
        if not isinstance(props, dict):
            continue
        for k, v in props.items():
            if scalar(v) and INTEREST_KEY.search(k):
                bucket[prefix + k].add(str(v))
            elif isinstance(v, dict):
                for kk, vv in v.items():
                    if scalar(vv) and INTEREST_KEY.search(kk):
                        bucket[prefix + k + "." + kk].add(str(vv))


def top(counter, n=CAP):
    return [{"value": k, "count": v} for k, v in counter.most_common(n)]


def main():
    facts_path = sys.argv[1]
    out_dir = os.path.dirname(facts_path)

    size = os.path.getsize(facts_path)
    with open(facts_path, "r", encoding="utf-8") as fh:
        doc = json.load(fh)

    nr = doc.get("normalized_result") or {}
    stats = nr.get("statistics") or {}
    summary = nr.get("summary") or {}
    graph = nr.get("graph") or {}
    sem = nr.get("semantic_graph") or {}
    routes = nr.get("route_inventory") or {}

    nodes = graph.get("nodes") or []
    edges = graph.get("edges") or []

    kind_hist = Counter(n.get("kind", "?") for n in nodes)
    rel_hist = Counter(r.get("relation", "?") for r in sem.get("relations") or [])
    res_hist = Counter(r.get("resolution", "?") for r in sem.get("relations") or [])

    facts = defaultdict(set)
    for n in nodes:
        walk_props(n, facts, n.get("kind", "?") + ":")
    facts = {k: sorted(v, key=lambda s: (len(s), s))[:CAP] for k, v in facts.items()}

    # electron boundary: only rows that are non-zero or structurally meaningful
    electron = {k: v for k, v in summary.items() if not isinstance(v, dict)}
    ipc = summary.get("ipc") or {}

    limitations = []
    for src in (doc.get("limitations"), nr.get("limitations"), graph.get("limitations")):
        for item in src or []:
            if item not in limitations:
                limitations.append(item)

    subject = doc.get("subject") or {}
    provider = doc.get("provider") or {}

    # prefer the original repo name recorded by iso.ps1 over the sandbox leaf ("src")
    label = subject.get("name")
    manifest_path = os.path.join(out_dir, os.pardir, "manifest.json")
    if os.path.exists(manifest_path):
        try:
            with open(manifest_path, "r", encoding="utf-8") as fh:
                mf = json.load(fh)
            label = mf.get("slug") or label
        except Exception:
            pass

    digest = {
        "evidence": {
            "evidence_id": doc.get("evidence_id"),
            "evidence_format": doc.get("evidence_format"),
            "provider": provider.get("id"),
            "provider_name": provider.get("name"),
            "operation": doc.get("operation"),
            "authority": doc.get("authority"),
            "confidence": doc.get("confidence"),
            "facts_bytes": size,
        },
        "subject": {
            "name": label,
            "identity": subject.get("identity"),
            "local_path": subject.get("local_path"),
        },
        "integrity": {
            "root_artifact_sha256": nr.get("root_artifact_sha256"),
            "inventory_manifest_id": nr.get("inventory_manifest_id"),
            "inventory_graph_sha256": nr.get("inventory_graph_sha256"),
            "integrity_contradictions": nr.get("integrity_contradictions") or [],
        },
        "scale": {
            "statistics": stats,
            "application_graph": {
                "nodes": len(nodes),
                "edges": len(edges),
                "node_kinds": dict(kind_hist.most_common()),
                "coverage": graph.get("coverage"),
            },
            "semantic_graph": {
                "nodes": len(sem.get("nodes") or []),
                "relations": len(sem.get("relations") or []),
                "relation_kinds": dict(rel_hist.most_common(30)),
                "resolutions": dict(res_hist.most_common()),
                "coverage": sem.get("coverage"),
            },
        },
        "electron_boundary": {"scalars": electron, "ipc": ipc},
        "routes": {
            "statistics": routes.get("statistics"),
            "coverage": routes.get("coverage"),
            "sources": len(routes.get("sources") or []),
            "routes": len(routes.get("routes") or []),
        },
        "extracted_properties": facts,
        "limitations": limitations,
    }

    with open(os.path.join(out_dir, "summary.json"), "w", encoding="utf-8") as fh:
        json.dump(digest, fh, ensure_ascii=False, indent=2)

    # ---------------- markdown ----------------
    L = []
    L.append("# REA digest - %s" % (label or "?"))
    L.append("")
    L.append("| field | value |")
    L.append("|---|---|")
    L.append("| evidence_id | `%s` |" % doc.get("evidence_id"))
    L.append("| provider | %s (`%s`) |" % (provider.get("name"), provider.get("id")))
    L.append("| operation | %s |" % doc.get("operation"))
    L.append("| authority / confidence | %s / %s |" % (doc.get("authority"), doc.get("confidence")))
    L.append("| subject | `%s` |" % (subject.get("local_path"),))
    L.append("| facts size | %.1f MB |" % (size / 1048576.0))
    L.append("")
    L.append("## Integrity")
    L.append("")
    L.append("- root sha256 `%s`" % nr.get("root_artifact_sha256"))
    L.append("- manifest `%s`" % nr.get("inventory_manifest_id"))
    contra = nr.get("integrity_contradictions") or []
    L.append("- integrity contradictions: **%d**%s" % (len(contra), "" if not contra else " -> " + json.dumps(contra, ensure_ascii=False)[:300]))
    L.append("")
    L.append("## Scale")
    L.append("")
    if stats:
        L.append("| statistic | value |")
        L.append("|---|---|")
        for k, v in stats.items():
            L.append("| %s | %s |" % (k, v))
        L.append("")
    L.append("| graph | nodes | edges/relations |")
    L.append("|---|---|---|")
    L.append("| application | %d | %d |" % (len(nodes), len(edges)))
    L.append("| semantic | %d | %d |" % (len(sem.get("nodes") or []), len(sem.get("relations") or [])))
    L.append("")
    if kind_hist:
        L.append("Node kinds: " + ", ".join("`%s`=%d" % (k, v) for k, v in kind_hist.most_common(20)))
        L.append("")
    if rel_hist:
        L.append("Relation kinds: " + ", ".join("`%s`=%d" % (k, v) for k, v in rel_hist.most_common(20)))
        L.append("")

    nz = {k: v for k, v in electron.items() if isinstance(v, (int, float)) and v}
    nipc = {k: v for k, v in ipc.items() if isinstance(v, (int, float)) and v}
    if nz or nipc:
        L.append("## Electron boundary")
        L.append("")
        L.append("| key | value |")
        L.append("|---|---|")
        for k, v in nz.items():
            L.append("| %s | %s |" % (k, v))
        for k, v in nipc.items():
            L.append("| ipc.%s | %s |" % (k, v))
        L.append("")

    if facts:
        L.append("## Extracted properties")
        L.append("")
        for k in sorted(facts):
            vals = facts[k]
            head = ", ".join("`%s`" % v.replace("|", "\\|") for v in vals[:12])
            more = "" if len(vals) <= 12 else " (+%d more)" % (len(vals) - 12)
            L.append("- **%s** (%d): %s%s" % (k, len(vals), head, more))
        L.append("")

    if limitations:
        L.append("## Limitations (verbatim)")
        L.append("")
        for item in limitations:
            L.append("- %s" % item)
        L.append("")

    with open(os.path.join(out_dir, "summary.md"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(L))

    print("summary.json + summary.md written to", out_dir)
    print("node kinds:", dict(kind_hist.most_common(8)))
    print("property groups:", len(facts), "limitations:", len(limitations))


if __name__ == "__main__":
    main()