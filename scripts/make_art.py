"""Generate the original decorative shark illustration. Requires Pillow."""
from PIL import Image, ImageDraw
from pathlib import Path

size = 600
im = Image.new("RGBA", (size, size))
d = ImageDraw.Draw(im)
d.rounded_rectangle((18, 18, 582, 582), radius=125, fill="#e4e9ff")
d.ellipse((62, 120, 538, 516), fill="#d2dcff")
d.polygon([(132, 282), (60, 200), (77, 307), (48, 373), (143, 336)], fill="#425dc4")
d.polygon([(253, 231), (322, 112), (350, 244)], fill="#425dc4")
d.ellipse((110, 210, 522, 385), fill="#5874df")
d.polygon([(115, 293), (157, 238), (279, 219), (407, 227), (494, 256), (539, 298), (510, 333), (408, 363), (262, 377), (146, 347)], fill="#5874df")
d.polygon([(129, 321), (231, 332), (357, 321), (477, 307), (534, 298), (510, 333), (409, 365), (260, 377), (155, 349)], fill="#b7c8ff")
d.polygon([(259, 325), (322, 342), (284, 420), (249, 390)], fill="#405bc3")
d.ellipse((449, 252, 473, 276), fill="#202e48")
d.ellipse((456, 256, 463, 263), fill="white")
d.arc((443, 281, 520, 325), 12, 155, fill="#263966", width=6)
for x in (386, 402, 418):
    d.arc((x, 274, x + 13, 312), 95, 265, fill="#354fae", width=4)
for x, y, r in ((490, 153, 12), (519, 125, 7), (102, 140, 8)):
    d.ellipse((x-r, y-r, x+r, y+r), outline="#93a7ec", width=4)
target = Path(__file__).resolve().parents[1] / "public" / "shark.png"
im.resize((300, 300), Image.Resampling.LANCZOS).save(target)
