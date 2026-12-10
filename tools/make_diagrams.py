"""
Renders the two diagrams the report needs:

    docs/diagrams/erd.png                crow's-foot ER diagram, 14 entities
    docs/diagrams/relational-schema.png  relational schema, every column

    python tools/make_diagrams.py
"""

import math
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
F_HEAD = font("seguisb.ttf", 21)
F_BODY = font("segoeui.ttf", 16)
F_MONO = font("consola.ttf", 15)
F_SMALL = font("segoeui.ttf", 14)
F_REL = font("seguisb.ttf", 15)

INK = (31, 31, 36)
GREY = (115, 115, 131)
LINE = (140, 140, 155)
WHITE = (255, 255, 255)
BRAND = (192, 47, 47)
BRAND_DARK = (134, 34, 34)
NEW_BLUE = (37, 99, 135)
BORDER = (205, 205, 212)

HEAD_H = 42
ROW_H = 25
PAD = 12


def geometry(x, y, w, n_rows, row_h=ROW_H, head_h=HEAD_H, pad=PAD):
    h = head_h + pad * 2 + row_h * n_rows
    return {"x": x, "y": y, "w": w, "h": h, "cx": x + w / 2, "cy": y + h / 2}


def draw_box(draw, geo, title, rows, accent=BRAND, row_h=ROW_H, head_h=HEAD_H, pad=PAD):
    x, y, w, h = geo["x"], geo["y"], geo["w"], geo["h"]
    draw.rounded_rectangle((x, y, x + w, y + h), radius=10, fill=WHITE, outline=BORDER, width=2)
    draw.rounded_rectangle((x, y, x + w, y + head_h), radius=10, fill=accent)
    draw.rectangle((x, y + head_h - 12, x + w, y + head_h), fill=accent)
    draw.text((x + 14, y + 9), title, font=F_HEAD, fill=WHITE)

    ty = y + head_h + pad
    for row in rows:
        name, marker = row[0], row[1]
        extra = row[2] if len(row) > 2 else ""
        if marker:
            colour = BRAND_DARK if marker.startswith("PK") else GREY
            draw.text((x + 12, ty), marker, font=F_SMALL, fill=colour)
        draw.text((x + 62, ty), name, font=F_BODY, fill=INK)
        if marker.startswith("PK"):
            width = draw.textlength(name, font=F_BODY)
            draw.line((x + 62, ty + 19, x + 62 + width, ty + 19), fill=INK, width=1)
        if extra:
            draw.text((x + w - 12 - draw.textlength(extra, font=F_SMALL), ty + 1), extra,
                      font=F_SMALL, fill=GREY)
        ty += row_h


def edge_point(geo, towards):
    cx, cy = geo["cx"], geo["cy"]
    dx, dy = towards[0] - cx, towards[1] - cy
    if dx == 0 and dy == 0:
        return cx, cy
    hw, hh = geo["w"] / 2 + 3, geo["h"] / 2 + 3
    scale = min(hw / abs(dx) if dx else 9e9, hh / abs(dy) if dy else 9e9)
    return cx + dx * scale, cy + dy * scale


def crow_foot(draw, tip, origin, size=15):
    angle = math.atan2(tip[1] - origin[1], tip[0] - origin[0])
    for off in (-0.55, 0.0, 0.55):
        a = angle + off
        draw.line((tip[0], tip[1],
                   tip[0] - size * math.cos(a), tip[1] - size * math.sin(a)),
                  fill=LINE, width=2)


def one_tick(draw, tip, origin, size=11):
    angle = math.atan2(tip[1] - origin[1], tip[0] - origin[0]) + math.pi / 2
    dx, dy = size * math.cos(angle), size * math.sin(angle)
    draw.line((tip[0] - dx, tip[1] - dy, tip[0] + dx, tip[1] + dy), fill=LINE, width=2)


# =============================================================================
# 1. ERD
# =============================================================================

ERD_W, ERD_H = 2320, 1560
COLS = [55, 640, 1225, 1810]
ROWS = [120, 505, 900, 1285]
W = 405

