"""Export the Club Chainring launch artwork with Pillow on macOS."""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont

SIZE = 2048
PLUM = "#180F24"
LAVENDER = "#F5F0FA"
CORAL = "#FF786A"
CYAN = "#54DDF0"
OUTPUT = Path(__file__).resolve().parents[3] / "runtime/club-chainring/v1"

TEETH = (
    (42, 0), (58, 0), (62, 9), (72, 13), (81, 10), (91, 20), (88, 29),
    (92, 39), (100, 42), (100, 58), (92, 62), (88, 72), (91, 81), (81, 91),
    (72, 88), (62, 92), (58, 100), (42, 100), (38, 92), (28, 88), (19, 91),
    (9, 81), (12, 72), (8, 62), (0, 58), (0, 42), (8, 38), (12, 28),
    (9, 19), (19, 9), (28, 12), (38, 8),
)


def chainring(width, ink, accent=None):
    def point(x, y):
        return (round(x * width / 100), round(y * width / 100))

    badge = Image.new("RGBA", (width, width))
    draw = ImageDraw.Draw(badge)
    draw.polygon([point(x, y) for x, y in TEETH], fill=ink)
    ring = (*point(12.5, 12.5), *point(87.5, 87.5))
    if accent:
        draw.arc(ring, 286, 374, fill=accent, width=round(width * 0.045))
        draw.arc(ring, 99, 131, fill=accent, width=round(width * 0.045))
    draw.ellipse((*point(17, 17), *point(83, 83)), fill=(0, 0, 0, 0))
    draw.rounded_rectangle(
        (*point(34.5, 51), *point(65.5, 74)), radius=round(width * 0.10), fill=ink
    )
    toes = ((32.5, 44.5, 15, 25), (44.5, 36, 16, 9),
            (57.5, 36, 16, -9), (69.5, 44.5, 15, -25))
    for x, y, height, angle in toes:
        toe_width, toe_height = point(11, height)
        toe = Image.new("RGBA", (toe_width, toe_height))
        ImageDraw.Draw(toe).ellipse((0, 0, toe_width - 1, toe_height - 1), fill=ink)
        toe = toe.rotate(angle, Image.Resampling.BICUBIC, expand=True)
        center_x, center_y = point(x, y)
        badge.alpha_composite(toe, (center_x - toe.width // 2, center_y - toe.height // 2))
    return badge.rotate(13, Image.Resampling.BICUBIC, expand=True)


def place(canvas, art, center_y):
    canvas.alpha_composite(art, ((SIZE - art.width) // 2, center_y - art.height // 2))


def save(canvas, filename, opaque=False):
    if opaque:
        canvas = canvas.convert("RGB")
    canvas.resize((1024, 1024), Image.Resampling.LANCZOS).save(OUTPUT / filename)


def icon(filename, width, ink, accent=None, background=None):
    canvas = Image.new("RGBA", (SIZE, SIZE), background)
    place(canvas, chainring(width, ink, accent), SIZE // 2)
    save(canvas, filename, opaque=background is not None)


def splash():
    canvas = Image.new("RGBA", (SIZE, SIZE))
    tracks = Image.new("L", (SIZE, SIZE))
    draw = ImageDraw.Draw(tracks)
    for y in range(870, 1141, 54):
        draw.line((400, y + 180, 1170, y - 65), fill=45, width=5)

    fade = Image.new("L", (SIZE, 1))
    fade.putdata([max(0, min(255, (x - 415) * 2, 1150 - x)) for x in range(SIZE)])
    canvas.paste(PLUM, mask=ImageChops.multiply(tracks, fade.resize((SIZE, SIZE))))
    place(canvas, chainring(625, PLUM, LAVENDER), 850)

    draw = ImageDraw.Draw(canvas)
    font = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 167)
    draw.text((SIZE // 2, 1305), "badDogBikes", fill=PLUM, font=font, anchor="mm")
    draw.rounded_rectangle((963, 1478, 1085, 1494), radius=8, fill=PLUM)
    save(canvas, "splash.png")


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    icon("icon-light.png", 1450, PLUM, CORAL, LAVENDER)
    icon("icon-dark.png", 1450, CORAL, CYAN, PLUM)
    icon("android-foreground.png", 1120, PLUM, CORAL)
    icon("android-monochrome.png", 1120, "#FFFFFF")
    splash()
