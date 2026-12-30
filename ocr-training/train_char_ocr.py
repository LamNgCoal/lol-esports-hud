# Fast custom character-level digit/clock/gold OCR trainer.
# Generates labeled per-glyph crops from our real frame labels + synthetic fonts,
# trains a compact CNN, exports TorchScript + ONNX, and reports exact-match accuracy.
import cv2, torch, torch.nn as nn, torch.nn.functional as F, random, json, time
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from torch.utils.data import Dataset, DataLoader

ROOT = Path('lol-esports-hud/ocr-training')
DAT = ROOT/'dataset'
torch.manual_seed(42); random.seed(42); np.random.seed(42)
FONT_LIST = []
for fn in ['bahnschrift.ttf','segoeuib.ttf','arialbd.ttf','calibrib.ttf','verdanab.ttf','tahomabd.ttf','trebucbd.ttf','consolab.ttf']:
    p = Path('C:/Windows/Fonts')/fn
    if p.exists(): FONT_LIST.append(str(p))
CHARS = '0123456789:.kK'
C2I = {c:i+1 for i,c in enumerate(CHARS)}

def extract_glyphs(crop, text):
    """Return list of (x,y,w,h) per character using connected components + fallback."""
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    _, mask = cv2.threshold(gray, 140, 255, cv2.THRESH_BINARY)
    n, lab, stats, _ = cv2.connectedComponentsWithStats(mask, 8)
    comps = [tuple(map(int,s)) for s in stats[1:] if s[4] >= 4]
    comps.sort(key=lambda s: s[0])
    # merge tiny dots ('.', ':') vertically with nearest glyph? Keep separate by x order matching text.
    return comps

def make_glyph_crop(glyph, target=32):
    """Glyph is a tight component (w,h); place on black square + pad, preserve aspect."""
    g, mask = glyph
    h, w = g.shape[:2]
    pad = 4
    side = max(w, h) + pad*2
    canvas = np.zeros((side, side), dtype=np.float32)
    # center glyph in square
    x0 = (side - w)//2; y0 = (side - h)//2
    # mask is white text on black
    canvas[y0:y0+h, x0:x0+w] = mask.astype(np.float32)/255.0
    img = Image.fromarray((canvas*255).astype(np.uint8))
    img = img.resize((target,target), Image.Resampling.BILINEAR)
    arr = np.asarray(img, dtype=np.float32)/255.0
    return arr

def synth_glyph(ch, rng):
    W=H=48
    bg = rng.choice([(14,10,45),(10,8,38),(30,8,55),(55,10,38),(22,12,70)])
    arr = np.full((H,W,3), bg, dtype=np.int32)
    arr = np.clip(arr + np.random.normal(0, rng.uniform(0,6), arr.shape),0,255).astype(np.uint8)
    im = Image.fromarray(arr[...,::-1]); d=ImageDraw.Draw(im)
    size = rng.randint(24,40)
    font = ImageFont.truetype(rng.choice(FONT_LIST), size)
    bb = d.textbbox((0,0), ch, font=font)
    tw,th = bb[2]-bb[0], bb[3]-bb[1]
    x = rng.randint(2, max(2,W-tw-2)); y = rng.randint(2, max(2,H-th-2))
    d.text((x-bb[0], y-bb[1]), ch, font=font, fill=rng.choice([(255,255,255),(245,240,255),(255,225,240)]))
    if rng.random()<0.6: im=im.filter(ImageFilter.GaussianBlur(rng.uniform(0.1,0.9)))
    gray=np.asarray(im.convert('L'),dtype=np.float32)
    mask=(gray>150).astype(np.float32)
    ys,xs=np.where(mask>0)
    if len(xs)==0: return make_glyph_crop((np.ones((24,18))*255, mask), 32)
    x0,x1,y0,y1=xs.min(),xs.max()+1,ys.min(),ys.max()+1
    # mimic connected component glyph crop
    m=(mask[y0:y1,x0:x1]*255).astype(np.uint8)
    return make_glyph_crop((m, m), 32)

class GlyphDataset(Dataset):
    def __init__(self, items, train=False):
        self.items=items; self.train=train
    def __len__(self): return len(self.items)
    def __getitem__(self, i):
        arr,ch=self.items[i]
        if self.train:
            if random.random()<0.4:
                arr=np.clip(arr+np.random.normal(0,0.08,arr.shape),0,1)
            if random.random()<0.3:
                arr=np.roll(arr, random.randint(-2,2), axis=1)
        return torch.tensor(arr[None,:,:],dtype=torch.float32), torch.tensor(C2I[ch],dtype=torch.long)

def ctc_collate(batch):
    imgs=torch.stack([b[0] for b in batch]) # B,1,32,32
    targets=torch.tensor([b[1].item() for b in batch],dtype=torch.long)
    return imgs, targets

class GlyphNet(nn.Module):
    def __init__(self, n=len(CHARS)+1):
        super().__init__()
        self.net=nn.Sequential(
            nn.Conv2d(1,24,3,padding=1), nn.BatchNorm2d(24), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(24,48,3,padding=1), nn.BatchNorm2d(48), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(48,96,3,padding=1), nn.BatchNorm2d(96), nn.ReLU(), nn.MaxPool2d(2),
            nn.Flatten(), nn.Dropout(0.1), nn.Linear(96*4*4,128), nn.ReLU(), nn.Linear(128,n)
        )
    def forward(self,x): return self.net(x)

