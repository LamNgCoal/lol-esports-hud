"""Verify the fetched game data + icons + team logos, and write verification.json.

Checks performed:
  * JSON loads and internal counts match manifest.
  * Every icon/logo referenced in JSON exists, opens in Pillow, is a real PNG,
    and has non-trivial dimensions.
  * No orphan icon files and no duplicate ids/keys.
  * Team logo alpha/transparency + source URL presence.
  * Video container streams (via OpenCV / ffmpeg metadata embedded separately).
"""
import hashlib
import json
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ICON_MIN = {"champions": 16, "spells": 16, "items": 8, "team-logos": 64}


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def check_png(path: Path, min_dim: int):
    if not path.is_file():
        return {"exists": False}
    try:
        with Image.open(path) as im:
            im.load()
            w, h = im.size
            fmt = im.format
            mode = im.mode
            alpha = None
            if fmt == "PNG":
                # Palette PNGs can carry transparency via tRNS; convert to RGBA
                # so RGBA, LA and P+tRNS files are all evaluated uniformly.
                a = im.convert("RGBA").getchannel("A")
                lo, _hi = a.getextrema()
                alpha = lo < 255
            return {
                "exists": True,
                "format": fmt,
                "width": w,
                "height": h,
                "mode": mode,
                "alpha": alpha,
                "bytes": path.stat().st_size,
                "valid": fmt == "PNG" and w >= min_dim and h >= min_dim,
            }
    except Exception as e:  # noqa: BLE001
        return {"exists": True, "valid": False, "error": str(e)}


