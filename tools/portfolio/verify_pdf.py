"""Read back the rendered PDF, including the actual QR code in the Poppler image."""

import subprocess
from pathlib import Path

import zxingcpp
from PIL import Image
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[2]
FOLDER = ROOT / "tmp" / "pdfs"
FOLDER.mkdir(exist_ok=True, parents=True)
file = ROOT / "output" / "pdf" / "SpaceFlow-Portfolio.pdf"
assert file.read_bytes() == (ROOT / "web" / "portfolio" / "SpaceFlow.pdf").read_bytes()
reader = PdfReader(file)
assert len(reader.pages) == 2 and not reader.is_encrypted
links = set()
for index, page in enumerate(reader.pages):
    assert abs(float(page.mediabox.width) - 595.28) < 0.1 and abs(float(page.mediabox.height) - 841.89) < 0.1
    text = page.extract_text()
    samples = [
        ("공유 오피스 3D 좌석 예약", "20명 × 20회", "380건", "Laravel", "Three.js"),
        ("기술 설계와 검증", "트랜잭션", "재시도", "AI 활용 범위", "같은 자리를 동시에 예약하면?"),
    ]
    for phrase in samples[index]:
        assert phrase in text, phrase
    for ref in page["/Resources"]["/Font"].values():
        font = ref.get_object()
        assert "/ToUnicode" in font
        assert "/FontFile2" in font["/FontDescriptor"]
    for a in page["/Annots"]:
        obj = a.get_object()
        assert obj["/Subtype"] == "/Link"
        assert 0 <= obj["/Rect"][0] < obj["/Rect"][2] <= 596 and 0 <= obj["/Rect"][1] < obj["/Rect"][3] <= 842
        url = obj["/A"]["/URI"]
        assert url.startswith(
            ("https://spaceflow.cold-swallow.workers.dev/", "https://github.com/chipmunk-dev/SpaceFlow")
        )
        links.add(url)
    print("A4", index + 1, "characters", len(text), "linked regions", len(page["/Annots"]))
subprocess.run(["pdftoppm", "-png", "-r", "120", str(file), str(FOLDER / "document")], check=True)
qr = zxingcpp.read_barcodes(Image.open(FOLDER / "document-1.png"))
assert len(qr) == 1 and qr[0].text == "https://spaceflow.cold-swallow.workers.dev/portfolio/"
assert qr[0].text in links and len(links) == 11
print("Embedded fonts, Korean, 11 distinct targets and QR code verified")
(FOLDER / "targets.txt").write_text("\n".join(sorted(links)), encoding="utf-8")
