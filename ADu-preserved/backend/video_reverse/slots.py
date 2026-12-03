"""A blueprint's slots: what a person fills to make the template theirs, and what stays with the template.

The idea of describing a template by its slots, checking it against a schema and printing one compact record
of everything needed to fill it comes from vvv (describe_template / validate_catalog, MIT); its JSON Schema checker
is used as is (third_party/vvv/schema.py). The slot kinds are ours: footage slots per shot (how long, what the
picture should be), text slots per title (the measured style, how many letters fit), and the music.

Two working rules shape what is written:
- only what has to change when the content changes is a slot (the footage, the words, the music); timing, colours,
  the font cycling and the bars are the template's and are listed under `fixed`;
- what was measured on the reference and what the slot asks for are kept apart (`measured` vs `asks`), so a reader
  can tell an observation from our reading of it.
(Both are common practice in reference-video breakdowns; no text or code of any is used.)
"""

from __future__ import annotations

from collections import Counter

from .third_party.vvv import schema as vvv_schema

VERSION = 1

_NUM = {"type": "number"}
_BOX = {"type": "array", "items": _NUM, "minItems": 4, "maxItems": 4}
SCHEMA = {
    "type": "object",
    "required": ["version", "footage", "groups", "text", "music", "fixed"],
    "properties": {
        "version": {"const": VERSION},
        "footage": {"type": "array", "minItems": 1, "items": {"$ref": "#/$defs/footage"}},
        "groups": {"type": "array", "items": {
            "type": "object", "required": ["id", "slots", "every_frames", "every_s"],
            "properties": {"id": {"type": "string"}, "slots": {"type": "array", "items": {"type": "string"}, "minItems": 2},
                           "every_frames": {"type": "integer", "minimum": 1}, "every_s": _NUM, "rule": {"type": "string"}}}},
        "text": {"type": "array", "items": {"$ref": "#/$defs/text"}},
        "captions": {"type": "array", "items": {"$ref": "#/$defs/caption"}},
        "music": {"type": "object", "required": ["required"],
                  "properties": {"required": {"type": "boolean"}, "bpm": {"type": ["number", "null"]},
                                 "downbeats": {"type": "array", "items": _NUM}}},
        "fixed": {"type": "array", "items": {"type": "string"}},
    },
    "$defs": {
        "footage": {
            "type": "object", "required": ["id", "shot", "role", "t0", "t1", "duration", "frames", "asks"],
            "additionalProperties": False,
            "properties": {
                "id": {"type": "string", "pattern": "^f[0-9]{2,}$"}, "shot": {"type": "integer", "minimum": 0},
                "role": {"enum": ["flash", "hold", "black"]}, "group": {"type": "string"},
                "t0": {**_NUM, "minimum": 0}, "t1": _NUM, "duration": {**_NUM, "exclusiveMinimum": 0},
                "frames": {"type": "integer", "minimum": 1},
                "measured": {"type": "object"},
                "asks": {"type": "object", "required": ["scale", "pace", "orientation", "min_source_s"],
                         "properties": {"scale": {"enum": ["wide", "close"]}, "pace": {"enum": ["calm", "any"]},
                                        "orientation": {"enum": ["landscape", "portrait", "any"]},
                                        "people": {"type": "boolean"}, "min_sky": _NUM, "min_source_s": _NUM,
                                        "unlike_previous": {"type": "boolean"}, "words": {"type": "string"}}},
                "transition_in": {"type": "object", "required": ["kind", "duration"],
                                  "properties": {"kind": {"enum": ["dissolve", "fade-in", "fade-out"]}, "duration": _NUM}},
                "camera": {"type": "object", "properties": {"source": {"enum": ["footage", "template", "none"]},
                                                            "loop": {"type": ["string", "null"], "pattern": "^[a-z-]+ [0-9.]+$"}}},
            },
        },
        "caption": {
            "type": "object", "required": ["id", "overlay", "box", "color", "line_height", "lines", "fits_chars"],
            "properties": {
                "id": {"type": "string", "pattern": "^c[0-9]+$"}, "overlay": {"type": "integer", "minimum": 0}, "box": _BOX,
                "color": {"type": "string", "pattern": "^#[0-9a-f]{6}$"}, "stroke": {"type": ["string", "null"]},
                "line_height": _NUM, "fits_chars": {"type": "integer", "minimum": 1},
                "lines": {"type": "array", "items": {"type": "object", "required": ["start", "end"],
                                                     "properties": {"start": _NUM, "end": _NUM}}},
            },
        },
        "text": {
            "type": "object", "required": ["id", "overlay", "box", "color", "appear", "until", "fits_chars"],
            "properties": {
                "id": {"type": "string", "pattern": "^t[0-9]+$"}, "overlay": {"type": "integer", "minimum": 0},
                "box": _BOX, "color": {"type": "string", "pattern": "^#[0-9a-f]{6}$"},
                "appear": _NUM, "until": _NUM, "fits_chars": {"type": "integer", "minimum": 1},
                "font": {"type": "object", "properties": {"cycles": {"type": "boolean"},
                                                          "cadence": {"type": "array", "items": {"type": "object"}},
                                                          "ends_on_black": {"type": "boolean"}}},
                "asks": {"type": "object"},
            },
        },
    },
}


