#!/usr/bin/env python3
"""Prototype parser for a cropped LoL scoreboard table (U key).

Requires: opencv-python, numpy, onnxruntime, and rapidocr_onnxruntime.
The crop must contain the 5 rows with gold / KDA / CS columns. This is an
experiment: full-frame scoreboard detection is not implemented yet.

Example:
  python parse_scoreboard.py --image scoreboard.png
  python parse_scoreboard.py --image scoreboard.png --post http://127.0.0.1:3088/lol/api/scoreboard
"""
import argparse
import json
import re
import sys
from pathlib import Path

import cv2
import numpy as np
import onnxruntime as ort

HERE = Path(__file__).resolve().parent
MODEL = HERE.parent / 'ocr_glyph_cnn.onnx'
CHARS = '0123456789:.kK'
G = re.compile(r'^\s*(\d+)\s*\(\s*(\d+)\s*\)\s*$')


def glyph_components(mask):
    h, w = mask.shape
    seen = np.zeros((h, w), np.uint8)
    out = []
    for y in range(h):
        for x in range(w):
            if not mask[y, x] or seen[y, x]:
                continue
            stack = [(y, x)]; seen[y, x] = 1
            xs = []; ys = []; n = 0
            while stack:
                cy, cx = stack.pop(); n += 1; xs.append(cx); ys.append(cy)
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < h and 0 <= nx < w and mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = 1; stack.append((ny, nx))
            if n >= 4:
                out.append((min(xs), min(ys), max(xs) - min(xs) + 1, max(ys) - min(ys) + 1))
    return sorted(out)


class GlyphReader:
    def __init__(self):
        self.sess = ort.InferenceSession(str(MODEL), providers=['CPUExecutionProvider'])

    def read(self, crop, threshold=150):
        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
        mask = gray > threshold
        text = ''
        for x, y, w, h in glyph_components(mask):
            side = max(w, h) + 8
            canvas = np.zeros((side, side), np.uint8)
            canvas[(side - h) // 2:(side - h) // 2 + h, (side - w) // 2:(side - w) // 2 + w] = mask[y:y + h, x:x + w] * 255
            small = cv2.resize(canvas, (32, 32)).astype(np.float32) / 255.0
            pred = self.sess.run(None, {self.sess.get_inputs()[0].name: small[None, None, :, :]})[0][0]
            idx = int(np.argmax(pred))
            if idx >= 1:
                text += CHARS[idx - 1]
        return text.strip('.')


def parse(image_path, post=None):
    try:
        from rapidocr_onnxruntime import RapidOCR
    except Exception as e:
        raise SystemExit('rapidocr_onnxruntime is required for the gold column: ' + str(e))
    img = cv2.imread(image_path)
    if img is None:
        raise SystemExit('cannot read image: ' + image_path)
    H, W = img.shape[:2]
    ocr = RapidOCR()
    res, _ = ocr(img)
    golds = []
    kdas = []
    for line in (res or []):
        box, txt, score = line
        xs = [p[0] for p in box]; ys = [p[1] for p in box]
        cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
        m = G.match(txt)
        if m:
            golds.append({'xc': cx, 'yc': cy, 'a': int(m.group(1)), 'b': int(m.group(2)),
                          'x0': min(xs), 'x1': max(xs), 'y0': min(ys), 'y1': max(ys)})
        elif re.match(r'^\d+/\d+/\d+$', txt.strip()):
            kdas.append({'xc': cx, 'yc': cy, 'x0': min(xs), 'x1': max(xs), 'y0': min(ys), 'y1': max(ys)})
    # Keep 5 rows per side, sorted top to bottom.
    left = sorted([g for g in golds if g['xc'] < W / 2], key=lambda g: g['yc'])
    right = sorted([g for g in golds if g['xc'] >= W / 2], key=lambda g: g['yc'])
    if len(left) != 5 or len(right) != 5:
        raise SystemExit(f'expected 5 gold rows each side, got left={len(left)} right={len(right)}')
    reader = GlyphReader()
    cs_blue = []; cs_red = []
    for side, glist, klist, out in [('blue', left, [k for k in kdas if k['xc'] < W / 2], cs_blue),
                                     ('red', right, [k for k in kdas if k['xc'] >= W / 2], cs_red)]:
        for g in glist:
            k = min(klist, key=lambda x: abs(x['yc'] - g['yc'])) if klist else None
            if not k:
                out.append(0); continue
            if side == 'blue':
                x0 = int(k['x1'] + W * 0.02); x1 = int(k['x1'] + W * 0.065)
            else:
                x0 = int(k['x0'] - W * 0.065); x1 = int(k['x0'] - W * 0.02)
            y0 = max(0, int(g['y0']) - 4); y1 = min(H, int(g['y1']) + 4)
            txt = reader.read(img[y0:y1, max(0, x0):min(W, x1)])
            digits = re.sub(r'\D', '', txt)
            out.append(int(digits[:3]) if digits else 0)
    # gold field: first number is the earned/total shown outside parentheses.
    gold_blue = [g['a'] for g in left]
    gold_red = [g['a'] for g in right]
    result = {'goldBlue': gold_blue, 'goldRed': gold_red, 'csBlue': cs_blue, 'csRed': cs_red}
    if post:
        import urllib.request
        body = json.dumps({'source': 'scoreboard-ocr', **result}).encode()
        req = urllib.request.Request(post, data=body, headers={'Content-Type': 'application/json'}, method='POST')
        with urllib.request.urlopen(req) as resp:
            result['http'] = resp.status
    return result


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--image', required=True)
    ap.add_argument('--post')
    args = ap.parse_args()
    print(json.dumps(parse(args.image, args.post), indent=2))
