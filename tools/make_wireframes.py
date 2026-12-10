"""
Renders the two design figures the brief asks for:
    docs/diagrams/flow.png        user journeys, step by step
    docs/diagrams/wireframes.png  low-fidelity wireframes, six screens

    python tools/make_wireframes.py
"""

import os

from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "docs", "diagrams")
os.makedirs(OUT, exist_ok=True)

FONT_DIR = "C:/Windows/Fonts"


def font(name, size):
    path = os.path.join(FONT_DIR, name)
    if not os.path.exists(path):
        path = os.path.join(FONT_DIR, "arial.ttf")
    return ImageFont.truetype(path, size)


F_TITLE = font("seguisb.ttf", 30)
F_SUB = font("segoeui.ttf", 16)
F_HEAD = font("seguisb.ttf", 22)
F_STEP = font("segoeui.ttf", 20)
F_ACTOR = font("seguisb.ttf", 16)
F_SMALL = font("segoeui.ttf", 15)
F_TINY = font("segoeui.ttf", 13)

INK = (31, 31, 36)
GREY = (110, 110, 125)
LIGHT = (232, 232, 236)
BORDER = (185, 185, 196)
BRAND = (192, 47, 47)
BLUE = (37, 99, 135)
WHITE = (255, 255, 255)

ACTOR_COLOUR = {
    "Donor": BRAND,
    "Blood bank": BRAND,
    "Laboratory": BLUE,
    "Hospital": BRAND,
}

# =============================================================================
# 1. user journey flow
# =============================================================================

STEPS = [
    # (number, actor, text line 1, text line 2)
    (1, "Donor", "Registers", "as a donor"),
    (2, "Donor", "Arrives at a", "blood bank"),
    (3, "Blood bank", "Records the donation", "DIN generated (BR8)"),
    (4, "Blood bank", "Splits it into", "component units (BR7)"),
    (5, "Laboratory", "Screens the unit", "seven tests (BR4)"),
    (6, "Laboratory", "Releases the unit", "valid 72 hours (BR6)"),
    (7, "Hospital", "Searches central", "stock (BR19)"),
    (8, "Hospital", "Raises a request", "urgency + deadline"),
    (9, "Hospital", "Takes a sample", "valid 72 hours (BR17)"),
    (10, "Blood bank", "Issues the unit", "one issue only (BR15)"),
]

W, H = 1740, 566
img = Image.new("RGB", (W, H), WHITE)
draw = ImageDraw.Draw(img)

draw.text((34, 22), "User journeys — the main path through the system", font=F_TITLE, fill=INK)
draw.text((34, 62), "Numbered in the order a demonstration follows; each step writes or reads the same records",
          font=F_SUB, fill=GREY)

BOX_W, BOX_H = 292, 92
GAP = 30
X0, Y1, Y2 = 34, 150, 420

positions = {}
for index, (num, actor, line1, line2) in enumerate(STEPS):
    col = index % 5
    row = index // 5
    x = X0 + col * (BOX_W + GAP)
    y = Y1 if row == 0 else Y2
    positions[num] = (x, y)

    colour = ACTOR_COLOUR[actor]
    draw.text((x, y - 26), actor.upper(), font=F_ACTOR, fill=colour)
    draw.rounded_rectangle((x, y, x + BOX_W, y + BOX_H), radius=10, fill=(250, 250, 251),
                           outline=colour, width=2)
    draw.text((x + 14, y + 12), f"{num}.", font=F_STEP, fill=colour)
    offset = 44 if num < 10 else 58
    draw.text((x + offset, y + 12), line1, font=F_STEP, fill=INK)
    draw.text((x + offset, y + 42), line2, font=F_SMALL, fill=GREY)

    if col < 4 and num < 10:
        ax = x + BOX_W
        ay = y + BOX_H / 2
        draw.line((ax + 4, ay, ax + GAP - 8, ay), fill=GREY, width=3)
        draw.polygon([(ax + GAP - 8, ay), (ax + GAP - 20, ay - 7), (ax + GAP - 20, ay + 7)], fill=GREY)

