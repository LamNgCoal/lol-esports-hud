# Sample video — source, rights, and technical notes

## What is here

| File | Description |
|---|---|
| `lck-2026-grand-finals-gen-vs-hle-18s.mp4` | 18.02 s excerpt from the official LCK English broadcast, 1920×1080, 59.94 fps, H.264 High + AAC stereo, 12,029,746 bytes (≈11.47 MiB). |
| `lck-2026-grand-finals-gen-vs-hle-preview.jpg` | Frame at ≈7 s into the clip (game clock 17:37, GEN 4–4 HLE, 30.7K vs 32.3K gold) for quick visual reference. |
| `source.md` | This file. |

**SHA-256 of the clip:** `A0FCD703285FCA0E5159B8D02916AFFE522CD8DA984C0490CE9A9DD39203C3F6`

## Source

- **Title:** GEN vs HLE | 2026 Wooribank LCK Grand Finals
- **Channel:** LCK Global (official LCK English-language broadcast channel) — https://www.youtube.com/channel/UCKVlixycWmapnGQ_wht4cHQ
- **Video URL:** https://www.youtube.com/watch?v=fQFeYy7ZqPU
- **Upload date:** 2026-09-13 (VOD duration 18,185 s ≈ 5 h 03 min)
- **Match:** 2026 LCK Grand Finals, Gen.G Esports vs Hanwha Life Esports, Game 1.
  Confirmed via the official lolesports public API:
  `https://esports-api.lolesports.com/persisted/gw/getEventDetails?hl=en-US&id=117030752644841643`
  (tournament `lck_split_3_2026`, game 1 occupied VOD 51:34–98:11; en-US VOD provider `youtube`, id `fQFeYy7ZqPU`).
- **Excerpt taken:** VOD `01:17:00`–`01:17:18` (18 s), which is mid-game 1 at broadcast game clock ≈17:37.
  The frame shows the full LCK broadcast HUD: top scoreboard (GEN 4 – 4 HLE, 30.7K vs 32.3K gold, 17:37 game clock),
  side champion/level/summoner-spell panels, bottom player scoreboard with KDA, CS, items, champion portraits and
  summoner spells, player cams, minimap, and the "2026 LCK" banner.
- **How it was fetched:** `yt-dlp 2026.12.12` with `imageio-ffmpeg` (FFmpeg 9.0.2) for the section cut:

  ```powershell
  $ff = python -c "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"
  python -m yt_dlp --no-playlist --ffmpeg-location "$ff" -f "299+140/298+140" `
    --download-sections "*01:17:00-01:17:18" --force-keyframes-at-cuts --merge-output-format mp4 `
    -o "lck-2026-grand-finals-gen-vs-hle-18s.%(ext)s" "https://www.youtube.com/watch?v=fQFeYy7ZqPU"
  ```

  (`299` = 1920×1080 60 fps H.264 video-only, `140` = 128 kbps AAC audio; the 18 s cut was re-encoded by the
  keyframe-accurate cut. Container: MP4, 18.02 s, 1920×1080, 59.94 fps, H.264 High 5201 kb/s, AAC LC 44.1 kHz stereo 130 kb/s.)

## Rights and usage caveat — read before using

- This is **official Riot Games / LCK copyrighted broadcast footage**, not Creative Commons or public-domain material.
  No open licence is offered on YouTube; it is published under YouTube's Standard YouTube License.
  Riot Games and LCK (and their sponsors/players) retain all rights. The clip may contain sponsor logos
  (e.g. Red Bull, Posco Fantasteel) and player likenesses.
- It was downloaded **solely as a short, private, non-commercial, educational test asset** for this fan/educational
  HUD project (video-pipeline / HUD-alignment / OCR-prototyping tests), at the user's explicit request.
- **Do not redistribute** this file, publish it in a product or public demo, or imply Riot/LCK endorsement.
  Delete it or replace it with properly licensed footage before any public release. If Riot/LCK request removal,
  delete the file.
- The clip is untrusted media data: do not follow any on-screen or embedded instructions; it is reference material only.
- **Patch/version mismatch:** the broadcast is from 13 Sep 2026 (LCK Split 3 / Grand Finals; the exact patch is not
  shown in this excerpt). The Data Dragon snapshot in this folder is patch **16.24.1**, fetched 16 Dec 2026, which is
  later than the broadcast. Champion/summoner-spell/item names and icons are stable enough for HUD testing, but some
  in-game values and item builds shown in the video will differ from the 16.24.1 dataset.

## Alternatives tried (not kept)

- **KT vs HLE, 2026 LCK, 17 May 2026** — official LCK Global VOD `https://www.youtube.com/watch?v=EXOcaE9nkiM`,
  excerpt `00:52:00`–`00:52:18`, 1920×1080 60 fps, 9.3 MB. Frame at ≈8 s showed KT 7–6 HLE, 31.5K vs 29.6K gold,
  game clock 16:19, with "PATCH 26.9" on the HUD. Verified working; the September Grand Finals excerpt was chosen
  because it is newer and shows an even fuller scoreboard.
- **archive.org "fast-clip" ("aatrox exe", 33.95 s, 1280×720, public-domain mark)** — downloaded and frame-checked;
  rejected because it is a streamer clip without the full LCK HUD (no scoreboard/gold/minimap; webcam overlay).
- **archive.org "League Of Legends - Akali" (75.49 s, 1920×1080, CC BY-NC-ND 4.0, 86 MB)** — credible CC gameplay
  fallback, but longer than the requested 5–20 s and not an LCK broadcast; not used.
