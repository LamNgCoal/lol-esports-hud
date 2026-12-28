"""Convert/verify downloaded LCK team logos -> final PNGs + teams.json.

Uses Pillow only (already present in the environment). Rotates nothing; for
WebP/JPEG originals it converts to RGBA PNG; PNG originals are copied verbatim
when already PNG (so source pixels are untouched) and verified.
"""
import json
import shutil
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "team-logos" / "_raw"
TEAM_LOGOS = ROOT / "team-logos"


def probe(path: Path):
    with Image.open(path) as im:
        im.load()
        fmt = im.format
        w, h = im.size
        mode = im.mode
        has_alpha = mode in ("RGBA", "LA", "PA") or (
            mode == "P" and "transparency" in im.info
        )
        alpha_min = None
        transparent_ratio = None
        rgba = im.convert("RGBA")
        a = rgba.getchannel("A")
        lo, hi = a.getextrema()
        alpha_min = lo
        if lo < 255:
            hist = a.histogram()
            total = w * h
            transparent_ratio = round(sum(hist[:250]) / total, 4)
        return {
            "format": fmt,
            "width": w,
            "height": h,
            "mode": mode,
            "hasAlpha": has_alpha,
            "alphaMin": alpha_min,
            "transparentPixelRatio": transparent_ratio,
            "bytes": path.stat().st_size,
        }


def to_png(src: Path, dst: Path):
    """Copy PNG verbatim; convert other raster formats to RGBA PNG."""
    with Image.open(src) as im:
        im.load()
        fmt = im.format
        if fmt == "PNG":
            shutil.copyfile(src, dst)
            return "copied-png"
        if fmt == "WEBP":
            im.convert("RGBA").save(dst, format="PNG", optimize=True)
            return "converted-webp-to-png"
        if fmt in ("JPEG", "JPG"):
            im.convert("RGBA").save(dst, format="PNG", optimize=True)
            return "converted-jpeg-to-png"
        raise ValueError(f"Unexpected format {fmt} for {src}")


def main():
    meta = json.loads((RAW / "_meta.json").read_text(encoding="utf-8"))
    teams = []
    for rec in meta:
        entry = {
            "id": rec["id"],
            "slug": rec["lolesportsSlug"],
            "name": rec["name"],
            "code": rec["code"],
            "shortName": rec["shortName"],
            "aliases": rec["aliases"],
            "formerNames": rec["formerNames"],
            "league": "LCK",
            "region": "KOREA",
            "inCurrentLckSplit": rec["inCurrentLckSplit"],
            "source": "lolesports.com official team data (esports-api.lolesports.com / static.lolesports.com)",
            "sourceApiUrl": rec["apiTeamUrl"],
            "sourcePage": rec["sourcePage"],
            "sourceImageUrl": rec["imageUrl"],
            "file": f"team-logos/{rec['file']}",
            "note": rec["note"],
            "licenceCaveat": rec["licenceCaveat"],
        }
        raw_probe = probe(ROOT / rec["rawFile"])
        main_dst = TEAM_LOGOS / rec["file"]
        how = to_png(ROOT / rec["rawFile"], main_dst)
        main_info = probe(main_dst)
        if main_info["width"] < 64 or main_info["height"] < 64:
            raise SystemExit(f"Logo too small: {rec['slug']} {main_info}")
        entry["main"] = {"file": entry["file"], "conversion": how, **main_info}
        entry["originalFormat"] = raw_probe["format"]

        alt_raw = ROOT / rec["altRawFile"] if rec.get("altRawFile") else None
        # Skip the alt asset when lolesports publishes the identical bytes twice.
        if alt_raw and alt_raw.read_bytes() != (ROOT / rec["rawFile"]).read_bytes():
            alt_dst = TEAM_LOGOS / rec["altFile"]
            alt_how = to_png(ROOT / rec["altRawFile"], alt_dst)
            alt_info = probe(alt_dst)
            entry["alt"] = {"file": f"team-logos/{rec['altFile']}", "conversion": alt_how, **alt_info}
            entry["altSourceImageUrl"] = rec["altImageUrl"]
        teams.append(entry)

    teams.sort(key=lambda t: (t["name"].lower()))
    out = {
        "fetchedAt": __import__("datetime").datetime.now(__import__("datetime").timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "season": 2026,
        "league": "LCK",
        "leagueId": "98767991310872058",
        "tournamentId": "115548147890329817",
        "tournamentSlug": "lck_split_3_2026",
        "source": "Official lolesports team data: https://esports-api.lolesports.com/persisted/gw/getTeams?hl=en-US and https://esports-api.lolesports.com/persisted/gw/getStandings?hl=en-US&tournamentId=115548147890329817 (images hosted on https://static.lolesports.com/teams/).",
        "count": len(teams),
        "note": "Active LCK teams from the 2026 LCK season (all 10 teams appearing in lck_split_1/2/3_2026). Three teams were renamed/rebranded for 2026 versus the names in the original request: KIWOOM DRX (DRX), HANJIN BRION (OKSavingsBank BRION), DN SOOPers (DN Freecs). All are mapped via aliases. Main logo files are PNG; -alt files are the light-background variants where lolesports publishes one. 'main' and 'alt' objects include verified dimensions/alpha info. team-logos/_raw/ keeps the untouched source downloads for provenance.",
        "licenceNote": "All team logos are trademarks and/or copyrighted works of their respective organisations and sponsors; they are NOT open-licensed. Retrieved from official lolesports team data for non-commercial fan/educational use in a private HUD prototype (editorial/identification). Do not redistribute as product assets, do not imply endorsement, and obtain permission for any public/commercial use.",
        "teams": teams,
    }
    (ROOT / "teams.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for t in teams:
        m = t["main"]
        a = t.get("alt")
        print(
            f"{t['code']:4} {t['slug']:22} {t['file']:32} {m['width']}x{m['height']} {m['format']:4} "
            f"alpha={m['hasAlpha']} tr={m['transparentPixelRatio']} bytes={m['bytes']} ({m['conversion']})"
            + (f" | alt {a['width']}x{a['height']} {a['bytes']}B tr={a['transparentPixelRatio']}" if a else "")
        )


if __name__ == "__main__":
    main()
