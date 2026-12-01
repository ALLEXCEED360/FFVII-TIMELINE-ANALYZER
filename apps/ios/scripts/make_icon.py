"""Make the iOS app's icon and opening picture from the Android app's Meteor, apps/android/icon/meteor.jpg.

iOS rounds the icon's corners itself and shows the rest of the square, so the picture is cropped in
around the Meteor (it fills more of the icon than on Android, where a round icon must hold all of it).
Writes the app icon and the opening picture in ios/App/App/Assets.xcassets, and icon/app-icon.png to
look at.

    python apps/ios/scripts/make_icon.py

Needs Pillow.
"""

from pathlib import Path

from PIL import Image, ImageDraw

IOS = Path(__file__).resolve().parent.parent
METEOR = IOS.parent / "android" / "icon" / "meteor.jpg"
ASSETS = IOS / "ios" / "App" / "App" / "Assets.xcassets"
SIZE = 1024
# The square of the 1024-pixel picture the icon shows: the Meteor, with a little night around it.
CROP = (125, 105, 925, 905)
# The opening picture's side in points (LaunchScreen.storyboard), drawn at each of iOS's scales.
SPLASH_POINTS = 160


def compose() -> Image.Image:
    photo = Image.open(METEOR).convert("RGB").resize((SIZE, SIZE), Image.LANCZOS)
    return photo.crop(CROP).resize((SIZE, SIZE), Image.LANCZOS)


def rounded(image: Image.Image, size: int) -> Image.Image:
    """The icon with the corners iOS gives it on the home screen, for the opening picture."""
    image = image.resize((size, size), Image.LANCZOS).convert("RGBA")
    mask = Image.new("L", (size * 4, size * 4), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, size * 4 - 1, size * 4 - 1), radius=size * 4 * 0.225, fill=255)
    image.putalpha(mask.resize((size, size), Image.LANCZOS))
    return image


def main() -> None:
    art = compose()
    art.save(IOS / "icon" / "app-icon.png")
    # One 1024-pixel picture, no transparency: Xcode makes every other size from it.
    icon_set = ASSETS / "AppIcon.appiconset"
    for old in icon_set.glob("*.png"):
        old.unlink()
    art.save(icon_set / "AppIcon-1024.png")
    splash_set = ASSETS / "Splash.imageset"
    for old in splash_set.glob("*.png"):
        old.unlink()
    for scale in (1, 2, 3):
        rounded(art, SPLASH_POINTS * scale).save(splash_set / f"splash@{scale}x.png")
    print("Made the icon and the opening picture.")


if __name__ == "__main__":
    main()