ERD = {
    # key: (column, row, accent, [(attr, marker)])
    "donor": (0, 0, BRAND, [
        ("Donor_ID", "PK"), ("Full_Name", ""), ("ABO_Rh", ""),
        ("Eligibility_Status", ""), ("Last_Donation_Date", ""),
    ]),
    "donation": (1, 0, BRAND, [
        ("DIN", "PK"), ("Donor_ID", "FK"), ("Collection_Date_Time", ""),
        ("Facility_ID", "FK"), ("Staff_ID", "FK"), ("Status", ""),
    ]),
    "blood_unit": (2, 0, BRAND, [
        ("Unit_ID", "PK"), ("DIN", "FK"), ("Product_Code", "FK"),
        ("Expiration_Date_Time", ""), ("Current_Status", ""),
        ("Current_Facility_ID", "FK"), ("Status_Updated_At", ""),
    ]),
    "issue": (3, 0, BRAND, [
        ("Issue_ID", "PK"), ("Request_ID", "FK"), ("Unit_ID", "FK"),
        ("Patient_ID", "FK"), ("Sample_ID", "FK"),
        ("Crossmatch_Result", ""), ("Issued_By", "FK"),
    ]),
    "product_reference": (0, 1, BRAND, [
        ("Product_Code", "PK"), ("Component_Class", ""),
        ("Shelf_Life_Days", ""), ("Storage_Temp_Min/Max", ""),
    ]),
    "testing_result": (1, 1, BRAND, [
        ("Test_ID", "PK"), ("DIN", "FK"), ("Unit_ID", "FK"),
        ("Test_Type", ""), ("Test_Status", ""), ("Technician_ID", "FK"),
    ]),
    "unit_status_history": (2, 1, NEW_BLUE, [
        ("History_ID", "PK"), ("Unit_ID", "FK"), ("Old_Status", ""),
        ("New_Status", ""), ("Changed_By", "FK"), ("Reason", ""),
    ]),
    "blood_request": (3, 1, BRAND, [
        ("Request_ID", "PK"), ("Hospital_ID", "FK"), ("Patient_ID", "FK"),
        ("Required_ABO_Rh", ""), ("Quantity", ""), ("Urgency", ""),
        ("Needed_By", ""), ("Status", ""),
    ]),
    "facility": (0, 2, BRAND, [
        ("Facility_ID", "PK"), ("Facility_Name", ""),
        ("Address", ""), ("Facility_Type", ""),
    ]),
    "staff": (1, 2, BRAND, [
        ("Staff_ID", "PK"), ("Full_Name", ""), ("Role", ""),
        ("Email", ""), ("Facility_ID", "FK"),
    ]),
    "unit_transfer": (2, 2, NEW_BLUE, [
        ("Transfer_ID", "PK"), ("Unit_ID", "FK"), ("From_Facility_ID", "FK"),
        ("To_Facility_ID", "FK"), ("Transferred_By", "FK"),
    ]),
    "patient_sample": (3, 2, BRAND, [
        ("Sample_ID", "PK"), ("Patient_ID", "FK"), ("Request_ID", "FK"),
        ("Collected_At", ""), ("Received_At", ""), ("Testing_Status", ""),
    ]),
    "hospital": (0, 3, BRAND, [
        ("Hospital_ID", "PK"), ("Hospital_Name", ""),
        ("Contact_Person", ""), ("Email", ""),
    ]),
    "patient": (1, 3, BRAND, [
        ("Patient_ID", "PK"), ("Full_Name", ""), ("ABO_Rh", ""),
        ("Hospital_ID", "FK"), ("MRN", ""),
    ]),
}

GEO = {}
for key, (col, row_i, accent, attrs) in ERD.items():
    GEO[key] = geometry(COLS[col], ROWS[row_i], W, len(attrs))

RELATIONSHIPS = [
    ("donor", "donation", "1:M"),
    ("donation", "blood_unit", "1:M"),
    ("blood_unit", "issue", "1:1"),
    ("product_reference", "blood_unit", "1:M"),
    ("donation", "testing_result", "1:M"),
    ("blood_unit", "testing_result", "1:M"),
    ("blood_unit", "unit_status_history", "1:M"),
    ("blood_unit", "unit_transfer", "1:M"),
    ("facility", "staff", "1:M"),
    ("facility", "donation", "1:M"),
    ("staff", "donation", "1:M"),
    ("hospital", "patient", "1:M"),
    ("patient", "blood_request", "1:M"),
    ("hospital", "blood_request", "1:M"),
    ("blood_request", "patient_sample", "1:M"),
    ("blood_request", "issue", "1:M"),
    ("patient_sample", "issue", "1:M"),
]

img = Image.new("RGB", (ERD_W, ERD_H), WHITE)
draw = ImageDraw.Draw(img)

draw.text((55, 30), "Entity-Relationship Diagram — Blood Bank Management System",
          font=F_TITLE, fill=INK)
draw.text((55, 72),
          "Crow's foot notation · 14 entities · blue headers were added after Milestone 1 · PK underlined, FK = foreign key",
          font=F_SUB, fill=GREY)