# wrap arrow from step 5 to step 6
x5, y5 = positions[5]
x6, y6 = positions[6]
wrap_x = x5 + BOX_W + GAP / 2
draw.line((x5 + BOX_W / 2, y5 + BOX_H, x5 + BOX_W / 2, y6 - 44), fill=GREY, width=3)
draw.line((x5 + BOX_W / 2, y6 - 44, x6 + BOX_W / 2, y6 - 44), fill=GREY, width=3)
draw.line((x6 + BOX_W / 2, y6 - 44, x6 + BOX_W / 2, y6 - 10), fill=GREY, width=3)
draw.polygon([(x6 + BOX_W / 2, y6 - 10), (x6 + BOX_W / 2 - 7, y6 - 22), (x6 + BOX_W / 2 + 7, y6 - 22)], fill=GREY)

# exception branches
def callout(x, y, w, text, note):
    draw.rounded_rectangle((x, y, x + w, y + 66), radius=8, fill=(253, 246, 246),
                           outline=(226, 170, 170), width=2)
    draw.text((x + 12, y + 8), text, font=F_SMALL, fill=(150, 40, 40))
    draw.text((x + 12, y + 32), note, font=F_TINY, fill=GREY)


x5, y5 = positions[5]
callout(x5 - 60, y5 + BOX_H + 34, 352,
        "Reactive result (BR5)",
        "unit quarantined, donor deferred; never reaches step 6")

x3, y3 = positions[3]
callout(x3 - 10, y3 + BOX_H + 34, 300,
        "Expired (BR11)",
        "discarded by the sweep; cannot be issued")

draw.line((x5 + BOX_W / 2, y5 + BOX_H, x5 + BOX_W / 2, y5 + BOX_H + 34), fill=(226, 170, 170), width=2)
draw.line((x3 + BOX_W / 2, y3 + BOX_H, x3 + BOX_W / 2, y3 + BOX_H + 34), fill=(226, 170, 170), width=2)

img.save(os.path.join(OUT, "flow.png"), "PNG")
print("wrote flow.png", img.size)


# =============================================================================
# 2. wireframes
# =============================================================================

CELL_W, CELL_H = 620, 470
COLS, ROWS = 3, 2
PAD = 26
CANVAS_W = PAD + COLS * (CELL_W + PAD)
CANVAS_H = 96 + ROWS * (CELL_H + 40 + PAD)

img = Image.new("RGB", (CANVAS_W, CANVAS_H), WHITE)
draw = ImageDraw.Draw(img)
draw.text((PAD, 26), "Wireframes — the six screens the demonstration uses", font=F_TITLE, fill=INK)
draw.text((PAD, 66), "Low-fidelity sketches; the implemented screens follow the same layout", font=F_SUB, fill=GREY)


def frame(x, y, title, active=None):
    draw.text((x, y), title, font=F_HEAD, fill=INK)
    cy = y + 34
    draw.rounded_rectangle((x, cy, x + CELL_W, cy + CELL_H), radius=10, fill=WHITE,
                           outline=BORDER, width=2)
    draw.rectangle((x, cy, x + CELL_W, cy + 34), fill=(245, 245, 247))
    draw.line((x, cy + 34, x + CELL_W, cy + 34), fill=BORDER, width=1)
    draw.ellipse((x + 12, cy + 12, x + 22, cy + 22), fill=BRAND)
    nav = ["Overview", "Donors", "Blood bank", "Laboratory", "Hospital"]
    nx = x + 40
    for item in nav:
        draw.text((nx, cy + 9), item, font=F_SMALL, fill=BRAND if item == active else GREY)
        nx += draw.textlength(item, font=F_SMALL) + 14
    return x + 14, cy + 46, CELL_W - 28


def bar(x, y, w, h=10, colour=LIGHT):
    draw.rounded_rectangle((x, y, x + w, y + h), radius=4, fill=colour)


def box(x, y, w, h, label=None, fill=(250, 250, 251), outline=BORDER, size=F_SMALL):
    draw.rounded_rectangle((x, y, x + w, y + h), radius=6, fill=fill, outline=outline, width=1)
    if label:
        draw.text((x + 8, y + 7), label, font=size, fill=INK)


