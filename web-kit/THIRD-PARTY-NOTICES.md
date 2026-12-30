# Third-party notices — web-kit

This web-kit contains code and data copied from two MIT-licensed projects
(the user asked to reuse whatever can legally be reused: "cái gì ăn cắp được
ăn cắp đi"). The original license files and copied sources are kept under
`third_party/`; the full MIT terms are reproduced below.

| Project | Copyright | Commit copied | License | What was reused |
|---|---|---|---|---|
| [RCVolus/lol-pick-ban-ui](https://github.com/RCVolus/lol-pick-ban-ui) | (c) 2020 Riot Community Volunteers | `6ee10241fdea37c17d5d5ff38115c00689ce2fc7` | MIT | `recordings/tournament-draft.json` → `fixtures/tournament-draft.json`; LCU types and `backend/state/converter.ts` as the reference for `lib/draft.cjs` (`fromLcuSession`). Other recordings + types are archived under `third_party/lol-pick-ban-ui/`. |
| [shoronpou/lol-broadcast-jp](https://github.com/shoronpou/lol-broadcast-jp) | (c) 2026 shoronpou | `1c5573fbc1356404f7026107ddd6bd8fd0984fbf` | MIT | `src/server/draft.ts` → ported to `lib/draft-machine.cjs`; `draft-fixture.ts` + `tests/draft.test.ts` → ported to `test/manual-draft*.test.cjs`; `draft-http.ts` → `/api/draft/*` shape. Reference files (`lcu.ts`, `liveclient.ts`, `cooldown-reader.ts`, `overlay/draft.*`) are archived under `third_party/lol-broadcast-jp/`. |

## Sources with NO license (internal use only)

These three sources have no license that would allow copying; their code/UI was
copied or ported at the project owner's explicit request and must stay
**internal** (do not publish or redistribute until the authors permit it):

- **McJanrey/Chud-Hud-Manager** — `"license": "UNLICENSED"`, no LICENSE file.
  Under `third_party/chud-hud-manager/`; ports live in `lib/fields-chud.cjs`,
  `lib/draft-history.cjs`.
- **KJHelgason/shark-league-broadcast** — no LICENSE file. Under
  `third_party/shark-league-broadcast/`; ports live in `lib/vision.cjs` and
  `lib/gold-reader.cjs`.
- **LoL HUD Overlay** (lolhud.penguinwokrs.app) — closed-source app 1.3.2. Under
  `third_party/lol-hud-overlay/` and `public/lol-hud-overlay*/` (the overlay UI
  served at `/lol-hud-overlay/` and `/lol-hud-overlay-nocam/`).

The untouched copy (for diffing) lives in `third_party/lol-hud-overlay/web/` and
`third_party/chud-hud-manager/` / `third_party/shark-league-broadcast/`. See
`third_party/README.md` for the exact file list and commits.

---

## MIT License — RCVolus/lol-pick-ban-ui

Copyright (c) 2020 Riot Community Volunteers

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## MIT License — shoronpou/lol-broadcast-jp

Copyright (c) 2026 shoronpou

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