# connectors under the boxes; cardinals are redrawn afterwards so the boxes
# cannot hide them
segments = []
for a, b, label in RELATIONSHIPS:
    A, B = GEO[a], GEO[b]
    pa = edge_point(A, (B["cx"], B["cy"]))
    pb = edge_point(B, (A["cx"], A["cy"]))
    segments.append((pa, pb, label))
    draw.line((pa[0], pa[1], pb[0], pb[1]), fill=LINE, width=2)

for key, (col, row_i, accent, attrs) in ERD.items():
    draw_box(draw, GEO[key], key, attrs, accent=accent)

# cardinality marks and labels on top
for pa, pb, label in segments:
    if label == "1:1":
        one_tick(draw, pb, pa)
    else:
        crow_foot(draw, pb, pa)
    one_tick(draw, pa, pb)
    mx, my = (pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2
    tw = draw.textlength(label, font=F_REL)
    draw.rectangle((mx - tw / 2 - 4, my - 10, mx + tw / 2 + 4, my + 10), fill=WHITE)
    draw.text((mx - tw / 2, my - 9), label, font=F_REL, fill=GREY)

img.save(os.path.join(OUT, "erd.png"), "PNG")
print("wrote erd.png", img.size)


# =============================================================================
# 2. Relational schema
# =============================================================================

SCHEMA = [
    ("facility", [
        ("Facility_ID", "PK", "integer"), ("Facility_Name", "", "varchar(120)"),
        ("Address", "", "varchar(255)"), ("Facility_Type", "", "varchar(20)"),
    ]),
    ("staff", [
        ("Staff_ID", "PK", "integer"), ("Full_Name", "", "varchar(120)"),
        ("Role", "", "varchar(20)"), ("Email", "", "varchar(120)"),
        ("Phone", "", "varchar(20)"), ("Facility_ID", "FK", "→ facility"),
    ]),
    ("donor", [
        ("Donor_ID", "PK", "integer"), ("Full_Name", "", "varchar(120)"),
        ("Date_of_Birth", "", "date"), ("Gender", "", "varchar(10)"),
        ("ABO_Rh", "", "varchar(3)"), ("Contact_Number", "", "varchar(20)"),
        ("Eligibility_Status", "", "varchar(25)"), ("Deferred_Flag", "", "boolean"),
        ("Last_Donation_Date", "", "date"),
    ]),
    ("product_reference", [
        ("Product_Code", "PK", "varchar(10)"), ("Component_Class", "", "varchar(20)"),
        ("Modifier", "", "varchar(30)"), ("Shelf_Life_Days", "", "integer"),
        ("Storage_Temp_Min", "", "numeric(4,1)"), ("Storage_Temp_Max", "", "numeric(4,1)"),
    ]),
    ("donation", [
        ("DIN", "PK", "char(13)"), ("Donor_ID", "FK", "→ donor"),
        ("Collection_Date_Time", "", "timestamptz"), ("Facility_ID", "FK", "→ facility"),
        ("Staff_ID", "FK", "→ staff"), ("Donation_Type", "", "varchar(20)"),
        ("Volume_ML", "", "integer"), ("Container_Catalog_No", "", "varchar(30)"),
        ("Container_Lot_No", "", "varchar(30)"), ("Status", "", "varchar(15)"),
    ]),
    ("blood_unit", [
        ("Unit_ID", "PK", "integer"), ("DIN", "FK", "→ donation"),
        ("Unit_Suffix", "", "varchar(2)"), ("Product_Code", "FK", "→ product_reference"),
        ("ABO_Rh", "", "varchar(3)"), ("Volume_ML", "", "integer"),
        ("Storage_Location", "", "varchar(40)"), ("Expiration_Date_Time", "", "timestamptz"),
        ("Last_Tested_At", "", "timestamptz"), ("Current_Status", "", "varchar(20)"),
        ("Discard_Reason", "", "text"), ("Current_Facility_ID", "FK", "→ facility"),
        ("Status_Updated_At", "", "timestamptz"),
    ]),
    ("testing_result", [
        ("Test_ID", "PK", "integer"), ("DIN", "FK", "→ donation"),
        ("Unit_ID", "FK", "→ blood_unit"), ("Test_Type", "", "varchar(20)"),
        ("Result_Value", "", "varchar(30)"), ("Test_Status", "", "varchar(12)"),
        ("Test_Timestamp", "", "timestamptz"), ("Technician_ID", "FK", "→ staff"),
    ]),
    ("hospital", [
        ("Hospital_ID", "PK", "integer"), ("Hospital_Name", "", "varchar(120)"),
        ("Contact_Person", "", "varchar(120)"), ("Phone", "", "varchar(20)"),
        ("Email", "", "varchar(120)"),
    ]),
    ("patient", [
        ("Patient_ID", "PK", "integer"), ("Full_Name", "", "varchar(120)"),
        ("Date_of_Birth", "", "date"), ("ABO_Rh", "", "varchar(3)"),
        ("Hospital_ID", "FK", "→ hospital"), ("MRN", "", "varchar(20)"),
    ]),
    ("blood_request", [
        ("Request_ID", "PK", "integer"), ("Hospital_ID", "FK", "→ hospital"),
        ("Patient_ID", "FK", "→ patient"), ("Required_ABO_Rh", "", "varchar(3)"),
        ("Requested_Product_Code", "FK", "→ product_reference"),
        ("Quantity", "", "integer"), ("Urgency", "", "varchar(10)"),
        ("Request_Date", "", "timestamptz"), ("Needed_By", "", "timestamptz"),
        ("Status", "", "varchar(20)"),
    ]),
    ("patient_sample", [
        ("Sample_ID", "PK", "integer"), ("Patient_ID", "FK", "→ patient"),
        ("Request_ID", "FK", "→ blood_request"), ("Collected_At", "", "timestamptz"),
        ("Received_At", "", "timestamptz"), ("Testing_Status", "", "varchar(15)"),
        ("Collected_By", "FK", "→ staff"),
    ]),
    ("issue", [
        ("Issue_ID", "PK", "integer"), ("Request_ID", "FK", "→ blood_request"),
        ("Unit_ID", "FK", "→ blood_unit (unique)"), ("Patient_ID", "FK", "→ patient"),
        ("Sample_ID", "FK", "→ patient_sample"), ("Crossmatch_Result", "", "varchar(12)"),
        ("Issued_By", "FK", "→ staff"), ("Issue_Timestamp", "", "timestamptz"),
    ]),
    ("unit_status_history", [
        ("History_ID", "PK", "bigint"), ("Unit_ID", "FK", "→ blood_unit"),
        ("Old_Status", "", "varchar(20)"), ("New_Status", "", "varchar(20)"),
        ("Changed_At", "", "timestamptz"), ("Changed_By", "FK", "→ staff"),
        ("Reason", "", "text"),
    ]),
    ("unit_transfer", [
        ("Transfer_ID", "PK", "integer"), ("Unit_ID", "FK", "→ blood_unit"),
        ("From_Facility_ID", "FK", "→ facility"), ("To_Facility_ID", "FK", "→ facility"),
        ("Transferred_At", "", "timestamptz"), ("Transferred_By", "FK", "→ staff"),
        ("Reason", "", "text"),
    ]),
]

LEFT = SCHEMA[:7]
RIGHT = SCHEMA[7:]

SCH_W = 2180
COL_W = 1010
COL_X = [55, 1115]
ROW_GAP = 22

heights = {}
for name, cols in SCHEMA:
    heights[name] = HEAD_H + PAD * 2 + ROW_H * len(cols)

left_h = sum(heights[n] for n, _ in LEFT) + ROW_GAP * (len(LEFT) - 1)
right_h = sum(heights[n] for n, _ in RIGHT) + ROW_GAP * (len(RIGHT) - 1)
body_h = max(left_h, right_h)

ERD_TOP = 118
SCH_H = ERD_TOP + body_h + 60

img = Image.new("RGB", (SCH_W, SCH_H), WHITE)
draw = ImageDraw.Draw(img)
draw.text((55, 30), "Relational Schema — Blood Bank Management System",
          font=F_TITLE, fill=INK)
draw.text((55, 72),
          "PK underlined · FK = foreign key and the table it points at · blue headers were added after Milestone 1",
          font=F_SUB, fill=GREY)

NEW = {"unit_status_history", "unit_transfer"}


def draw_schema_column(items, x, start_y):
    y = start_y
    for name, cols in items:
        rows = [(c, m, t) for (c, m, t) in cols]
        geo = geometry(x, y, COL_W, len(rows))
        draw_box(draw, geo, name, rows, accent=NEW_BLUE if name in NEW else BRAND)
        y += geo["h"] + ROW_GAP


draw_schema_column(LEFT, COL_X[0], ERD_TOP)
draw_schema_column(RIGHT, COL_X[1], ERD_TOP)

img.save(os.path.join(OUT, "relational-schema.png"), "PNG")
print("wrote relational-schema.png", img.size)
