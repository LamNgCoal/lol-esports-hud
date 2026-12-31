#!/usr/bin/env python3
"""PP-OCRv5 ROI worker for LoL / AOV HUD.

Reads frames from an image/video/window, OCRs every ROI declared in rois.json,
parses the text, and POSTs the HUD JSON payload to the local game API.

The recognizer is PP-OCRv5 (SVTR/CTC) and works on whole text lines/ROIs; it
does not split glyphs, so strings such as 17:30, 88.1k and 614(12464) stay intact.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path
from typing import Any, Iterable

import cv2
import numpy as np
import requests

HERE = Path(__file__).resolve().parent
DEFAULT_ROIS = HERE / "rois.json"
DEFAULT_MODELS = HERE / "models"

DEFAULT_APIS = {
    "lol": "http://127.0.0.1:3088/lol/api/ocr",
    "aov": "http://127.0.0.1:3088/aov/api/ocr",
}


def load_rois(path: Path, game: str) -> dict[str, Any]:
    data = json.loads(path.read_text(encoding="utf-8"))
    ref = data.get("reference", [1920, 1080])
    game_cfg = data["games"][game]
    return {"reference": ref, **game_cfg}


def build_engine(models_dir: Path):
    # Imported lazily so --help works without OCR dependencies installed.
    from rapidocr import RapidOCR
    from rapidocr.utils.typings import EngineType, LangDet, LangRec, ModelType, OCRVersion

    params = {
        "Global.model_root_dir": str(models_dir),
        "Global.use_cls": False,
        "Global.text_score": 0.30,
        "Det.engine_type": EngineType.ONNXRUNTIME,
        "Det.ocr_version": OCRVersion.PPOCRV5,
        "Det.model_type": ModelType.MOBILE,
        "Det.lang_type": LangDet.MULTI,
        "Rec.engine_type": EngineType.ONNXRUNTIME,
        "Rec.ocr_version": OCRVersion.PPOCRV5,
        "Rec.model_type": ModelType.MOBILE,
        "Rec.lang_type": LangRec.LATIN,
    }
    return RapidOCR(params=params)


def ocr_text(engine, crop: np.ndarray, det: bool) -> tuple[str, float]:
    """Return (joined_text, min_score). det=False is recognition-only for a
    tightly cropped single-line ROI (still CRNN/SVTR+CTC, no glyph split)."""
    if crop.size == 0:
        return "", 0.0
    try:
        res = engine(crop, use_det=det, use_cls=False, use_rec=True)
    except Exception:
        return "", 0.0
    txts = getattr(res, "txts", None) or []
    scores = getattr(res, "scores", None) or []
    if not txts:
        return "", 0.0
    score = min(float(s) for s in scores) if scores else 0.0
    return " ".join(str(t) for t in txts).strip(), score


def parse_gold(text: str) -> int | None:
    m = re.search(r"(\d+(?:\.\d+)?)\s*[kK]", text)
    if not m:
        return None
    return int(round(float(m.group(1)) * 1000))


def parse_gold_paren(text: str) -> int | None:
    # 614(12464) -> 12464. Prefer the number inside parentheses (the field
    # requested for per-player gold diff), tolerate a missing closing ')'.
    m = re.search(r"\(\s*(\d{1,6})", text)
    if m:
        return int(m.group(1))
    m = re.search(r"\d+\s*[\(（]\s*(\d{1,6})", text)
    if m:
        return int(m.group(1))
    return None


def parse_int(text: str) -> int | None:
    m = re.search(r"\d+", text)
    return int(m.group(0)) if m else None


def parse_clock(text: str) -> str | None:
    m = re.search(r"(\d{1,2})\s*[:：]\s*(\d{2})", text)
    if not m:
        return None
    return f"{int(m.group(1)):02d}:{m.group(2)}"


def parse_stage(text: str) -> str | None:
    m = re.search(r"(\d+\s*[-–]\s*\d+)", text)
    return re.sub(r"\s+", "", m.group(1)).replace("–", "-") if m else None


def parse_text(text: str) -> str:
    return " ".join(text.split())


PARSERS = {
    "gold": parse_gold,
    "gold_paren": parse_gold_paren,
    "int": parse_int,
    "clock": parse_clock,
    "stage": parse_stage,
    "text": parse_text,
}


def scale_rect(roi: dict[str, Any], shape: tuple[int, int], ref: list[int]) -> tuple[int, int, int, int]:
    h, w = shape[:2]
    sx, sy = w / ref[0], h / ref[1]
    x = int(round(roi["x"] * sx))
    y = int(round(roi["y"] * sy))
    rw = max(1, int(round(roi["w"] * sx)))
    rh = max(1, int(round(roi["h"] * sy)))
    x = max(0, min(w - 1, x))
    y = max(0, min(h - 1, y))
    rw = min(rw, w - x)
    rh = min(rh, h - y)
    return x, y, rw, rh


def ocr_region(engine, image: np.ndarray, roi: dict[str, Any], ref: list[int]) -> Any:
    parser = PARSERS.get(roi.get("parser", "text"), parse_text)
    rows = int(roi.get("rows") or 1)
    step = float(roi.get("step") or 0)
    det = bool(roi.get("det", False))

    values: list[Any] = []
    for row in range(rows):
        r = dict(roi)
        r["y"] = float(roi["y"]) + row * step
        x, y, w, h = scale_rect(r, image.shape, ref)
        crop = image[y:y + h, x:x + w]
        if crop.size == 0:
            values.append(None)
            continue
        # Numeric ROIs are small (60x27 etc.); upscale 2x before the line
        # recognizer to give the CTC head enough height.
        if w < 120 and h < 50:
            crop = cv2.resize(crop, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
        text, _score = ocr_text(engine, crop, det)
        values.append(parser(text))
    return values if rows > 1 else values[0]


def build_payload(game: str, image: np.ndarray, cfg: dict[str, Any], engine, source: str, include_optional: bool = False) -> dict[str, Any]:
    ref = cfg["reference"]
    parsed: dict[str, Any] = {}
    raw: list[dict[str, Any]] = []

    for roi in cfg.get("regions", []):
        if roi.get("optional") and not include_optional:
            continue
        value = ocr_region(engine, image, roi, ref)
        target = roi.get("target") or roi.get("id")
        parsed[target] = value
        raw.append({"id": roi.get("id"), "target": target, "value": value})

    if game == "lol":
        # Do not send "bars": [] here: HP/mana/ult/spell bars come from the
        # browser vision reader. The server preserves its last bars when this
        # field is omitted; an empty array would clear them.
        payload: dict[str, Any] = {"source": source}
        for key in ("goldBlue", "goldRed", "blueKills", "redKills", "gameClock"):
            if parsed.get(key) is not None:
                payload[key] = parsed[key]
        arrays = {
            "playerGoldBlue": parsed.get("playerGoldBlue"),
            "playerGoldRed": parsed.get("playerGoldRed"),
            "csBlue": parsed.get("csBlue"),
            "csRed": parsed.get("csRed"),
        }
        if all(isinstance(v, list) and len(v) == 5 for v in arrays.values()):
            payload.update(arrays)
        # Names are not part of the LoL OCR contract; keep them for callers
        # that inspect the raw payload or use a future names endpoint.
        for key in ("namesBlue", "namesRed"):
            if parsed.get(key):
                payload[key] = parsed[key]
        payload["_raw"] = raw
        return payload

    if game == "aov":
        values = {k: v for k, v in parsed.items() if v is not None}
        return {"source": source, "values": values, "_raw": raw}

    # valorant / tft: no HUD endpoint bound yet; return a generic OCR payload.
    return {"source": source, "game": game, "values": parsed, "_raw": raw}


def iter_frames(args) -> Iterable[np.ndarray]:
    if args.image:
        img = cv2.imread(str(args.image))
        if img is None:
            raise SystemExit(f"Cannot read image: {args.image}")
        yield img
        return
    if args.video:
        cap = cv2.VideoCapture(str(args.video))
        if not cap.isOpened():
            raise SystemExit(f"Cannot open video: {args.video}")
        every = max(1, int(round((cap.get(cv2.CAP_PROP_FPS) or 25) / args.fps)))
        idx = 0
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            if idx % every == 0:
                yield frame
                if args.once:
                    break
            idx += 1
        cap.release()
        return
    if args.source == "screen":
        try:
            import mss  # type: ignore
        except ImportError as e:
            raise SystemExit("Screen capture needs: pip install mss") from e
        with mss.mss() as sct:
            monitor = sct.monitors[args.monitor]
            while True:
                shot = np.array(sct.grab(monitor))[:, :, :3]
                # mss returns BGRA; slicing [:3] yields BGR, matching cv2.imread/VideoCapture
                yield shot
                if args.once:
                    break
                time.sleep(1.0 / max(0.1, args.fps))
    raise SystemExit("Use --image, --video, or --source screen")


def main() -> int:
    ap = argparse.ArgumentParser(description="PP-OCRv5 ROI worker")
    ap.add_argument("--game", choices=["lol", "aov", "valorant", "tft"], default="lol")
    ap.add_argument("--image")
    ap.add_argument("--video")
    ap.add_argument("--source", choices=["screen"], default=None)
    ap.add_argument("--monitor", type=int, default=1)
    ap.add_argument("--fps", type=float, default=2.0)
    ap.add_argument("--once", action="store_true")
    ap.add_argument("--rois", type=Path, default=DEFAULT_ROIS)
    ap.add_argument("--models", type=Path, default=DEFAULT_MODELS)
    ap.add_argument("--api", default=None, help="override target API URL")
    ap.add_argument("--full-table", action="store_true", help="also OCR optional bottom-table gold/CS and side names (27 inferences/frame instead of 5)")
    ap.add_argument("--dry-run", action="store_true", help="print payload, do not POST")
    args = ap.parse_args()

    cfg = load_rois(args.rois, args.game)
    engine = build_engine(args.models)
    api = args.api or cfg.get("api") or DEFAULT_APIS.get(args.game)

    for i, frame in enumerate(iter_frames(args)):
        payload = build_payload(args.game, frame, cfg, engine, "ocr-service", include_optional=args.full_table)
        if args.dry_run:
            print(json.dumps(payload, ensure_ascii=False))
        elif api:
            try:
                r = requests.post(api, json=payload, timeout=3)
                print(f"[{i}] POST {api} -> {r.status_code}")
            except Exception as e:
                print(f"[{i}] POST failed: {e}", file=sys.stderr)
        else:
            print(json.dumps(payload, ensure_ascii=False))
        if args.once and args.image:
            break
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
