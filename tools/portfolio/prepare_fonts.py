"""Make static, document-only faces from the Pretendard shipped with the web app."""

from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
TEMP = ROOT / "tmp" / "pdfs"
SOURCE = TEMP / "PretendardVariable.ttf"


def prepare():
    TEMP.mkdir(parents=True, exist_ok=True)
    if not SOURCE.exists():
        raise FileNotFoundError(
            "Copy web:/srv/web/node_modules/pretendard/dist/public/variable/"
            "PretendardVariable.ttf into tmp/pdfs first."
        )
    for style, weight in (("Regular", 460), ("Bold", 700), ("Heavy", 810)):
        path = TEMP / f"SFText-{style}.ttf"
        if path.exists() and path.stat().st_mtime >= SOURCE.stat().st_mtime:
            continue
        font = TTFont(SOURCE)
        instantiateVariableFont(font, {"wght": weight}, inplace=True, optimize=False)
        names = {1: "SFText", 2: style, 4: f"SFText {style}", 6: f"SFText-{style}"}
        for entry in font["name"].names:
            if entry.nameID in names:
                entry.string = names[entry.nameID].encode(entry.getEncoding())
        font.save(path)
        font.close()
        print(f"Prepared {style}")


if __name__ == "__main__":
    prepare()
