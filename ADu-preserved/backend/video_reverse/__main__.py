import json
import sys

from .analyze import main as analyze_main

COMMANDS = {"analyze", "build", "describe", "template"}
USAGE = ("python -m video_reverse analyze <video> --out <dir> | build <blueprint.json> --assets <dir> … --out <project> | describe <blueprint.json>"
         " | template <blueprint.json> --id <slug> --name <name> --out <dir> [--title …]")


def main() -> int:
    """Every verb prints one JSON object on stdout; a failure too ({"ok": false, "error": …}, exit 1; wrong use: 2)."""
    if len(sys.argv) < 2 or sys.argv[1] not in COMMANDS:
        print(json.dumps({"ok": False, "error": "no such command", "usage": USAGE}))
        return 2
    cmd, rest = sys.argv[1], sys.argv[2:]
    from .camera_motion import stop_on_term
    stop_on_term()
    try:
        if cmd == "analyze":
            return analyze_main(rest)
        if cmd == "describe":
            from .slots import main as describe_main
            return describe_main(rest)
        if cmd == "template":
            from .template import main as template_main
            return template_main(rest)
        from .build import main as build_main
        return build_main(rest)
    except SystemExit as exc:  # argparse's usage errors (it printed why on stderr) and build's "no footage"
        if exc.code in (0, None):
            return 0
        print(json.dumps({"ok": False, "error": exc.code if isinstance(exc.code, str) else f"wrong use of {cmd}", "usage": USAGE}))
        return 1 if isinstance(exc.code, str) else 2
    except Exception as exc:  # noqa: BLE001 — said as JSON, the traceback on stderr
        import traceback
        traceback.print_exc()
        print(json.dumps({"ok": False, "error": f"{type(exc).__name__}: {exc}"}, ensure_ascii=False))
        return 1


raise SystemExit(main())
