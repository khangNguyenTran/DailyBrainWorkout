"""Draws the app icon: a 2x2 grid of white tiles on sky blue, one tile lit yellow.

python tools\\make_icons.py   (needs Pillow)
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "docs"
S = 1024
SKY = (43, 139, 230, 255)

img = Image.new("RGBA", (S, S), SKY)  # full bleed: iOS rounds the corners itself
d = ImageDraw.Draw(img)
tile, gap = 300, 64
x0 = (S - (tile * 2 + gap)) // 2
for r in range(2):
    for c in range(2):
        x, y = x0 + c * (tile + gap), x0 + r * (tile + gap)
        colour = (243, 200, 69, 255) if (r, c) == (0, 1) else (255, 255, 255, 255)
        d.rounded_rectangle([x, y, x + tile, y + tile], radius=70, fill=colour)
# A small dot on the lit tile, like a spark.
cx, cy = x0 + tile + gap + tile // 2, x0 + tile // 2
d.ellipse([cx - 46, cy - 46, cx + 46, cy + 46], fill=SKY)

for name, size in (("apple-touch-icon.png", 180), ("icon-192.png", 192), ("icon-512.png", 512)):
    img.resize((size, size), Image.LANCZOS).convert("RGB").save(OUT / name)
print("icons written to", OUT)