def _hex(rgb) -> str:
    return "#%02x%02x%02x" % tuple(int(v) for v in rgb)


def build_slots(bp: dict) -> dict:
    """The slots section of a blueprint (shots carry `descriptor` and `wish` from analyze)."""
    fps = bp["source"]["fps"]
    shots, sections = bp["shots"], bp["sections"]
    footage, groups = [], []
    for s in shots:
        sec_i = next((i for i, x in enumerate(sections) if x["start"] - 1e-6 <= s["start"] < x["end"] - 1e-6), None)
        sec = sections[sec_i] if sec_i is not None else {"kind": "hold"}
        desc = s.get("descriptor")
        black = desc is None or (desc.get("brightness", 100) < 3 and not desc.get("faces"))
        role = "black" if black else "flash" if sec["kind"] == "flash" else "hold"
        wish = dict(s.get("wish") or {})
        asks = {"scale": wish.get("scale", "wide"), "pace": wish.get("pace", "any"), "orientation": wish.get("orientation", "landscape"),
                "min_source_s": round(s["duration"] + 0.2, 3)}
        if "people" in wish:
            asks["people"] = bool(wish["people"])
        if wish.get("min_sky"):
            asks["min_sky"] = wish["min_sky"]
        if role == "flash":
            asks["unlike_previous"] = True
        if wish.get("words"):
            asks["words"] = wish["words"]
        cam = s.get("camera") or {}
        entry = {"id": f"f{s['index'] + 1:02d}", "shot": s["index"], "role": role, "t0": s["start"], "t1": s["end"],
                 "duration": s["duration"], "frames": max(1, s["frames"]), "asks": asks}
        if role == "flash":
            entry["group"] = f"flash-{sec_i + 1}"
        if s.get("transition_in"):
            entry["transition_in"] = dict(s["transition_in"])
        if s.get("descriptor"):
            entry["measured"] = {k: v for k, v in s["descriptor"].items() if k in ("sky", "faces", "brightness", "colourful", "palette", "camera")}
        if cam:
            entry["camera"] = {"source": cam.get("source", "none"), "loop": cam.get("loop")}
        footage.append(entry)
    for i, sec in enumerate(sections):
        if sec["kind"] != "flash":
            continue
        ids = [f["id"] for f in footage if f.get("group") == f"flash-{i + 1}"]
        if len(ids) < 2:
            continue
        every = int(sec.get("every_frames") or max(1, round(sec["every"] * fps)))
        groups.append({"id": f"flash-{i + 1}", "slots": ids, "every_frames": every, "every_s": round(every / fps, 4),
                       "rule": f"one shot every {every} frames ({every / fps:.3f} s); more or fewer clips keep the rule, not the count"})
    text = []
    W, H = bp["source"]["width"], bp["source"]["height"]
    titles = [(i, o) for i, o in enumerate(bp["overlays"]) if o.get("kind", "title") == "title"]
    for k, (i, o) in enumerate(titles):
        x0, y0, x1, y1 = o["box"]
        height_px = max(1.0, (y1 - y0) * H)
        fits = max(1, int(round((x1 - x0) * W / (0.65 * height_px))))
        cycles = len(o.get("changes") or []) >= 3
        text.append({"id": f"t{k + 1}", "overlay": i, "box": list(o["box"]), "color": _hex(o["color"]),
                     "appear": o["appear"], "until": o["disappear"], "fits_chars": fits,
                     "font": {"cycles": cycles, "cadence": o.get("cadence") or [], "ends_on_black": bool(o.get("ends_on_black"))},
                     "asks": {"words": f"a short line, about {fits} letters or fewer at this size" + ("; its font changes on the cadence" if cycles else "")}})
    captions = []
    for i, o in enumerate(bp["overlays"]):
        if o.get("kind") != "caption":
            continue
        x0, y0, x1, y1 = o["box"]
        lh = max(0.005, o.get("line_height") or (y1 - y0))
        captions.append({"id": f"c{len(captions) + 1}", "overlay": i, "box": list(o["box"]), "color": _hex(o["color"]),
                         "stroke": _hex(o["stroke"]) if o.get("stroke") else None, "line_height": lh,
                         "fits_chars": max(1, int(round(0.9 * W / (1.0 * lh * H)))),
                         "lines": [{"start": l["start"], "end": l["end"]} for l in o.get("lines") or []]})
    m = bp.get("music") or {}
    music = {"required": False, "bpm": m.get("bpm"), "downbeats": m.get("downbeats") or []}
    fixed = ["shot lengths and order (the cut rhythm)", "when each title comes and goes, its colour and font cadence"]
    if bp.get("masks"):
        fixed.append("the letterbox bars and when they move")
    if captions:
        fixed.append("each caption line's time, place, colour and size (the words are yours: one --caption per line)")
    if bp.get("transitions"):
        fixed.append("the dissolves and fades and their lengths")
    if any(o.get("kind") == "watermark" for o in bp["overlays"]):
        fixed.append("watermarks of the reference are measured and never drawn")
    return {"version": VERSION, "footage": footage, "groups": groups, "text": text, "captions": captions, "music": music, "fixed": fixed}