# 1 overview
cx, cy, cw = frame(PAD, 96, "1. Overview", "Overview")
bar(cx, cy + 4, cw * 0.55, 12, (215, 215, 220))
for i in range(4):
    box(cx + i * (cw / 4), cy + 26, cw / 4 - 8, 52)
    bar(cx + i * (cw / 4) + 8, cy + 36, 34, 7, (200, 200, 208))
    bar(cx + i * (cw / 4) + 8, cy + 50, 22, 14, (170, 170, 180))
box(cx, cy + 92, cw * 0.5 - 6, 210)
draw.text((cx + 12, cy + 100), "Start here (3 steps)", font=F_SMALL, fill=INK)
for i in range(3):
    bar(cx + 12, cy + 128 + i * 54, cw * 0.5 - 34, 9)
    bar(cx + 12, cy + 142 + i * 54, cw * 0.5 - 60, 8, (240, 240, 243))
box(cx + cw * 0.5, cy + 92, cw * 0.5 - 6, 210)
draw.text((cx + cw * 0.5 + 12, cy + 100), "Stock by facility", font=F_SMALL, fill=INK)
for i in range(4):
    bar(cx + cw * 0.5 + 12, cy + 132 + i * 22, cw * 0.5 - 40, 8)

# 2 donors
cx, cy, cw = frame(PAD + CELL_W + PAD, 96, "2. Donors", "Donors")
box(cx, cy + 4, cw - 90, 30, "search name / phone / group")
box(cx + cw - 84, cy + 4, 84, 30, fill=BRAND, outline=BRAND)
draw.text((cx + cw - 72, cy + 11), "Search", font=F_TINY, fill=WHITE)
for r in range(7):
    yy = cy + 52 + r * 30
    bar(cx, yy, cw, 22, (247, 247, 249))
    bar(cx + 8, yy + 7, 90, 8)
    bar(cx + 130, yy + 7, 40, 8, (205, 205, 212))
    bar(cx + 200, yy + 7, 60, 8, (225, 225, 230))
    box(cx + cw - 150, yy + 3, 62, 16, "Eligible", outline=(150, 200, 170))
    box(cx + cw - 78, yy + 3, 62, 16, "No", outline=(220, 190, 150))

