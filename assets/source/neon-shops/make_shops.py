"""Pack the Blue Hour storefront and street prop sprites for Unity.

Run with Pillow installed: python3 assets/source/neon-shops/make_shops.py
Writes assets/runtime/neon-shops/v1/shops.png and shops.json.
"""
import json
from pathlib import Path

from PIL import Image

SOURCE = Path(__file__).resolve().parent.parent
ART = SOURCE / "neon-alley-v1" / "blue-hour-shops-all.png"
PROPS = SOURCE / "neon-alley-v1" / "blue-hour-street-props.png"
OUT = SOURCE.parent / "runtime" / "neon-shops" / "v1"
SOURCE_CELL = 576
CELL = 512
SIZE = 4 * CELL
PADDING = 4

PINK, CYAN = 0xFF28BE, 0x1EBEFF
# Pavement spill in source cell order. Zero keeps only the warm window reflection.
NEON = (PINK, CYAN, PINK, PINK, CYAN, PINK, 0, CYAN, 0, PINK, 0, PINK)


def pack(sheet, sprite, col, row, *, prop=False):
    if prop:
        sprite.putalpha(sprite.getchannel("A").point(lambda alpha: alpha if alpha > 8 else 0))
    bounds = sprite.getchannel("A").getbbox()
    if bounds is None:
        raise ValueError(f"Empty sprite for runtime cell {col}, {row}")
    sprite = sprite.crop(bounds)
    if prop:
        sprite.thumbnail((256, 256), Image.Resampling.LANCZOS)
    if max(sprite.size) + 2 * PADDING > CELL:
        raise ValueError(f"Sprite does not fit runtime cell {col}, {row}: {sprite.size}")
    x, y = col * CELL + PADDING, row * CELL + PADDING
    sheet.paste(sprite, (x, y))
    return {"x": x, "y": y, "w": sprite.width, "h": sprite.height}


def main():
    art = Image.open(ART).convert("RGBA")
    if art.size != (4 * SOURCE_CELL, 3 * SOURCE_CELL):
        raise ValueError(f"Unexpected storefront sheet size: {art.size}")

    sheet = Image.new("RGBA", (SIZE, SIZE))
    shops = []
    for index, neon in enumerate(NEON):
        col, row = index % 4, index // 4
        x, y = col * SOURCE_CELL, row * SOURCE_CELL
        sprite = art.crop((x, y, x + SOURCE_CELL, y + SOURCE_CELL))
        shops.append({**pack(sheet, sprite, col, row), "neon": neon})

    props = Image.open(PROPS).convert("RGBA")
    half = props.width // 2
    listing = {"width": SIZE, "height": SIZE, "shops": shops}
    for col, name in enumerate(("vendingMachine", "deliveryCrates")):
        sprite = props.crop((col * half, 0, (col + 1) * half, props.height))
        listing[name] = pack(sheet, sprite, col, 3, prop=True)

    OUT.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT / "shops.png", optimize=True)
    (OUT / "shops.json").write_text(json.dumps(listing, indent=1) + "\n")


if __name__ == "__main__":
    main()
