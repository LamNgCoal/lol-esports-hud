# Build per-character and whole-crop real-time training samples from the LCK clip.
# Labels are from the observed video timeline (17:30 at 0s ... 17:48 at 17.9s; kills 4/4; gold clock).
# Also creates synthetic samples with the same label schema.
import cv2, json, random, io, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter

root = Path('lol-esports-hud')
out = root / 'ocr-training'
regions = {
    'game_clock': (934, 78, 62, 26),
    'blue_kills': (878, 18, 44, 36),
    'red_kills': (998, 18, 44, 36),
    'blue_gold': (760, 26, 78, 30),
    'red_gold': (1084, 26, 78, 30),
}
labels_real = {
    't00.0.png': {'game_clock':'17:30','blue_kills':'4','red_kills':'4','blue_gold':'30.5K','red_gold':'32.0K'},
    't01.0.png': {'game_clock':'17:31','blue_kills':'4','red_kills':'4','blue_gold':'30.6K','red_gold':'32.1K'},
    't02.0.png': {'game_clock':'17:32','blue_kills':'4','red_kills':'4','blue_gold':'30.6K','red_gold':'32.2K'},
    't05.0.png': {'game_clock':'17:35','blue_kills':'4','red_kills':'4','blue_gold':'30.7K','red_gold':'32.3K'},
    't07.0.png': {'game_clock':'17:37','blue_kills':'4','red_kills':'4','blue_gold':'30.7K','red_gold':'32.3K'},
    't10.0.png': {'game_clock':'17:40','blue_kills':'4','red_kills':'4','blue_gold':'30.8K','red_gold':'32.4K'},
    't13.0.png': {'game_clock':'17:43','blue_kills':'4','red_kills':'4','blue_gold':'30.9K','red_gold':'32.5K'},
    't15.0.png': {'game_clock':'17:45','blue_kills':'4','red_kills':'4','blue_gold':'30.9K','red_gold':'32.6K'},
    't17.0.png': {'game_clock':'17:47','blue_kills':'4','red_kills':'4','blue_gold':'31.0K','red_gold':'32.6K'},
    '17.9.png': {'game_clock':'17:48','blue_kills':'4','red_kills':'4','blue_gold':'31.1K','red_gold':'32.7K'},
}
# fix key typo if present
labels_real['t17.9.png'] = labels_real.pop('17.9.png')
(out / 'dataset' / 'labels_real.json').write_text(json.dumps(labels_real, indent=2), encoding='utf-8')

# Crop extraction from real frames -> dataset/real/<field>_<name>.png
real_dir = out / 'dataset' / 'real'
real_dir.mkdir(parents=True, exist_ok=True)
for name, lab in labels_real.items():
    fr = cv2.imread(str(out / 'dataset' / name))
    if fr is None: print('missing frame', name); continue
    for field, (x, y, w, h) in regions.items():
        crop = fr[y:y+h, x:x+w]
        cv2.imwrite(str(real_dir / f'{field}__{name}'), crop)

# ------------------- Synthetic training set -------------------
# Generate per-field crops with realistic fonts, colors, blur, noise and jitter.
rng = random.Random(7319)
np.random.seed(7319)
font_paths = []
for fn in ['bahnschrift.ttf','segoeuib.ttf','arialbd.ttf','calibrib.ttf','verdanab.ttf','tahomabd.ttf','trebucbd.ttf','consolab.ttf']:
    p = Path('C:/Windows/Fonts') / fn
    if p.exists(): font_paths.append(str(p))
if not font_paths:
    raise SystemExit('no fonts found')

def gen_string(field):
    if field == 'game_clock':
        m = rng.randint(0, 59)
        s = rng.randint(0, 59)
        return f'{m:02d}:{s:02d}' if rng.random() < 0.8 else f'{m}:{s:02d}'
    if field in ('blue_kills', 'red_kills'):
        return str(rng.randint(0, 29))
    # gold: 0.5K to 99.9K in variants
    val = rng.uniform(0.5, 99.9)
    style = rng.random()
    if style < 0.65:
        return f'{val:.1f}K'
    elif style < 0.8:
        return f'{val:.1f}k'
    elif style < 0.95:
        return f'{val:.2f}K'
    return f'{val:.2f}k'

