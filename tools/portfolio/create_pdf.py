"""Render the A4 application attachment with selectable Korean text and real links."""

import os
import shutil
import subprocess

import qrcode
from prepare_fonts import ROOT, TEMP, prepare
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

ORIGIN = "https://spaceflow.cold-swallow.workers.dev"
PAGE = ORIGIN + "/portfolio/"
REPO = "https://github.com/chipmunk-dev/SpaceFlow"
CODE = REPO + "/blob/main/"
WEB = ROOT / "web" / "portfolio"
OUTPUT = ROOT / "output" / "pdf" / "SpaceFlow-Portfolio.pdf"
W, H = A4
L, R = 38, W - 38
INK, GREEN = "#12372D", "#006650"
TEXT, GRAY = "#364E46", "#4F6C60"
SOFT, LINE = "#EDF5F0", "#D8E6DE"
MINT, WHITE = "#ACF2CD", "#FFFFFF"
DARK = "#10372C"


def rounded(x, top, w, h, radius, fill, stroke=None, line=0.6):
    c.setLineWidth(line)
    c.setFillColor(colors.HexColor(fill))
    if stroke:
        c.setStrokeColor(colors.HexColor(stroke))
    c.roundRect(x, H - top - h, w, h, radius, stroke=bool(stroke), fill=1)


def rule(x, y, x2, y2, color=LINE, size=0.65):
    c.setStrokeColor(colors.HexColor(color))
    c.setLineWidth(size)
    c.line(x, H - y, x2, H - y2)


def link(url, x, y, w, h):
    c.linkURL(url, (x, H - y - h, x + w, H - y), relative=0, thickness=0)


def label(
    s, x, baseline, size=11, weight="Regular", color=INK, align="left", width=None, dest=None, tracking=None
):
    spacing = -size * 0.018 if tracking is None else tracking
    value_width = pdfmetrics.stringWidth(s, weight, size) + spacing * (len(s) - 1)
    if width and value_width > width + 0.2:
        raise ValueError((s, round(value_width, 1), "wider than", width))
    if align == "right":
        x -= value_width
    elif align == "center":
        x -= value_width / 2
    if x < 0 or x + value_width > W:
        raise ValueError("Text outside page: " + s)
    t = c.beginText(x, H - baseline)
    t.setFont(weight, size)
    t.setFillColor(colors.HexColor(color))
    t.setCharSpace(spacing)
    t.textOut(s)
    c.drawText(t)
    if dest:
        link(dest, x - 2, baseline - size, value_width + 4, size + 5)
    return value_width


def arrow(x, y, color):
    for a, b, d, e in ((0, 6, 6, 0), (1, 0, 6, 0), (6, 0, 6, 5)):
        rule(x + a, y + b, x + d, y + e, color, 1.1)


def badge(x, y):
    rounded(x, y, 23, 23, 6.8, GREEN)
    for verts, col in (
        ([(6, 16), (20, 8), (34, 16), (20, 24)], WHITE),
        ([(6, 22), (10.2, 19.6), (20, 25.2), (29.8, 19.6), (34, 22), (20, 30)], MINT),
    ):
        p = c.beginPath()
        for idx, (a, b) in enumerate(verts):
            (p.lineTo if idx else p.moveTo)(x + a * 0.575, H - y - b * 0.575)
        p.close()
        c.setFillColor(colors.HexColor(col))
        c.drawPath(p, fill=1, stroke=0)


def shared(num, tab):
    c.bookmarkPage("section" + str(num))
    c.addOutlineEntry(tab, "section" + str(num), level=0)
    badge(L, 30)
    label("SpaceFlow", L + 30, 47.7, 17.6, "Heavy", tracking=-0.65)
    link(PAGE, L, 28, 126, 29)
    label("chipmunk-dev   /   개인 프로젝트", R, 45.6, 10, "Bold", GRAY, "right", dest=REPO)
    rule(L, 69, R, 69)
    rule(L, 787, R, 787)
    label("SpaceFlow   /   v1.2", L, 808, 9.5, "Bold", GREEN)
    label(tab, R - 55, 808, 9.5, "Regular", GRAY, "right")
    label(f"0{num}   /   02", R, 808, 9.5, "Bold", INK, "right")