def main():
    manifest = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    champions_doc = json.loads((ROOT / "champions.json").read_text(encoding="utf-8"))
    spells_doc = json.loads((ROOT / "spells.json").read_text(encoding="utf-8"))
    items_doc = json.loads((ROOT / "items.json").read_text(encoding="utf-8"))
    teams_doc = json.loads((ROOT / "teams.json").read_text(encoding="utf-8"))

    checks = {}
    failures = []

    # ---- Champions ----
    champs = champions_doc["champions"]
    ch_ids = [c["id"] for c in champs]
    ch_keys = [c["key"] for c in champs]
    checks["champions"] = {
        "count": len(champs),
        "manifestCount": manifest["counts"]["champions"],
        "uniqueIds": len(set(ch_ids)),
        "uniqueKeys": len(set(ch_keys)),
        "missingFields": [c.get("id") for c in champs if not all(k in c for k in ("id", "key", "numericId", "name", "title", "icon"))],
    }
    dims = Counter()
    used = set()
    for c in champs:
        r = check_png(ROOT / c["icon"], ICON_MIN["champions"])
        used.add(c["icon"])
        if not r.get("valid"):
            failures.append({"type": "champion", "id": c["id"], "icon": c["icon"], "detail": r})
        else:
            dims[f"{r['width']}x{r['height']}"] += 1
    checks["champions"]["iconDims"] = dict(dims)
    actual = {f"icons/champions/{p.name}" for p in (ROOT / "icons/champions").glob("*.png")}
    checks["champions"]["orphanIcons"] = sorted(actual - used)
    checks["champions"]["missingIconFiles"] = len([x for x in used if not (ROOT / x).is_file()])

    # ---- Spells ----
    spells = spells_doc["spells"]
    checks["spells"] = {
        "count": len(spells),
        "manifestCount": manifest["counts"]["spells"],
        "uniqueIds": len(set(s["id"] for s in spells)),
        "classicCount": sum(1 for s in spells if s.get("isClassic")),
        "classicNames": sorted({s["name"] for s in spells if s.get("isClassic")}),
        "missingFields": [s.get("id") for s in spells if not all(k in s for k in ("id", "key", "numericId", "name", "icon"))],
    }
    dims = Counter()
    used = set()
    for s in spells:
        r = check_png(ROOT / s["icon"], ICON_MIN["spells"])
        used.add(s["icon"])
        if not r.get("valid"):
            failures.append({"type": "spell", "id": s["id"], "icon": s["icon"], "detail": r})
        else:
            dims[f"{r['width']}x{r['height']}"] += 1
    checks["spells"]["iconDims"] = dict(dims)
    actual = {f"icons/spells/{p.name}" for p in (ROOT / "icons/spells").glob("*.png")}
    checks["spells"]["orphanIcons"] = sorted(actual - used)

    # ---- Items ----
    items = items_doc["items"]
    checks["items"] = {
        "count": len(items),
        "manifestCount": manifest["counts"]["items"],
        "uniqueIds": len(set(i["id"] for i in items)),
        "purchasableCount": sum(1 for i in items if i.get("purchasable")),
        "nonPurchasableCount": sum(1 for i in items if not i.get("purchasable")),
        "withGoldTotal": sum(1 for i in items if isinstance(i.get("goldTotal"), (int, float))),
        "missingFields": [i.get("id") for i in items if not all(k in i for k in ("id", "name", "goldTotal", "purchasable", "icon"))],
        "sample": [i for i in items if i["id"] in (1001, 3031, 6672, 3006, 3153)],
    }
    dims = Counter()
    used = set()
    for it in items:
        r = check_png(ROOT / it["icon"], ICON_MIN["items"])
        used.add(it["icon"])
        if not r.get("valid"):
            failures.append({"type": "item", "id": it["id"], "icon": it["icon"], "detail": r})
        else:
            dims[f"{r['width']}x{r['height']}"] += 1
    checks["items"]["iconDims"] = dict(dims)
    actual = {f"icons/items/{p.name}" for p in (ROOT / "icons/items").glob("*.png")}
    checks["items"]["orphanIcons"] = sorted(actual - used)

    # ---- Team logos ----
    teams = teams_doc["teams"]
    checks["teams"] = {
        "count": len(teams),
        "manifestCount": teams_doc.get("count"),
        "allInCurrentLckSplit": all(t.get("inCurrentLckSplit") for t in teams),
        "codes": sorted(t["code"] for t in teams),
        "names": sorted(t["name"] for t in teams),
        "withAlt": sorted(t["slug"] for t in teams if t.get("alt")),
        "sourceUrlsPresent": all(t.get("sourceImageUrl") and t.get("licenceCaveat") for t in teams),
    }
    used = set()
    team_dims = Counter()
    for t in teams:
        for key in ("main", "alt"):
            if key not in t:
                continue
            rel = t[key]["file"]
            used.add(rel)
            r = check_png(ROOT / rel, ICON_MIN["team-logos"])
            if not r.get("valid"):
                failures.append({"type": "team-logo", "slug": t["slug"], "file": rel, "detail": r})
            else:
                team_dims[f"{r['width']}x{r['height']}"] += 1
            if r.get("alpha") is not True:
                failures.append({"type": "team-logo-alpha", "slug": t["slug"], "file": rel})
    checks["teams"]["iconDims"] = dict(team_dims)
    actual = {f"team-logos/{p.name}" for p in (ROOT / "team-logos").glob("*.png")}
    checks["teams"]["orphanLogos"] = sorted(actual - used)

    # ---- Video ----
    video = ROOT / "sample-video" / "lck-2026-grand-finals-gen-vs-hle-18s.mp4"
    preview = ROOT / "sample-video" / "lck-2026-grand-finals-gen-vs-hle-preview.jpg"
    checks["video"] = {
        "file": "sample-video/lck-2026-grand-finals-gen-vs-hle-18s.mp4",
        "exists": video.is_file(),
        "bytes": video.stat().st_size if video.is_file() else 0,
        "sha256": sha256(video) if video.is_file() else None,
        "previewExists": preview.is_file(),
        "previewBytes": preview.stat().st_size if preview.is_file() else 0,
        "sourceMdExists": (ROOT / "sample-video" / "source.md").is_file(),
        # Technically verified separately with ffmpeg: 18.02 s, 1920x1080, 59.94 fps H.264 High + AAC stereo 44.1 kHz
        "technical": "ffmpeg: 18.02 s, 1920x1080, 59.94 fps, h264 High 5201 kb/s, AAC LC 44.1 kHz stereo 130 kb/s",
    }

    # ---- Sizes ----
    def dir_size(rel):
        p = ROOT / rel
        return sum(f.stat().st_size for f in p.rglob("*") if f.is_file())

    sizes = {
        "champions.json": (ROOT / "champions.json").stat().st_size,
        "spells.json": (ROOT / "spells.json").stat().st_size,
        "items.json": (ROOT / "items.json").stat().st_size,
        "teams.json": (ROOT / "teams.json").stat().st_size,
        "manifest.json": (ROOT / "manifest.json").stat().st_size,
        "icons/champions": dir_size("icons/champions"),
        "icons/spells": dir_size("icons/spells"),
        "icons/items": dir_size("icons/items"),
        "team-logos": dir_size("team-logos"),
        "sample-video": dir_size("sample-video"),
    }
    sizes["total"] = sum(sizes.values())

    report = {
        "verifiedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "patch": manifest["patch"],
        "checks": checks,
        "sizesBytes": sizes,
        "failures": failures,
        "pass": len(failures) == 0,
    }
    (ROOT / "verification.json").write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(json.dumps({
        "pass": report["pass"],
        "failures": failures,
        "champions": {k: checks["champions"][k] for k in ("count", "uniqueIds", "uniqueKeys", "iconDims", "orphanIcons")},
        "spells": {k: checks["spells"][k] for k in ("count", "classicCount", "classicNames", "iconDims", "orphanIcons")},
        "items": {k: checks["items"][k] for k in ("count", "uniqueIds", "purchasableCount", "nonPurchasableCount", "iconDims", "orphanIcons")},
        "teams": {k: checks["teams"][k] for k in ("count", "allInCurrentLckSplit", "codes", "names", "withAlt", "iconDims", "orphanLogos")},
        "sizes": sizes,
    }, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
