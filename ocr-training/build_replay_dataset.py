"""Extract replay frames (viper clips) into a fresh dataset.

Why: the old OCR dataset came from an LCK broadcast clip (different HUD layout,
copyrighted broadcast). The replay clips (game-data/sample-video/clips,
1920x1080, normal in-game spectator HUD) are the correct source for the HUD
reader we actually ship.

ffmpeg resolution order: --ffmpeg <path>  >  $env:HUD_FFMPEG  >  PATH.
A failed extraction raises instead of being silently skipped.

Output: ocr-training/dataset-replay/frames/*.png + frames.json (no labels yet).
Run:    python build_replay_dataset.py [--step 3] [--ffmpeg C:\\path\\ffmpeg.exe]
"""
import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLIPS = ROOT / "game-data" / "sample-video" / "clips"
OUT = Path(__file__).resolve().parent / "dataset-replay"


def find_ffmpeg(explicit: str | None) -> str:
    for cand in (explicit, os.environ.get("HUD_FFMPEG"), shutil.which("ffmpeg")):
        if cand and Path(cand).is_file():
            return str(cand)
    raise SystemExit(
        "ffmpeg not found. Install it on PATH, set HUD_FFMPEG, or pass --ffmpeg <path>."
    )


def extract(ffmpeg: str, clip: Path, t: float, dst: Path) -> None:
    proc = subprocess.run(
        [ffmpeg, "-y", "-hide_banner", "-loglevel", "error",
         "-ss", f"{t:.2f}", "-i", str(clip), "-frames:v", "1", str(dst)],
        capture_output=True,
        text=True,
    )
    if proc.returncode != 0 or not dst.is_file():
        raise SystemExit(f"ffmpeg failed for {clip.name} @ {t}s: {proc.stderr.strip()[:300]}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--step", type=float, default=3.0, help="seconds between frames")
    ap.add_argument("--ffmpeg", default=None, help="path to ffmpeg.exe")
    ap.add_argument("--end", type=float, default=14.0, help="last timestamp to sample")
    args = ap.parse_args()

    ffmpeg = find_ffmpeg(args.ffmpeg)
    frames_dir = OUT / "frames"
    frames_dir.mkdir(parents=True, exist_ok=True)
    index = []
    for clip in sorted(CLIPS.glob("viper-seg-*.mp4")):
        t = 0.5
        while t < args.end:
            dst = frames_dir / f"{clip.stem}_{t:05.1f}.png"
            if not dst.is_file():
                extract(ffmpeg, clip, t, dst)
            index.append({"clip": clip.name, "t": t, "frame": dst.name})
            t += args.step
    (OUT / "frames.json").write_text(json.dumps(index, indent=2), encoding="utf-8")
    print(f"frames: {len(index)} -> {frames_dir}")


if __name__ == "__main__":
    main()
