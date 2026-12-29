r"""Makes the app icons from tools/icon-source.png (the brain lifting weights, 1024x1024).

python tools\make_icons.py   (needs Pillow)

The source has white rounded corners. In the four corner areas (only background there),
every pixel paler than the light blue background becomes that blue, edges included, so
the icon is full bleed: iOS and Android round the corners themselves.
"""
from pathlib import Path

from PIL import Image

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / "docs"

img = Image.open(HERE / "icon-source.png").convert("RGB")
S = img.width
bg = img.getpixel((S // 2, 8))  # the light blue just inside the top edge
px = img.load()
CORNER = S // 4
for x0 in (0, S - CORNER):
    for y0 in (0, S - CORNER):
        for x in range(x0, x0 + CORNER):
            for y in range(y0, y0 + CORNER):
                if all(v >= b for v, b in zip(px[x, y], bg)):
                    px[x, y] = bg

for name, size in (("apple-touch-icon.png", 180), ("icon-192.png", 192), ("icon-512.png", 512)):
    img.resize((size, size), Image.LANCZOS).save(OUT / name)
print("icons written to", OUT)
