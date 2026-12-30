# Generate synthetic OCR training crops for on-screen digits and clock/gold strings.
# Output: dataset/synthetic/*.png + labels.jsonl
import cv2, numpy as np, random, json, os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
root = Path('lol-esports-hud/ocr-training')
out = root/'dataset'/'synthetic'
out.mkdir(parents=True, exist_ok=True)
rng = random.Random(4207)
np.random.seed(4207)
fonts = []
for name in ['bahnschrift.ttf','segoeuib.ttf','arialbd.ttf','calibrib.ttf','verdana.ttf','tahomabd.ttf','trebucbd.ttf','consolab.ttf']:
    for base in [Path('C:/Windows/Fonts')]:
        p = base/name
        if p.exists(): fonts.append(str(p))
print('fonts', fonts)
labels = []
def make_text_crop(text, kind):
    W,H = 270,90
    # random background dark/purple/red/blue/green / fraction of background samples
    bg_choices = [(12,8,40),(24,6,60),(55,8,72),(20,10,90),(40,5,35),(10,30,25),(8,15,55),(65,15,20)]
    bg = rng.choice(bg_choices)
    arr = np.full((H,W,3), bg, dtype=np.uint8)
    # add noise/gradient/texture
    noise = np.random.normal(0, rng.uniform(0,6), arr.shape).astype(np.int16)
    arr = np.clip(arr.astype(np.int16)+noise,0,255).astype(np.uint8)
    img = Image.fromarray(arr[:,:,::-1])  # RGB
    draw = ImageDraw.Draw(img)
    font = ImageFont.truetype(rng.choice(fonts), rng.randint(28,42))
    # color white mostly, sometimes pink-ish/blue-ish for red side/gold difference
    col = rng.choice([(245,245,255),(255,255,255),(235,230,255),(255,225,240),(225,235,255)])
    # random text placement and scale to fit
    bbox = draw.textbbox((0,0), text, font=font)
    tw,th = bbox[2]-bbox[0], bbox[3]-bbox[1]
    if tw > W-20 or th > H-18:
        scale = min((W-20)/max(tw,1),(H-18)/max(th,1))
        size = max(18, int(rng.randint(28,42)*scale))
        font = ImageFont.truetype(rng.choice(fonts), size)
        bbox = draw.textbbox((0,0), text, font=font); tw,th = bbox[2]-bbox[0], bbox[3]-bbox[1]
    x = rng.randint(8, max(8,W-tw-8)); y = rng.randint(6, max(6,H-th-10))
    draw.text((x-bbox[0], y-bbox[1]), text, font=font, fill=col)
    # JPEG noise + blur + brightness
    if rng.random() < 0.6:
        img = img.filter(ImageFilter.GaussianBlur(rng.uniform(0.2,1.0)))
    if rng.random() < 0.5:
        a = np.asarray(img).astype(np.float32)
        a = np.clip(a*rng.uniform(0.8,1.15)+rng.uniform(-6,6),0,255).astype(np.uint8)
        img = Image.fromarray(a)
    # resize jpeg-like artifact by save/load with quality
    q = rng.randint(35,92)
    import io
    buf=io.BytesIO(); img.save(buf,format='JPEG',quality=q); buf.seek(0); img=Image.open(buf).convert('RGB')
    return img

# String generators
def gen_clock():
    minute = rng.randint(0, 60); second = rng.randint(0,59)
    return f'{minute:02d}:{second:02d}' if rng.random()<0.6 else f'{minute:d}:{second:02d}'
def gen_gold():
    base = rng.choice(['K','k','',''])
    num = rng.uniform(0.5, 99.9)
    s = f'{num:.1f}' if rng.random()<0.8 else f'{num:.2f}'
    return s + base
def gen_int(maxn=20):
    return str(rng.randint(0,maxn))

counts = {'game_clock':350,'blue_kills':350,'red_kills':350,'blue_gold':400,'red_gold':400}
for kind,n in counts.items():
  for i in range(n):
    if kind == 'game_clock': text = gen_clock()
    elif kind in ('blue_kills','red_kills'): text = gen_int(20)
    else: text = gen_gold()
    img = make_text_crop(text, kind)
    name = f'{kind}_{i:04d}.png'
    img.save(out/name)
    labels.append({'file':f'synthetic/{name}','field':kind,'text':text})
(root/'dataset'/'labels_synthetic.jsonl').write_text('\n'.join(json.dumps(x) for x in labels),encoding='utf-8')
print('generated', len(labels), 'files in', out)