def qr(x, y, w):
    code = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=1, border=4)
    code.add_data(PAGE)
    code.make(fit=True)
    grid = code.get_matrix()
    unit = w / len(grid)
    rounded(x, y, w, w, 5, WHITE)
    c.setFillColor(colors.HexColor("#0A2D21"))
    p = c.beginPath()
    for row, line in enumerate(grid):
        for col, on in enumerate(line):
            if on:
                p.rect(x + unit * col, H - y - unit * (row + 1), unit + 0.026, unit + 0.026)
    c.drawPath(p, stroke=0, fill=1, fillMode=1)
    link(PAGE, x, y, w, w)


def button(x, y, w, text, url, fill=WHITE):
    rounded(x, y, w, 26, 6, fill)
    label(text, x + 10, y + 16.8, 10.3, "Bold", INK, width=w - 31)
    arrow(x + w - 16, y + 9.5, GREEN)
    link(url, x, y, w, 26)


def picture(image_path, x, y, width, height, radius=9):
    c.saveState()
    p = c.beginPath()
    p.roundRect(x, H - y - height, width, height, radius)
    c.clipPath(p, fill=0, stroke=0)
    c.drawImage(str(image_path), x, H - y - height, width=width, height=height)
    c.restoreState()
    c.setStrokeColor(colors.HexColor(LINE))
    c.setLineWidth(0.65)
    c.roundRect(x, H - y - height, width, height, radius, stroke=1, fill=0)


def cover():
    shared(1, "프로젝트 개요")
    label("공유 오피스 3D 좌석 예약", L, 111, 32, "Heavy", tracking=-1.22)
    label(
        "창가 자리를 3D로 고르고, 누군가 먼저 예약하면 같은 시간에 비어 있는 대안을 찾습니다.",
        L,
        136,
        12.1,
        "Regular",
        TEXT,
        width=R - L,
    )
    label(
        "PHP 8.4   ·   Laravel 13   ·   MySQL 8.4      /      React 19   ·   TypeScript   ·   Three.js",
        L,
        159,
        10.4,
        "Bold",
        GREEN,
        width=R - L,
        tracking=-0.1,
    )
    picture(TEMP / "floor.jpg", L, 178, R - L, (R - L) * 1280 / 1800)
    link(ORIGIN + "/", L, 178, R - L, (R - L) * 1280 / 1800)
    label("성수 라운지", L, 565, 9.4, "Bold", GREEN)
    label(
        "좌석 22개와 회의실 2개를 배치도와 목록에서 같은 조건으로 비교합니다.",
        L + 57,
        565,
        9.4,
        "Regular",
        GRAY,
        width=R - L - 57,
    )
    for i, (x, metric, desc) in enumerate(
        [
            (L, "20명 × 20회", "로컬 동시 예약 실험"),
            (L + 185, "매회 1건", "같은 시간과 좌석에 확정"),
            (L + 366, "380건", "총 400건 중 충돌 응답"),
        ]
    ):
        if i:
            rule(x - 24, 590, x - 24, 631)
        label(metric, x, 609, 21, "Heavy", INK, width=150)
        label(desc, x, 628, 10.1, "Regular", GRAY, width=150)
    rounded(L, 652, R - L, 114, 12, DARK)
    label("웹 포트폴리오", L + 17, 679, 15, "Bold", WHITE)
    label("spaceflow.cold-swallow.workers.dev/portfolio/", L + 113, 678.5, 9.5, "Regular", MINT, dest=PAGE)
    button(L + 17, 692, 101, "프로젝트 소개", PAGE, MINT)
    button(L + 124, 692, 87, "직접 체험", ORIGIN + "/")
    button(L + 217, 692, 88, "1분 영상", ORIGIN + "/?video=1")
    button(L + 311, 692, 86, "GitHub", REPO)
    label(
        "체험판은 새로고침하면 초기화됩니다. 영상은 로컬 PHP 서버에서 촬영했습니다.",
        L + 17,
        746,
        9.65,
        "Regular",
        "#E2F0EA",
        width=382,
    )
    qr(R - 97, 668, 82)
    c.showPage()


