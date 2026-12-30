# Third-party notices — web-kit

Phần code/dữ liệu MIT được tham chiếu trong web-kit:

| Project | Copyright | Commit | License | Nội dung dùng |
|---|---|---|---|---|
| [RCVolus/lol-pick-ban-ui](https://github.com/RCVolus/lol-pick-ban-ui) | (c) 2020 Riot Community Volunteers | `6ee10241fdea37c17d5d5ff38115c00689ce2fc7` | MIT | `recordings/tournament-draft.json` → `fixtures/tournament-draft.json`; LCU types/converter làm tài liệu tham chiếu cho `lib/draft.cjs`. |
| [shoronpou/lol-broadcast-jp](https://github.com/shoronpou/lol-broadcast-jp) | (c) 2026 shoronpou | `1c5573fbc1356404f7026107ddd6bd8fd0984fbf` | MIT | `src/server/draft.ts` → `lib/draft-machine.cjs`; draft fixture/test → `test/manual-draft*.test.cjs`; `draft-http.ts` → `/api/draft/*`. |

Không còn lưu hoặc redistribute source copy dưới `third_party/`. Các module/UI từ nguồn không có giấy phép (Chud-Hud-Manager, shark-league-broadcast, LoL HUD Overlay) đã bị xoá khỏi cây và lịch sử Git.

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
