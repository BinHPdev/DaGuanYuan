"""Height map of a real carving, film/data/long_yulu.png, from one CC0 photograph (see CC0_SOURCES.md). Run with a normal Python that has torch, transformers, scipy.
The photo is squared up, read by a depth network as a whole and in overlapping tiles, and the two are fused: broad form from the whole, chisel work from the tiles.
Usage: python3 film/gen_relief.py <photo.jpg>   (3072 px original; corner points below are for that size)"""
import os, sys, subprocess, tempfile
import numpy as np, torch
from PIL import Image
from scipy.ndimage import gaussian_filter as G
from transformers import AutoModelForDepthEstimation
W, H, T = 1400, 2000, 700; f = os.path.join(tempfile.mkdtemp(), 'r.png')
subprocess.run(['magick', sys.argv[1], '-strip', '-distort', 'Perspective', f'617,238 0,0  2533,283 {W},0  2435,2861 {W},{H}  617,2786 0,{H}', '-crop', f'{W}x{H}+0+0', '+repage', f], check=True)
dev = 'mps' if torch.backends.mps.is_available() else 'cpu'; net = AutoModelForDepthEstimation.from_pretrained('depth-anything/Depth-Anything-V2-Small-hf').to(dev).eval(); im = Image.open(f).convert('RGB')
def depth(i, w, h):
    x = (np.asarray(i.resize((w, h), Image.LANCZOS), 'f4') / 255 - [.485, .456, .406]) / [.229, .224, .225]
    with torch.no_grad(): d = net(torch.tensor(x.transpose(2, 0, 1)[None], dtype=torch.float32, device=dev)).predicted_depth[0].cpu().numpy()
    return np.asarray(Image.fromarray(d).resize(i.size, Image.BICUBIC))
base = (depth(im, 714, 1022) + depth(im, 518, 742) + depth(im.transpose(0), 714, 1022)[:, ::-1]) / 3; base = (base - base.min()) / np.ptp(base); acc, wt = np.zeros((H, W)), np.zeros((H, W)); e = np.minimum(np.arange(T) + 1, T - np.arange(T))[None]; w = np.minimum(e, e.T) ** 1.5
for y in np.linspace(0, H - T, 6).astype(int):
    for x in np.linspace(0, W - T, 4).astype(int): d = depth(im.crop((x, y, x + T, y + T)), T, T); k, c = np.polyfit(d.ravel()[::37], base[y:y + T, x:x + T].ravel()[::37], 1); acc[y:y + T, x:x + T] += (d * max(k, 0) + c) * w; wt[y:y + T, x:x + T] += w
t = acc / wt; L = np.asarray(im.convert('L'), 'f4') / 255; L = L / (G(L, 60) + .05); z = G(base, 25) * .75 + (t - G(t, 25)) * 1.5 + (G(L, 1.6) - G(L, 14)) * .035; lo, hi = np.percentile(z, (.3, 99.9)); z = np.clip((z - lo) / (hi - lo), 0, 1).astype('f4')
Image.fromarray((np.asarray(Image.fromarray(z).resize((700, 1000), Image.BOX)) * 65535).astype('u2')).save(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'long_yulu.png'))
