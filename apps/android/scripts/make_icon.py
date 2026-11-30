"""Make the app's icon and opening picture from icon/meteor.jpg.

The picture is shrunk a little into the dark around it, so the whole Meteor stays inside the circle
a round icon keeps (66 of the adaptive icon's 108 dp). Writes the launcher icons and the opening
pictures in android/app/src/main/res, and icon/app-icon.png to look at.

    python apps/android/scripts/make_icon.py

Needs Pillow.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

ANDROID = Path(__file__).resolve().parent.parent
RES = ANDROID / "android" / "app" / "src" / "main" / "res"
SIZE = 1024
# The picture's own near-black, which the icon's edges fade into.
NIGHT = (7, 9, 9)
# How much of the icon the picture fills: small enough that the Meteor's tail stays in a circle.
SCALE = 0.94
DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}


def compose() -> Image.Image:
    photo = Image.open(ANDROID / "icon" / "meteor.jpg").convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    side = round(SIZE * SCALE)
    small = photo.resize((side, side), Image.LANCZOS)
    soft = Image.new("L", (side, side), 0)
    ImageDraw.Draw(soft).rectangle((30, 30, side - 30, side - 30), fill=255)
    art = Image.new("RGB", (SIZE, SIZE), NIGHT)
    art.paste(small, ((SIZE - side) // 2,) * 2, soft.filter(ImageFilter.GaussianBlur(24)))
    return art


def shaped(image: Image.Image, size: int, round_icon: bool) -> Image.Image:
    """The icon as a launcher without adaptive icons shows it: a rounded square, or a circle."""
    image = image.resize((size, size), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size * 4, size * 4), 0)
    draw = ImageDraw.Draw(mask)
    if round_icon:
        draw.ellipse((0, 0, size * 4 - 1, size * 4 - 1), fill=255)
    else:
        draw.rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=size * 4 * 0.2, fill=255)
    image.putalpha(mask.resize((size, size), Image.LANCZOS))
    return image


def main() -> None:
    art = compose()
    art.save(ANDROID / "icon" / "app-icon.png")
    # What a launcher shows of an adaptive icon: its middle 72 of 108 dp.
    edge = round(SIZE * 18 / 108)
    shown = art.crop((edge, edge, SIZE - edge, SIZE - edge))
    for density, k in DENSITIES.items():
        folder = RES / f"mipmap-{density}"
        art.resize((round(108 * k),) * 2, Image.LANCZOS).save(folder / "ic_launcher_foreground.png")
        shaped(shown, round(48 * k), False).save(folder / "ic_launcher.png")
        shaped(shown, round(48 * k), True).save(folder / "ic_launcher_round.png")
    # The opening picture before Android 12 (later ones show the adaptive icon on night blue).
    for splash in RES.glob("drawable*/splash.png"):
        width, height = Image.open(splash).size
        side = round(min(width, height) * 0.42)
        screen = Image.new("RGBA", (width, height), (5, 7, 10, 255))
        screen.alpha_composite(shaped(shown, side, False), ((width - side) // 2, (height - side) // 2))
        screen.convert("RGB").save(splash)
    print("Made the icon and the opening pictures.")


if __name__ == "__main__":
    main()