def make_crop(field, text):
    sizes = {'game_clock': (62, 26), 'blue_kills': (44, 36), 'red_kills': (44, 36), 'blue_gold': (78, 30), 'red_gold': (78, 30)}
    w, h = sizes[field]
    W, H = w * 4, h * 4  # 4x upscale for training/inference consistency
    # dark purple broadcast background with gradient + noise
    bg_palette = [(18, 8, 52), (12, 8, 42), (30, 8, 64), (55, 10, 40), (12, 18, 62), (40, 8, 32), (20, 10, 78), (8, 14, 36)]
    bg = rng.choice(bg_palette)
    ygrad = np.linspace(0.85, 1.15, H)[:, None, None]
    arr = np.clip(np.array(bg, dtype=np.float32)[None, None, :] * ygrad + np.random.normal(0, rng.uniform(2, 8), (H, W, 3)), 0, 255).astype(np.uint8)
    img = Image.fromarray(arr[..., ::-1])  # RGB -> BGR? PIL uses RGB
    d = ImageDraw.Draw(img)
    # text color: mostly white, sometimes pink/blue-ish
    col = rng.choice([(245, 245, 255), (255, 255, 255), (230, 235, 255), (255, 225, 240), (235, 230, 255)])
    # font size relative to crop height * 4
    size = int(H * rng.uniform(0.55, 0.80))
    for attempt in range(12):
        font = ImageFont.truetype(rng.choice(font_paths), size)
        bb = d.textbbox((0, 0), text, font=font)
        tw, th = bb[2]-bb[0], bb[3]-bb[1]
        if tw <= W - 20 and th <= H - 14: break
        size = int(size * 0.88)
    else:
        font = ImageFont.truetype(font_paths[0], max(12, int(H*0.5)))
        bb = d.textbbox((0, 0), text, font=font); tw, th = bb[2]-bb[0], bb[3]-bb[1]
    x = rng.randint(max(4, 8), max(8, W - tw - 8)) if tw < W - 16 else (W - tw)//2
    y = rng.randint(max(2, 4), max(4, H - th - 6)) if th < H - 12 else (H - th)//2
    d.text((x - bb[0], y - bb[1]), text, font=font, fill=col)
    # augmentation: slight blur, brightness, contrast, compression
    if rng.random() < 0.7:
        img = img.filter(ImageFilter.GaussianBlur(rng.uniform(0.2, 1.6)))
    if rng.random() < 0.6:
        a = np.asarray(img).astype(np.float32)
        a = np.clip(a * rng.uniform(0.80, 1.15) + rng.uniform(-10, 10), 0, 255).astype(np.uint8)
        img = Image.fromarray(a)
    # add fake scanline/noise
    if rng.random() < 0.3:
        a = np.asarray(img).astype(np.int16) + np.random.normal(0, rng.uniform(3, 12), (H, W, 3)).astype(np.int16)
        img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    buf = io.BytesIO()
    img.save(buf, format='JPEG', quality=rng.randint(40, 96)); buf.seek(0)
    img = Image.open(buf).convert('RGB')
    return img

syn_dir = out / 'dataset' / 'synthetic'
if syn_dir.exists():
    for f in syn_dir.glob('*.png'): f.unlink()
syn_dir.mkdir(parents=True, exist_ok=True)
syn_labels = []
counts = {'game_clock': 1800, 'blue_kills': 900, 'red_kills': 900, 'blue_gold': 1600, 'red_gold': 1600}
for field, n in counts.items():
    for i in range(n):
        text = gen_string(field)
        name = f'{field}_{i:05d}.png'
        make_crop(field, text).save(syn_dir / name)
        syn_labels.append({'file': f'synthetic/{name}', 'field': field, 'text': text})
(out / 'dataset' / 'labels_synthetic.jsonl').write_text('\n'.join(json.dumps(x) for x in syn_labels), encoding='utf-8')
print('real labels', len(labels_real), 'real crops', len(list(real_dir.glob('*.png'))), 'synthetic', len(syn_labels))