def validate(slots: dict) -> list[str]:
    """Problems with a slots section, as 'SLOTS_INVALID: <path>: <reason>' (empty when it is fine)."""
    errs = [f"SLOTS_INVALID: {e}" for e in vvv_schema.errors(slots, SCHEMA)]
    for f in slots.get("footage", []):
        if isinstance(f, dict) and isinstance(f.get("t0"), (int, float)) and isinstance(f.get("t1"), (int, float)) and f["t1"] <= f["t0"]:
            errs.append(f"SLOTS_INVALID: $.footage[{f.get('id')}]: ends before it starts")
    ids = Counter(f.get("id") for f in slots.get("footage", []) if isinstance(f, dict))
    errs += [f"SLOTS_INVALID: $.footage: id {k} used {n} times" for k, n in ids.items() if n > 1]
    return errs


def describe(bp: dict) -> dict:
    """Everything needed to fill the template, in one compact record (a run of flash slots is one line)."""
    slots = bp.get("slots") or build_slots(bp)
    errs = validate(slots)
    by_group: dict[str, list[dict]] = {}
    for f in slots["footage"]:
        by_group.setdefault(f.get("group") or f["id"], []).append(f)
    footage = []
    for key, fs in by_group.items():
        f = fs[0]
        if len(fs) == 1 and f["role"] == "black":
            footage.append({"slot": f["id"], "role": "black", "seconds": f["duration"], "from": f["t0"], "asks": {"words": "nothing: the picture is black here"}})
        elif len(fs) == 1 and f["role"] == "hold":
            footage.append({"slot": f["id"], "role": "hold", "seconds": f["duration"], "from": f["t0"], "asks": f["asks"],
                            **({"camera": f["camera"]} if f.get("camera") else {})})
        else:
            g = next((g for g in slots["groups"] if g["id"] == key), {})
            wide = sum(x["asks"].get("scale") == "wide" for x in fs) / len(fs)
            people = sum(bool(x["asks"].get("people")) for x in fs) / len(fs)
            footage.append({"slots": f"{fs[0]['id']}–{fs[-1]['id']}", "role": f["role"], "count": len(fs), "from": f["t0"], "to": fs[-1]["t1"],
                            "rule": g.get("rule"),
                            "asks": {"unlike_previous": True, "orientation": f["asks"].get("orientation", "landscape"),
                                     "mix": {"wide": round(wide, 2), "people": round(people, 2)},
                                     "words": "a quick montage: every shot a different moment, none like the one before"}})
    return {
        "status": "failed" if errs else "passed", "errors": errs,
        "duration": bp["source"]["duration"], "fps": bp["source"]["fps"],
        "footage": footage,
        "text": [{"slot": t["id"], "color": t["color"], "from": t["appear"], "until": t["until"], "fits_chars": t["fits_chars"],
                  "font_cycles": t["font"]["cycles"], "asks": t["asks"]["words"]} for t in slots["text"]],
        "captions": [{"slot": c["id"], "lines": len(c["lines"]), "color": c["color"], "outline": c["stroke"], "fits_chars": c["fits_chars"],
                      "times": [[l["start"], l["end"]] for l in c["lines"]],
                      "asks": f"{len(c['lines'])} caption lines in order (one --caption each), about {c['fits_chars']} characters or fewer"}
                     for c in slots.get("captions", [])],
        "transitions": [{"at": s["start"], "kind": s["transition_in"]["kind"], "seconds": s["transition_in"]["duration"]}
                        for s in bp["shots"] if s.get("transition_in")],
        "music": slots["music"], "fixed": slots["fixed"],
        "next": "adu-motion reverse build <blueprint.json> --assets <dir> " + " ".join(f'--text "…{t["id"]}"' for t in slots["text"])
                + "".join(f' --caption "…" ×{len(c["lines"])}' for c in slots.get("captions", [])) + " --music <audio> --out <project>",
    }


def main(argv: list[str] | None = None) -> int:
    import argparse
    import json
    from pathlib import Path
    ap = argparse.ArgumentParser(prog="video_reverse describe")
    ap.add_argument("blueprint", type=Path)
    a = ap.parse_args(argv)
    from .analyze import load_blueprint
    bp = load_blueprint(a.blueprint)
    out = describe(bp)
    out = {"ok": out["status"] == "passed", **out}
    print(json.dumps(out, ensure_ascii=False, indent=1))
    return 0 if out["status"] == "passed" else 1
