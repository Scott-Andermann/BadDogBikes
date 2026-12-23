"""Cuts the shop fronts out of the approved concept art and remixes them into one texture sheet.

python3 assets/source/neon-shops/make_shops.py   (needs Pillow)
Writes assets/runtime/neon-shops/v1/shops.png and shops.json.
"""
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

SOURCE = Path(__file__).resolve().parent.parent
ART = SOURCE / "neon-alley-v1" / "scene-canal.png"
OUT = SOURCE.parent / "runtime" / "neon-shops" / "v1"
WIDTH, HEIGHT, GAP = 2048, 1024, 4

# Outlines in the concept art that drop the sky and the neighbouring buildings.
OUTLINES = {
    "fish": [(0, 235), (62, 235), (62, 135), (108, 135), (108, 100), (262, 100), (262, 148), (345, 178), (368, 205),
             (368, 240), (422, 300), (422, 385), (394, 425), (394, 550), (0, 550)],
    "cafe": [(390, 320), (560, 320), (560, 342), (605, 345), (606, 398), (615, 398), (658, 428), (658, 445),
             (626, 448), (626, 465), (668, 472), (668, 515), (390, 515)],
    "ice": [(1330, 440), (1345, 440), (1360, 420), (1385, 420), (1385, 362), (1398, 362), (1405, 318), (1558, 318),
            (1568, 345), (1580, 338), (1610, 345), (1612, 515), (1335, 515)],
}
# Where each shop's awning and sign are, in the pixels of its cutout.
AWNING = {
    "fish": [(75, 283), (362, 292), (395, 325), (394, 345), (106, 344), (106, 322)],
    "cafe": [(60, 82), (69, 77), (239, 81), (268, 113), (268, 128), (85, 127), (85, 110)],
    "ice": [(27, 102), (240, 94), (242, 100), (222, 126), (221, 135), (0, 135), (0, 123)],
}
SIGN = {"fish": (93, 211, 335, 284), "cafe": (83, 19, 165, 71), "ice": (240, 20, 283, 82)}

PINK, CYAN, GREEN, GOLD, PURPLE = (255, 40, 190), (30, 190, 255), (60, 255, 140), (255, 180, 40), (170, 80, 255)
# (shop, hue shift of the awning, new sign, its color, mirrored, awning color seen on the pavement)
VARIANTS = {
    "fish": [(0, None, None, False, PINK), (70, "bone", GREEN, False, GOLD), (150, "bowl", PINK, True, GREEN),
             (200, "wheels", GOLD, False, CYAN)],
    "cafe": [(0, None, None, False, CYAN), (70, "donut", PINK, True, PINK), (140, "note", GREEN, False, GOLD),
             (55, "bone", GOLD, True, PURPLE)],
    "ice": [(0, None, None, False, PINK), (130, "paw", CYAN, True, GREEN), (190, "note", GOLD, False, CYAN),
            (80, "donut", GREEN, True, GOLD)],
}


def cut(art, outline):
    mask = Image.new("L", art.size, 0)
    ImageDraw.Draw(mask).polygon(outline, fill=255)
    out = art.copy()
    out.putalpha(mask)
    return out.crop(mask.getbbox())


def recolor(shop, outline, shift):
    """Turns the hue of the awning's neon and stripes, leaving warm windows and dark walls alone."""
    area = Image.new("L", shop.size, 0)
    ImageDraw.Draw(area).polygon(outline, fill=255)
    area = area.filter(ImageFilter.MaxFilter(9))  # take in the neon's glow
    h, s, v = shop.convert("RGB").convert("HSV").split()
    neon = ImageChops.multiply(h.point(lambda x: 255 if 120 <= x <= 240 else 0), v.point(lambda x: 255 if x > 150 else 0))
    mask = ImageChops.multiply(area, neon)
    turned = Image.merge("HSV", (h.point(lambda x: (x + shift) % 256), s, v)).convert("RGB")
    out = Image.composite(turned, shop.convert("RGB"), mask)
    out.putalpha(shop.getchannel("A"))
    return out


