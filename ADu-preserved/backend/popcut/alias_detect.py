"""别名/重复实体检测 —— 出片率头号杀手「别名炸库」的数据侧根因检测器。

痛点(两 agent 交叉验证):LLM 把「陈总 / 陈副总 / 老陈」当不同角色 → 前端自动建多个
AssetEntry → 各生各的参考图 → 同一角色跨镜引用不同图 → 外观漂移。长剧本发生率 20-30%。

#2(全集自检 prompt)在生成侧堵;本模块在**数据侧**扫已落库工程,产出两类提示:
  · alias_clusters —— 疑似指同一实体的名字簇(去敬称/括注后共享内核 或 互为子串)
  · orphan_refs   —— shotCards 里引用了、但 assetEntries 没有对应条目的名字(会触发自动建条目)

确定性纯函数(无 LLM),保守判定避免误杀。可接 ``/api/popcut/detect-aliases`` 与 lint 提示。
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field

from popcut._json_typing import JsonDict, as_str, dict_list, first_list
from popcut.at_refs import extract_at_ref_names

# 敬称/身份前后缀:剥掉后比对"内核"。中文短剧高频。
_STRIP_PREFIXES: tuple[str, ...] = ("老", "小", "大", "阿")
_STRIP_SUFFIXES: tuple[str, ...] = (
    "副总", "总监", "总经理", "经理", "处长", "科长", "局长", "董事长", "董",
    "总", "主任", "队长", "组长", "老师", "医生", "护士", "警官", "先生", "女士", "太太",
)
_PAREN_RE = re.compile(r"[（(][^）)]*[)）]")
_CORE_MIN = 2          # 共享内核最短长度(避免单字误并)


def normalize_name(name: str) -> str:
    """去括注 + 去敬称前后缀,得到比对用「内核」。"""
    core = _PAREN_RE.sub("", name).strip()
    changed = True
    while changed and core:
        changed = False
        for suf in _STRIP_SUFFIXES:
            if len(core) > len(suf) and core.endswith(suf):
                core = core[: -len(suf)]
                changed = True
                break
    for pre in _STRIP_PREFIXES:
        if len(core) > len(pre) and core.startswith(pre):
            core = core[len(pre):]
            break
    return core.strip()


@dataclass
class AliasCluster:
    core: str                       # 共享内核
    names: list[str] = field(default_factory=list["str"])

    def to_dict(self) -> dict[str, object]:
        return {"core": self.core, "names": sorted(self.names)}


@dataclass
class AliasReport:
    alias_clusters: list[AliasCluster] = field(default_factory=list["AliasCluster"])
    orphan_refs: list[str] = field(default_factory=list["str"])

    @property
    def has_findings(self) -> bool:
        return bool(self.alias_clusters or self.orphan_refs)

    def to_dict(self) -> dict[str, object]:
        return {
            "hasFindings": self.has_findings,
            "aliasClusters": [c.to_dict() for c in self.alias_clusters],
            "orphanRefs": sorted(self.orphan_refs),
        }


def find_alias_clusters(names: list[str]) -> list[AliasCluster]:
    """把名字按"去敬称内核相同 或 互为子串"聚成簇,只返回 size≥2 的簇。"""
    uniq = sorted({n.strip() for n in names if n.strip()})
    # 并查集:索引
    parent = list(range(len(uniq)))

    def find(i: int) -> int:
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    def union(i: int, j: int) -> None:
        parent[find(i)] = find(j)

    cores = [normalize_name(n) for n in uniq]
    for i in range(len(uniq)):
        for j in range(i + 1, len(uniq)):
            ci, cj = cores[i], cores[j]
            same_core = bool(ci) and bool(cj) and ci == cj and len(ci) >= _CORE_MIN
            # 互为子串(内核层面,长度≥2),如 "陈建国" vs "陈建国（成年）"→内核同;"林薇" vs "林薇薇"
            substr = (len(ci) >= _CORE_MIN and len(cj) >= _CORE_MIN
                      and (ci in cj or cj in ci))
            if same_core or substr:
                union(i, j)

    groups: dict[int, list[str]] = {}
    for idx, name in enumerate(uniq):
        groups.setdefault(find(idx), []).append(name)

    clusters: list[AliasCluster] = []
    for members in groups.values():
        if len(members) >= 2:
            core = min((normalize_name(m) for m in members if normalize_name(m)),
                       key=len, default=members[0])
            clusters.append(AliasCluster(core=core, names=members))
    clusters.sort(key=lambda c: c.core)
    return clusters


def _collect_referenced_names_by_category(
    pc: JsonDict,
    category_by_name: dict[str, str],
) -> dict[str, set[str]]:
    """按资产类别收集引用，避免把「林清」和「林清的房间」判成别名。

    ``characters / props / scene`` 自带类别；description 的 ``@图N`` 若能精确
    命中名册就沿用资产类别，否则归入 unknown（仍会进入孤儿引用报告）。
    """
    out: dict[str, set[str]] = {
        "character": set(), "scene": set(), "prop": set(), "unknown": set(),
    }
    eps = dict_list(pc.get("episodes"))
    lists = [dict_list(e.get("shotCards")) for e in eps] if eps else [dict_list(pc.get("shotCards"))]
    for cards in lists:
        for c in cards:
            for n in first_list(c.get("characters")):
                if as_str(n).strip():
                    out["character"].add(as_str(n).strip())
            for n in first_list(c.get("props")):
                if as_str(n).strip():
                    out["prop"].add(as_str(n).strip())
            sc = as_str(c.get("scene")).strip()
            if sc:
                out["scene"].add(sc)
            for m in extract_at_ref_names(as_str(c.get("description"))):
                name = m.strip()
                if name:
                    out.setdefault(category_by_name.get(name, "unknown"), set()).add(name)
    return out
def detect_aliases(pc: JsonDict) -> AliasReport:
    """整工程别名/重复检测；只在同一资产类别内聚类，跨类别同词根不误杀。"""
    assets = dict_list(pc.get("assetEntries"))
    asset_names = {as_str(a.get("name")).strip() for a in assets if as_str(a.get("name")).strip()}
    category_by_name = {
        as_str(a.get("name")).strip(): as_str(a.get("category")).strip() or "unknown"
        for a in assets if as_str(a.get("name")).strip()
    }
    asset_names_by_category: dict[str, set[str]] = {}
    for name, category in category_by_name.items():
        asset_names_by_category.setdefault(category, set()).add(name)
    referenced_by_category = _collect_referenced_names_by_category(pc, category_by_name)
    referenced: set[str] = set()
    for names in referenced_by_category.values():
        referenced.update(names)

    clusters: list[AliasCluster] = []
    categories = set(asset_names_by_category) | set(referenced_by_category)
    for category in sorted(categories):
        names = asset_names_by_category.get(category, set()) | referenced_by_category.get(category, set())
        clusters.extend(find_alias_clusters(sorted(names)))
    clusters.sort(key=lambda cluster: (cluster.core, cluster.names))
    orphans = sorted(n for n in referenced if n not in asset_names)
    return AliasReport(alias_clusters=clusters, orphan_refs=orphans)


__all__ = [
    "normalize_name", "find_alias_clusters", "detect_aliases",
    "AliasCluster", "AliasReport",
]