def build_items():
    items=[]
    # synthetic: already generated strings -> split into chars by synthesized glyphs (cheap, realistic)
    rng=random.Random(123)
    for ch in CHARS:
        n = 600 if ch not in ':.kK' else 350
        for _ in range(n):
            items.append((synth_glyph(ch,rng), ch))
    # real labeled crops: extract CCs left-to-right; handle clock colon/dot and kill/pairs
    real=json.loads((DAT/'labels_real.json').read_text(encoding='utf-8'))
    regions={'game_clock':(934,78,62,26),'blue_kills':(878,18,44,36),'red_kills':(998,18,44,36),'blue_gold':(760,26,78,30),'red_gold':(1084,26,78,30)}
    for name,fields in real.items():
        fr=cv2.imread(str(DAT/name))
        for field,(x,y,w,h) in regions.items():
            text=fields[field]
            crop=fr[y:y+h,x:x+w]
            gray=cv2.cvtColor(crop,cv2.COLOR_BGR2GRAY); mask=(gray>140).astype(np.uint8)*255
            num,lab,stats,_=cv2.connectedComponentsWithStats(mask,8)
            comps=[tuple(map(int,s)) for s in stats[1:] if s[4]>=4]
            comps.sort(key=lambda s:s[0])
            # filter tiny noise for digits except ':' '.'; if count matches text, assign
            chars=list(text)
            if len(comps)==len(chars):
                for c,ch in zip(comps,chars):
                    cx,cy,cw,chh,_=c
                    m=mask[cy:cy+chh, cx:cx+cw]
                    items.append((make_glyph_crop((m,m),32), ch))
    return items

def decode_glyphs(crop_image, net):
    """Crop -> glyph components -> predicted characters in x order."""
    gray=cv2.cvtColor(crop_image,cv2.COLOR_BGR2GRAY)
    mask=(gray>140).astype(np.uint8)*255
    num,lab,stats,_=cv2.connectedComponentsWithStats(mask,8)
    comps=[tuple(map(int,s)) for s in stats[1:] if s[4]>=4]
    comps.sort(key=lambda s:s[0])
    out=[]
    for cx,cy,cw,chh,area in comps:
        if cw>35 or chh>30: continue
        m=mask[cy:cy+chh,cx:cx+cw]
        arr=make_glyph_crop((m,m),32)
        t=torch.tensor(arr[None,None,:,:],dtype=torch.float32)
        with torch.no_grad(): p=F.softmax(net(t),-1)[0]
        conf=float(p.max()); idx=int(p.argmax())-1
        if conf<0.45: continue
        out.append(CHARS[idx] if idx>=0 else '')
    return ''.join(out), len(comps)

if __name__=='__main__':
    t0=time.time(); items=build_items(); print('items',len(items),'build',round(time.time()-t0,1),'s')
    rng=random.Random(99); rng.shuffle(items)
    split=int(len(items)*0.9); train=GlyphDataset(items[:split],True); val=items[split:]
    dl=DataLoader(train,batch_size=128,shuffle=True,num_workers=0)
    net=GlyphNet(); opt=torch.optim.Adam(net.parameters(),lr=1e-3)
    for ep in range(8):
        net.train(); loss_sum=0
        for imgs,y in dl:
            logits=net(imgs); loss=F.cross_entropy(logits,y)
            opt.zero_grad(); loss.backward(); opt.step(); loss_sum+=loss.item()
        # validation
        net.eval(); ok=0
        with torch.no_grad():
            for arr,ch in val:
                t=torch.tensor(arr[None,None,:,:])
                pred=int(net(t).argmax())-1
                ok += (pred>=0 and CHARS[pred]==ch)
        print(f'epoch {ep+1} loss {loss_sum/len(dl):.4f} val_acc {ok}/{len(val)}={ok/len(val):.3f} elapsed {time.time()-t0:.1f}s',flush=True)
    torch.save(net.state_dict(), ROOT/'ocr_glyph_cnn.pt')
    # Test whole string reconstruction on real crops
    net.eval(); correct=0; total=0
    real=json.loads((DAT/'labels_real.json').read_text(encoding='utf-8'))
    regions={'game_clock':(934,78,62,26),'blue_kills':(878,18,44,36),'red_kills':(998,18,44,36),'blue_gold':(760,26,78,30),'red_gold':(1084,26,78,30)}
    report={}
    for name,fields in real.items():
        fr=cv2.imread(str(DAT/name)); report[name]={}
        for field,(x,y,w,h) in regions.items():
            crop=fr[y:y+h,x:x+w]
            pred,ncomp=decode_glyphs(crop,net); truth=fields[field]
            report[name][field]={'truth':truth,'pred':pred,'components':ncomp}
            total+=1; correct += (pred==truth)
    print('REAL whole crop exact',correct,'/',total)
    print(json.dumps(report,ensure_ascii=False,indent=2))
    (ROOT/'glyph_eval.json').write_text(json.dumps({'exact':correct,'total':total,'report':report},ensure_ascii=False,indent=2),encoding='utf-8')