def sign(shop, box, shape, color):
    """Paints a blank board over the old sign and bends a new neon one onto it."""
    w, h, k = box[2] - box[0], box[3] - box[1], 4
    ImageDraw.Draw(shop).rounded_rectangle(box, 6, fill=(46, 30, 100, 255), outline=(84, 52, 160, 255), width=2)
    tube = Image.new("L", (w * k, h * k), 0)
    draw = ImageDraw.Draw(tube)
    unit = min(w, h) * k * 0.42
    thick = max(int(unit * 0.13), 9)

    def at(x, y):
        return (w * k / 2 + x * unit, h * k / 2 + y * unit)

    def line(*points):
        draw.line([at(*p) for p in points], fill=255, width=thick, joint="curve")

    def arc(x, y, r, start=0, end=360):
        draw.arc([at(x - r, y - r), at(x + r, y + r)], start, end, fill=255, width=thick)

    if shape == "bone":
        line((-1, -.25), (1, -.25))
        line((-1, .25), (1, .25))
        for side in (-1, 1):
            arc(side * 1.2, -.4, .28)
            arc(side * 1.2, .4, .28)
    elif shape == "wheels":
        arc(-1.1, .25, .65)
        arc(1.1, .25, .65)
        line((-1.1, .25), (-.4, -.55), (.6, -.55), (1.1, .25), (0, .25), (-.4, -.55))
        line((.6, -.55), (0, .25))
    elif shape == "bowl":
        arc(0, 0, .95, 0, 180)
        line((-.95, 0), (.95, 0))
        for x in (-.45, 0, .45):
            line((x, -.25), (x + .15, -.5), (x, -.75), (x + .15, -1))
    elif shape == "donut":
        arc(0, 0, .95)
        arc(0, 0, .33)
    elif shape == "note":
        arc(-.45, .6, .3)
        arc(.55, .4, .3)
        line((-.15, .6), (-.15, -.7), (.85, -.9), (.85, .4))
    elif shape == "paw":
        arc(0, .35, .48)
        for x, y in ((-.7, -.15), (-.28, -.62), (.28, -.62), (.7, -.15)):
            arc(x, y, .22)

    tube = tube.resize((w, h), Image.LANCZOS)
    for blur, gain in ((7, 1.1), (2.5, 1.0)):
        glow = tube.filter(ImageFilter.GaussianBlur(blur)).point(lambda x: min(255, int(x * gain * 1.4)))
        shop.paste(Image.new("RGBA", (w, h), color + (255,)), box[:2], glow)
    shop.paste(Image.new("RGBA", (w, h), (255, 245, 255, 255)), box[:2], tube.point(lambda x: int(x * .8)))


def main():
    art = Image.open(ART).convert("RGBA")
    made = {}
    for name, variants in VARIANTS.items():
        base = cut(art, OUTLINES[name])
        made[name] = []
        for shift, shape, color, mirrored, pavement in variants:
            shop = recolor(base, AWNING[name], shift) if shift else base.copy()
            if shape:
                sign(shop, SIGN[name], shape, color)
            made[name].append((ImageOps.mirror(shop) if mirrored else shop, pavement))

    # One row per shop on the sheet.
    sheet = Image.new("RGBA", (WIDTH, HEIGHT), (0, 0, 0, 0))
    cells, y = {}, 0
    for name, shops in made.items():
        x = 0
        cells[name] = []
        for shop, pavement in shops:
            sheet.paste(shop, (x, y))
            cells[name].append({"x": x, "y": y, "w": shop.width, "h": shop.height,
                                "neon": pavement[0] << 16 | pavement[1] << 8 | pavement[2]})
            x += shop.width + GAP
        assert x - GAP <= WIDTH, f"{name} row is {x} px"
        y += shops[0][0].height + GAP
    assert y - GAP <= HEIGHT, f"rows are {y} px tall"

    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / "shops.png", optimize=True)
    # Listed so that neighbours along the street are different buildings.
    order = [cells[name][i] for i in range(4) for name in ("fish", "cafe", "ice")]
    (OUT / "shops.json").write_text(json.dumps({"width": WIDTH, "height": HEIGHT, "shops": order}, indent=1) + "\n")


if __name__ == "__main__":
    main()
