"""Generated textures (own designs). Run with the system python: python3 film/gen_textures.py"""
import math, os
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))

def caihua_png(path):
    """Paint one bay of beam decoration (own design, Su-style layout)."""
    from PIL import Image, ImageDraw
    W, H = 2048, 256; G, B, D, Y, R = (22, 74, 62), (24, 46, 92), (10, 26, 30), (196, 158, 84), (118, 32, 24); im = Image.new('RGB', (W, H), G); d = ImageDraw.Draw(im)
    def band(x, w, c): d.rectangle([x, 0, x + w, H], fill=c)
    for m in (0, 1):
        X = lambda x, w=0: x if not m else W - x - w
        for x, w, c in ((0, 60, B), (60, 8, Y), (68, 26, D), (94, 8, Y), (420, 8, Y), (428, 40, B), (468, 8, Y)): band(X(x, w), w, c)
        for cx in (180, 300):  # whirling flower rosettes
            q = X(cx)
            for r, c in ((92, Y), (86, B), (66, Y), (61, G), (38, Y), (33, R)): d.ellipse([q - r, H / 2 - r, q + r, H / 2 + r], fill=c)
            for k in range(12): a = k * math.pi / 6; u, v = q + 76 * math.cos(a), H / 2 + 76 * math.sin(a); d.ellipse([u - 11, v - 11, u + 11, v + 11], outline=Y, width=3)
        for x in range(490, 640, 34): q = X(x); d.line([q, 16, q + (34 if not m else -34), H / 2, q, H - 16], fill=Y, width=5)
    d.rounded_rectangle([650, 22, W - 650, H - 22], 104, fill=(168, 150, 112), outline=Y, width=8); d.rounded_rectangle([668, 38, W - 668, H - 38], 90, outline=(40, 70, 64), width=4)
    rng = np.random.default_rng(4)
    for i in range(5): x = 760 + i * 130; h = rng.uniform(40, 95); d.polygon([(x - 90, 196), (x - 20, 196 - h), (x + 30, 196 - h * .7), (x + 100, 196)], fill=(112 - i * 6, 116 - i * 4, 98))
    d.line([900, 200, 930, 120, 980, 80], fill=(52, 40, 28), width=7)
    for i in range(40): x, y = rng.normal(970, 60), rng.normal(92, 24); d.ellipse([x - 7, y - 5, x + 7, y + 5], fill=(150, 58, 50) if i % 3 else (58, 80, 48))
    d.rectangle([0, 0, W, 9], fill=Y); d.rectangle([0, H - 9, W, H], fill=Y); os.makedirs(os.path.dirname(path), exist_ok=True); im.save(path)

if __name__ == '__main__': caihua_png(os.path.join(HERE, 'assets', 'gen', 'caihua.png'))
