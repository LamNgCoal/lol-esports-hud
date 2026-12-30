#!/usr/bin/env python3
"""Download every champion's ultimate icon (spellKey == "r") from CDragon.

Output:
  game-data/icons/ults/<alias>.png
  game-data/icons/ults/manifest.json
"""

from __future__ import annotations

import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "game-data" / "icons" / "ults"
MANIFEST = OUT / "manifest.json"

BASE = "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default"
SUMMARY = BASE + "/v1/champion-summary.json"
CHAMPION = BASE + "/v1/champions/{id}.json"
CDN_ULT = "https://cdn.communitydragon.org/latest/champion/{id}/ability-icon/R"

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "lol-esports-hud-ult-icons/1.0"})


def get_json(url: str):
    r = SESSION.get(url, timeout=30)
    r.raise_for_status()
    return r.json()


def one(champ: dict) -> dict | None:
    cid = int(champ.get("id", -1))
    if cid <= 0:
        return None
    alias = str(champ.get("alias") or champ.get("name") or cid)
    safe_alias = "".join(ch for ch in alias if ch.isalnum() or ch in "-_")
    if not safe_alias:
        safe_alias = str(cid)
    try:
        c = get_json(CHAMPION.format(id=cid))
        spells = c.get("spells") or []
        ult = next((s for s in spells if str(s.get("spellKey", "")).lower() == "r"), None)
        icon_path = (ult or {}).get("abilityIconPath")
        url = (BASE + icon_path.lstrip("/")) if icon_path else CDN_ULT.format(id=cid)
        r = SESSION.get(url, timeout=30)
        if r.status_code != 200 or not r.content.startswith(b"\x89PNG"):
            url = CDN_ULT.format(id=cid)
            r = SESSION.get(url, timeout=30)
            r.raise_for_status()
        OUT.mkdir(parents=True, exist_ok=True)
        (OUT / f"{safe_alias}.png").write_bytes(r.content)
        return {
            "id": cid,
            "name": champ.get("name") or alias,
            "alias": alias,
            "file": f"{safe_alias}.png",
            "url": url,
            "spellName": (ult or {}).get("name") or "",
            "spellKey": "r",
        }
    except Exception as e:
        print(f"WARN {cid} {alias}: {e}", file=sys.stderr)
        return None


def main() -> int:
    summary = get_json(SUMMARY)
    champs = [c for c in summary if int(c.get("id", -1)) > 0]
    print(f"champions: {len(champs)}", flush=True)
    OUT.mkdir(parents=True, exist_ok=True)
    items = []
    with ThreadPoolExecutor(max_workers=8) as ex:
        futs = [ex.submit(one, c) for c in champs]
        for i, f in enumerate(as_completed(futs), 1):
            item = f.result()
            if item:
                items.append(item)
            if i % 25 == 0:
                print(f"  {i}/{len(champs)}", flush=True)
    items.sort(key=lambda x: x["name"].lower())
    manifest = {
        "source": SUMMARY,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "count": len(items),
        "champions": items,
    }
    MANIFEST.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"downloaded: {len(items)} / {len(champs)} -> {OUT}")
    print(f"manifest: {MANIFEST}")
    return 0 if len(items) == len(champs) else 1


if __name__ == "__main__":
    raise SystemExit(main())
