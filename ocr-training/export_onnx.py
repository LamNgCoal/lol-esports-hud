import torch, torch.nn as nn, numpy as np, onnx, onnxruntime as ort
from pathlib import Path
from train_char_ocr import GlyphNet, CHARS
ROOT=Path('lol-esports-hud/ocr-training')
net=GlyphNet(); net.load_state_dict(torch.load(ROOT/'ocr_glyph_cnn.pt',map_location='cpu')); net.eval()
# export ONNX
dummy=torch.randn(1,1,32,32)
torch.onnx.export(net,dummy,str(ROOT/'ocr_glyph_cnn.onnx'),input_names=['input'],output_names=['logits'],opset_version=17,dynamic_axes={'input':{0:'batch'},'logits':{0:'batch'}})
print('onnx exported', (ROOT/'ocr_glyph_cnn.onnx').stat().st_size)
# verify onnxruntime matches torch
sess=ort.InferenceSession(str(ROOT/'ocr_glyph_cnn.onnx'),providers=['CPUExecutionProvider'])
x=np.random.randn(4,1,32,32).astype(np.float32)
with torch.no_grad(): t=net(torch.tensor(x)).numpy()
o=sess.run(None,{'input':x})[0]
print('max diff',np.abs(t-o).max(), 'pred match', (t.argmax(1)==o.argmax(1)).all())
