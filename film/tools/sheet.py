"""Contact sheet: python3 film/tools/sheet.py out.png in.png ..."""
import sys; from PIL import Image
o, *f = sys.argv[1:]; n = 2 if len(f) < 9 else 3; w, h = 800, 450; s = Image.new('RGB', (w * n, h * -(-len(f) // n))); [s.paste(Image.open(p).convert('RGB').resize((w, h)), (i % n * w, i // n * h)) for i, p in enumerate(f)]; s.save(o)
