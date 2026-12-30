# HUD common (hud/)

Một cổng chung cho LoL + Liên Quân Mobile:

- http://127.0.0.1:3088/ — dashboard
- http://127.0.0.1:3088/lol/ — HUD LMHT
- http://127.0.0.1:3088/aov/ — HUD Liên Quân

```powershell
cd hud
node server.cjs
# hoặc chạy hud\start.cmd
```

Gateway tự chạy nền `hud/lol` (7880) và `hud/aov` (7900), và mount dùng chung:
- `/game-data/*` → `../game-data/*`
- `/obj-icons/*` → `hud/lol/public/obj-icons/*`

Có thể đổi cổng bằng `PORT`, `LOL_PORT`, `AOV_PORT`. Tắt tự spawn bằng `HUD_NO_SPAWN=1`.

- `/lol/draft/` — Draft kit (LCU / thủ công / replay), overlay thử nghiệm.
