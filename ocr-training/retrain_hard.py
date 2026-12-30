import cv2, json, torch, random, numpy as np, sys
sys.path.insert(0,'C:/Users/coall/Documents/New deepseek kicad/lol-esports-hud/ocr-training')
# Add hard-negatives (LCK photo crops) per char into real training list and retrain glyph CNN quickly.
from train_char_ocr import *
from pathlib import Path
from torch.utils.data import DataLoader
root=Path('lol-esports-hud/ocr-training'); dat=root/'dataset'
# extract lck photo crops into dataset/real as lck_* labels -> append labels to labels_real? Just train extra.
img=cv2.imread('lol-esports-hud/ui-trial/samples/lck-frame.jpg')
regions={'game_clock':(922,78,72,28),'blue_kills':(876,18,40,36),'red_kills':(1002,18,38,36),'blue_gold':(762,24,76,26),'red_gold':(1084,24,76,26)}
truth={'game_clock':'29:18','blue_kills':'6','red_kills':'7','blue_gold':'52.7K','red_gold':'54.7K'}
photo_items=[]
for field,(x,y,w,h) in regions.items():
 crop=img[y:y+h,x:x+w]; gray=cv2.cvtColor(crop,cv2.COLOR_BGR2GRAY); mask=(gray>140).astype(np.uint8)*255
 n,lab,stats,_=cv2.connectedComponentsWithStats(mask,8)
 comps=sorted([tuple(map(int,s)) for s in stats[1:] if s[4]>=4],key=lambda s:s[0])
 text=truth[field]
 if field=='game_clock':
  # merge colon: comps count 6: [2,9,dot,dot,1,8]; skip dot assignment; build groups manually
  merged=[]; i=0
  while i<len(comps):
   x0,y0,w0,h0,a0=comps[i]
   if i+1<len(comps):
    x1,y1,w1,h1,a1=comps[i+1]
    if w0<=5 and h0<=5 and w1<=5 and h1<=5 and abs(x0-x1)<=3 and 2<=y1-y0<=12:
     merged.append((x0,min(y0,y1),max(w0,w1),max(y0+h0,y1+h1)-min(y0,y1))); i+=2; continue
   merged.append((x0,y0,w0,h0)); i+=1
  comps=merged
 elif field=='blue_gold' or field=='red_gold':
  pass
 print(field,'chars',len(text),'comps',len(comps))
 if len(comps)==len(text):
  for c,ch in zip(comps,text):
   cx,cy,cw,chh=c[0],c[1],c[2],c[3]; m=mask[cy:cy+chh,cx:cx+cw]
   photo_items.append((make_glyph_crop((m,m),32),ch))
 print('photo items',len(photo_items))
# Build full synthetic items + photo items and epochs
rng=random.Random(123); items=[]
for ch in CHARS:
 n=600 if ch not in ':.kK' else 350
 for _ in range(n): items.append((synth_glyph(ch,rng),ch))
items += photo_items*8
# real video glyphs too, from train_char_ocr build_items logic but filter synthetic
# Just reuse original items builder (synthetic + real video) but imbalance photos
orig=build_items(); real_items=[it for it in orig if it[0] is not None]
# separate rough: create from all orig and append photo items
items = orig + photo_items*10
rng.shuffle(items); split=int(len(items)*0.92); train=GlyphDataset(items[:split],True); val=items[split:]
dl=DataLoader(train,batch_size=128,shuffle=True)
net=GlyphNet(); opt=torch.optim.Adam(net.parameters(),lr=1e-3)
for ep in range(5):
 net.train(); ls=0
 for imgs,y in dl:
  loss=torch.nn.functional.cross_entropy(net(imgs),y); opt.zero_grad(); loss.backward(); opt.step(); ls+=loss.item()
 print('epoch',ep+1,'loss',round(ls/len(dl),4),flush=True)
torch.save(net.state_dict(), root/'ocr_glyph_cnn_hard.pt')
print('saved hard model')