# 3 record donation
cx, cy, cw = frame(PAD + 2 * (CELL_W + PAD), 96, "3. Record a donation", "Blood bank")
draw.text((cx, cy + 2), "1 · Donor", font=F_SMALL, fill=GREY)
for i in range(4):
    bx = cx + (i % 2) * (cw / 2)
    by = cy + 22 + (i // 2) * 34
    box(bx, by, cw / 2 - 8, 28)
    draw.ellipse((bx + 8, by + 9, bx + 18, by + 19), outline=BRAND if i == 0 else BORDER, width=2)
    if i == 0:
        draw.ellipse((bx + 10, by + 11, bx + 16, by + 17), fill=BRAND)
    bar(bx + 26, by + 8, 70, 9)
box(cx, cy + 92, cw, 22, "Not eligible today (8) — opens a list", size=F_TINY)
draw.text((cx, cy + 126), "2 · Collection", font=F_SMALL, fill=GREY)
for i in range(4):
    bx = cx + (i % 2) * (cw / 2)
    by = cy + 146 + (i // 2) * 40
    draw.text((bx, by), "label", font=F_TINY, fill=GREY)
    box(bx, by + 14, cw / 2 - 8, 22)
draw.text((cx, cy + 232), "3 · Components", font=F_SMALL, fill=GREY)
for i in range(4):
    bx = cx + (i % 2) * (cw / 2)
    by = cy + 252 + (i // 2) * 28
    draw.rectangle((bx + 6, by + 6, bx + 18, by + 18), outline=BRAND if i == 2 else BORDER, width=2)
    if i == 2:
        draw.rectangle((bx + 9, by + 9, bx + 15, by + 15), fill=BRAND)
    bar(bx + 26, by + 7, 60, 9)
box(cx + cw - 124, cy + 330, 124, 28, fill=BRAND, outline=BRAND)
draw.text((cx + cw - 112, cy + 337), "Record donation", font=F_TINY, fill=WHITE)

# 4 unit detail
cx, cy, cw = frame(PAD, 96 + CELL_H + 40, "4. Unit detail", "Blood bank")
box(cx, cy, cw * 0.36 - 6, 250)
for i in range(7):
    bar(cx + 10, cy + 14 + i * 30, 40, 7, (200, 200, 208))
    bar(cx + 70, cy + 14 + i * 30, cw * 0.36 - 100, 7)
box(cx + cw * 0.36, cy, cw * 0.64 - 6, 110)
draw.text((cx + cw * 0.36 + 10, cy + 8), "Screening tests", font=F_SMALL, fill=INK)
for r in range(3):
    bar(cx + cw * 0.36 + 10, cy + 34 + r * 22, cw * 0.64 - 40, 8)
box(cx + cw * 0.36, cy + 120, cw * 0.64 - 6, 130)
draw.text((cx + cw * 0.36 + 10, cy + 128), "Actions", font=F_SMALL, fill=INK)
for i in range(4):
    bx = cx + cw * 0.36 + 10 + (i % 2) * ((cw * 0.64 - 26) / 2)
    by = cy + 152 + (i // 2) * 46
    box(bx, by, (cw * 0.64 - 40) / 2, 38)
box(cx, cy + 262, cw, 40)
bar(cx + 10, cy + 276, 60, 8, (200, 200, 208))
bar(cx + 90, cy + 276, 120, 8)
box(cx + 230, cy + 272, 78, 18, "Quarantined", outline=(220, 170, 170))

# 5 laboratory
cx, cy, cw = frame(PAD + CELL_W + PAD, 96 + CELL_H + 40, "5. Laboratory", "Laboratory")
for card in range(2):
    by = cy + card * 130
    box(cx, by, cw, 118)
    bar(cx + 12, by + 12, 130, 9)
    box(cx + 148, by + 8, 96, 17, "Needs testing", outline=(220, 190, 150), size=F_TINY)
    bar(cx + 12, by + 30, 180, 7, (225, 225, 230))
    bar(cx + 12, by + 44, 230, 7, (235, 235, 240))
    draw.text((cx + 12, by + 64), "Completed 0 / 7", font=F_TINY, fill=GREY)
    for i in range(3):
        box(cx + 148 + i * 100, by + 62, 92, 24)
    box(cx + cw - 80, by + 62, 68, 24, fill=BRAND, outline=BRAND)
    draw.text((cx + cw - 70, by + 67), "Record", font=F_TINY, fill=WHITE)
box(cx, cy + 274, cw, 60)
draw.text((cx + 12, cy + 282), "Crossmatch samples", font=F_SMALL, fill=INK)
bar(cx + 12, cy + 306, cw - 24, 8)

# 6 hospital search
cx, cy, cw = frame(PAD + 2 * (CELL_W + PAD), 96 + CELL_H + 40, "6. Hospital search", "Hospital")
for i in range(3):
    box(cx + i * (cw / 3), cy + 4, cw / 3 - 8, 28)
box(cx + cw - 84, cy + 4, 84, 28, fill=BRAND, outline=BRAND)
draw.text((cx + cw - 72, cy + 11), "Search", font=F_TINY, fill=WHITE)
for r in range(5):
    yy = cy + 48 + r * 32
    bar(cx, yy, cw, 24, (247, 247, 249))
    bar(cx + 8, yy + 8, 110, 8)
    bar(cx + 130, yy + 8, 90, 8, (222, 222, 228))
    box(cx + 232, yy + 4, 44, 16, "O+", outline=(150, 200, 170))
    bar(cx + 288, yy + 8, 70, 8, (222, 222, 228))
    box(cx + cw - 70, yy + 4, 62, 17, "Request")
draw.text((cx, cy + 216), "No stock?  [ Create a request ]", font=F_TINY, fill=GREY)

img.save(os.path.join(OUT, "wireframes.png"), "PNG")
print("wrote wireframes.png", img.size)