def source_line(x, y, heading, target, max_w=155):
    size = label(heading, x, y, 9.8, "Bold", GREEN, width=max_w)
    arrow(x + size + 5, y - 6.5, GREEN)
    link(target, x - 1, y - 12, size + 15, 17)


def technical():
    shared(2, "기술 설계와 검증")
    label("같은 자리를 동시에 예약하면?", L, 110, 27, "Heavy", tracking=-1)
    label("두 회원이 오전 10시부터 한 시간 동안 B03을 요청한 장면입니다.", L, 134, 11.8, "Regular", TEXT)
    rounded(L, 152, R - L, 135, 12, SOFT)
    for x, name in ((L + 17, "동시 요청"), (L + 195, "Laravel 응답"), (L + 339, "다음 상태")):
        label(name, x, 175, 9.8, "Bold", GRAY)
    rule(L + 17, 185, R - 17, 185, "#CCDFD3")
    for i, (member, status, result, bg, fg) in enumerate(
        [
            ("회원 A    /    B03", "201   Created", "예약 1건 확정", "#C7ECD8", "#005541"),
            ("회원 B    /    B03", "409   Conflict", "2.25m 옆 B04 제안", "#FDE4CD", "#884214"),
        ]
    ):
        y = 211 + 42 * i
        label(member, L + 18, y, 12, "Bold", INK)
        rule(L + 132, y - 4, L + 174, y - 4, GRAY, 0.95)
        rule(L + 170, y - 8, L + 174, y - 4, GRAY, 0.95)
        rule(L + 170, y, L + 174, y - 4, GRAY, 0.95)
        rounded(L + 189, y - 17, 105, 25, 6, bg)
        label(status, L + 241.5, y - 1, 11.2, "Bold", fg, "center", width=99)
        label(result, L + 339, y, 11.7, "Bold", INK, width=R - L - 348)
    label("01", L, 321, 11.5, "Heavy", GREEN)
    label("30분 단위 점유와 중복 방지", L + 28, 321, 16, "Bold")
    source_line(R - 86, 320, "예약 서비스", CODE + "api/app/Services/ReservationService.php")
    label(
        "저장 시 공간을 잠그고 가용 상태를 다시 확인합니다. 10시부터 11시까지의 예약은 두 칸을 차지합니다.",
        L + 28,
        342,
        10.45,
        "Regular",
        TEXT,
        width=R - L - 28,
    )
    label(
        "MySQL의 공간·시각 기본 키와 회원·시각 고유 키가 좌석 중복과 한 사람의 이중 예약을 막습니다.",
        L + 28,
        358,
        10.45,
        "Regular",
        TEXT,
        width=R - L - 28,
    )
    for i, period in enumerate(["10:00 - 10:30", "10:30 - 11:00"]):
        x = L + 28 + (R - L - 22) / 2 * i
        width = (R - L - 34) / 2
        rounded(x, 371, width, 25, 5, "#DAF2E4")
        label(period, x + width / 2, 388, 11, "Bold", GREEN, "center")
    label("02", L, 430, 11.5, "Heavy", GREEN)
    label("응답 유실과 운영 설정 변경", L + 28, 430, 16, "Bold")
    source_line(R - 86, 429, "트랜잭션", CODE + "api/app/Services/WriteTransaction.php")
    label(
        "같은 회원이 같은 요청 키와 입력으로 재시도하면 24시간 안에는 기존 성공 응답을 돌려줍니다.",
        L + 28,
        451,
        10.45,
        "Regular",
        TEXT,
        width=R - L - 28,
    )
    label(
        "운영자가 좌석 위치·정원·영업시간을 바꾸면 저장 직전에 버전과 기존 일정을 다시 검사합니다.",
        L + 28,
        467,
        10.45,
        "Regular",
        TEXT,
        width=R - L - 28,
    )
    label("03", L, 503, 11.5, "Heavy", GREEN)
    label("동시 예약 실험과 검증 범위", L + 28, 503, 16, "Bold")
    source_line(R - 86, 502, "실험 코드", CODE + "api/tests/Feature/BookingConcurrencyTest.php")
    label(
        "서로 다른 MySQL 연결 20개로 같은 자리를 요청했습니다. 20회 모두 예약 1행과 점유 2행이 남았고,",
        L + 28,
        524,
        10.45,
        "Regular",
        TEXT,
        width=R - L - 28,
    )
    label(
        "나머지 19건은 매회 충돌로 처리됐습니다. 중복 방지 검증이며 실제 서비스의 처리량은 측정하지 않았습니다.",
        L + 28,
        540,
        10.45,
        "Regular",
        TEXT,
        width=R - L - 28,
    )
    rounded(L, 566, R - L, 113, 10, "#F2F5F4")
    label("클라이언트와 서버의 역할", L + 17, 591, 13, "Bold")
    label(
        "React와 Three.js는 같은 공간 ID로 3D 배치도와 목록의 선택을 동기화합니다. WebGL을 사용할 수",
        L + 17,
        610,
        10.3,
        "Regular",
        TEXT,
        width=R - L - 33,
    )
    label(
        "없는 기기에서는 목록으로 예약합니다. 실제 예약 판정은 로컬 Laravel 서버와 MySQL이 처리합니다.",
        L + 17,
        626,
        10.3,
        "Regular",
        TEXT,
        width=R - L - 33,
    )
    source_line(L + 17, 655, "설계 결정과 ERD", CODE + "docs/architecture.md")
    source_line(L + 161, 655, "API 명세", CODE + "contracts/openapi.json")
    source_line(L + 268, 655, "테스트 결과", CODE + "docs/verification.md")
    source_line(L + 395, 655, "AI 활용 내역", CODE + "docs/AI-USAGE.md")
    label("AI 활용 범위", L, 710, 11.4, "Bold", GREEN)
    label(
        "기획·구현·테스트·문서 및 영상 편집에 OpenAI Codex를 사용했습니다. 첫 화면 일러스트는 OpenAI 이미지",
        L,
        730,
        10.3,
        "Regular",
        TEXT,
        width=R - L,
    )
    label(
        "생성으로, 배경음은 Sound로 제작했습니다. 서비스 실행 중에는 외부 AI를 호출하지 않습니다.",
        L,
        746,
        10.3,
        "Regular",
        TEXT,
        width=R - L,
    )
    label("github.com/chipmunk-dev/SpaceFlow", L, 770, 10.2, "Bold", GREEN, dest=REPO)
    c.showPage()


