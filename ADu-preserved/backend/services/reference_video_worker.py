"""Launched only by an explicit extension job, never imported by the application."""
import os
from pathlib import Path
import sys


def main() -> None:
    packages, action, checkpoint = sys.argv[1:4]
    sys.path.insert(0, packages)
    import torch
    from reshot import RunConfig, run
    if action == "check":
        # Validate both wheel compatibility and the checkpoint without running inference.
        torch.load(checkpoint, map_location="cpu", weights_only=True)
        print("ready", flush=True)
        return
    source, output, ffmpeg = sys.argv[4:7]
    # Resolve the app's existing bundled FFmpeg without downloading a second copy.
    import reshot.io as video
    from reshot.reporter import StderrReporter
    video.ffmpeg_binary = lambda: ffmpeg
    os.environ["HF_HUB_OFFLINE"] = "1"
    run(RunConfig(input=Path(source), output=Path(output), checkpoint=Path(checkpoint),
                  model="small", quality="fast", target="seedance", control="depth"),
        reporter=StderrReporter())


if __name__ == "__main__":
    main()