def build():
    global c
    prepare()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    for weight in ("Regular", "Bold", "Heavy"):
        pdfmetrics.registerFont(TTFont(weight, str(TEMP / f"SFText-{weight}.ttf")))
    subprocess.run(
        [
            os.environ.get("FFMPEG", "ffmpeg"),
            "-v",
            "error",
            "-y",
            "-i",
            str(WEB / "screens/floor.webp"),
            "-frames:v",
            "1",
            "-q:v",
            "2",
            str(TEMP / "floor.jpg"),
        ],
        check=True,
    )
    tmp = TEMP / "document.pdf"
    c = canvas.Canvas(
        str(tmp), pagesize=A4, pageCompression=1, lang="ko-KR", initialFontName="Regular", initialFontSize=11
    )
    c.setTitle("SpaceFlow | 공유 오피스 3D 좌석 예약 포트폴리오")
    c.setAuthor("chipmunk-dev")
    c.setSubject("PHP · Laravel · MySQL · React · Three.js")
    c.setCreator("SpaceFlow portfolio")
    c.setKeywords("SpaceFlow, PHP, Laravel, MySQL, React, TypeScript, Three.js, 좌석 예약, 동시성")
    cover()
    technical()
    c.save()
    shutil.copyfile(tmp, OUTPUT)
    shutil.copyfile(tmp, WEB / "SpaceFlow.pdf")
    print("PDF ready:", OUTPUT.stat().st_size, "bytes")


if __name__ == "__main__":
    build()
