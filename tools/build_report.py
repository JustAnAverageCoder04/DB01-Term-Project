"""
Builds the final report .docx from the project's own artefacts.

    python tools/build_report.py

Reads:  docs/diagrams/*.png, docs/screenshots/*.png
Writes: ../BloodBank Final Report 30621, 31545.docx
"""

import os

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, ".."))
OUT = os.path.abspath(os.path.join(ROOT, "..", "BloodBank Final Report 30621, 31545.docx"))

BRAND = RGBColor(0x8B, 0x1A, 0x1A)
GREY = RGBColor(0x55, 0x55, 0x60)
CODE_BG = "F2F2F4"
HEAD_BG = "8B1A1A"

doc = Document()

section = doc.sections[0]
section.page_width = Inches(8.5)
section.page_height = Inches(11)
section.left_margin = Inches(0.85)
section.right_margin = Inches(0.85)
section.top_margin = Inches(0.75)
section.bottom_margin = Inches(0.75)
section.different_first_page_header_footer = True

normal = doc.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(10.5)
normal.paragraph_format.space_after = Pt(4)
normal.paragraph_format.line_spacing = 1.08

for name, size, colour, before, after in [
    ("Heading 1", 15, BRAND, 12, 5),
    ("Heading 2", 12, BRAND, 9, 3),
]:
    style = doc.styles[name]
    style.font.name = "Calibri"
    style.font.size = Pt(size)
    style.font.bold = True
    style.font.color.rgb = colour
    style.paragraph_format.space_before = Pt(before)
    style.paragraph_format.space_after = Pt(after)
    style.paragraph_format.keep_with_next = True


def shade(cell, hex_colour):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), hex_colour)
    tc_pr.append(shd)


def para(text="", bold=False, italic=False, size=None, colour=None, align=None, space_after=None):
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.bold = bold
    run.italic = italic
    if size:
        run.font.size = Pt(size)
    if colour:
        run.font.color.rgb = colour
    if align is not None:
        p.alignment = align
    if space_after is not None:
        p.paragraph_format.space_after = Pt(space_after)
    return p


def body(text, lead=None):
    p = doc.add_paragraph()
    if lead:
        p.add_run(lead).bold = True
    p.add_run(text)
    return p


def bullet(text, lead=None):
    p = doc.add_paragraph(style="List Bullet")
    if lead:
        p.add_run(lead).bold = True
    p.add_run(text)
    p.paragraph_format.space_after = Pt(1)
    return p


def table(headers, rows, widths, font_size=8.3):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False

    t.rows[0]._tr.get_or_add_trPr().append(OxmlElement("w:tblHeader"))

    for i, head in enumerate(headers):
        cell = t.rows[0].cells[i]
        cell.text = ""
        run = cell.paragraphs[0].add_run(head)
        run.bold = True
        run.font.size = Pt(font_size)
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        shade(cell, HEAD_BG)

    for row in rows:
        cells = t.add_row().cells
        for i, value in enumerate(row):
            cells[i].text = ""
            run = cells[i].paragraphs[0].add_run(str(value))
            run.font.size = Pt(font_size)
            cells[i].paragraphs[0].paragraph_format.space_after = Pt(0)

    for row in t.rows:
        for i, width in enumerate(widths):
            row.cells[i].width = Inches(width)
        row._tr.get_or_add_trPr().append(OxmlElement("w:cantSplit"))

    doc.add_paragraph().paragraph_format.space_after = Pt(1)
    return t


def code(text):
    for line in text.strip("\n").split("\n"):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.left_indent = Inches(0.1)
        run = p.add_run(line if line else " ")
        run.font.name = "Consolas"
        run.font.size = Pt(7.8)
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:fill"), CODE_BG)
        run._element.get_or_add_rPr().append(shd)
    doc.add_paragraph().paragraph_format.space_after = Pt(1)


import tempfile

from PIL import Image


def cropped(path, margin=16):
    """Trim the empty background below a screenshot before placing it."""
    image = Image.open(path).convert("RGB")
    width, height = image.size
    background = image.getpixel((4, height - 4))
    last = height - 1
    while last > 0:
        row = [image.getpixel((x, last)) for x in range(0, width, 7)]
        if any(px != background for px in row):
            break
        last -= 1
    bottom = min(height, last + margin)
    trimmed = image.crop((0, 0, width, bottom))
    handle, out = tempfile.mkstemp(suffix=".png")
    os.close(handle)
    trimmed.save(out, "PNG")
    return out


def figure(path, width, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(1)
    p.add_run().add_picture(path, width=Inches(width))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = cap.add_run(text)
    run.italic = True
    run.font.size = Pt(8)
    run.font.color.rgb = GREY
    cap.paragraph_format.space_after = Pt(4)


def caption(text):
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.italic = True
    run.font.size = Pt(8)
    run.font.color.rgb = GREY
    p.paragraph_format.space_after = Pt(5)


header = section.header.paragraphs[0]
header.text = "CS 341 Database Systems · Blood Bank Management System · Fall 2026"
header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
for run in header.runs:
    run.font.size = Pt(8)
    run.font.color.rgb = GREY

footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = footer.add_run()
begin = OxmlElement("w:fldChar")
begin.set(qn("w:fldCharType"), "begin")
instr = OxmlElement("w:instrText")
instr.set(qn("xml:space"), "preserve")
instr.text = "PAGE"
end = OxmlElement("w:fldChar")
end.set(qn("w:fldCharType"), "end")
run._r.append(begin)
run._r.append(instr)
run._r.append(end)
run.font.size = Pt(8.5)
run.font.color.rgb = GREY

# ---------------------------------------------------------------- title page

for _ in range(4):
    doc.add_paragraph()

para("CS 341 — DATABASE SYSTEMS", bold=True, size=11.5, colour=BRAND, align=WD_ALIGN_PARAGRAPH.CENTER)
para("Semester Project — Final Report", size=10.5, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=22)
para("Blood Bank Management System", bold=True, size=28, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=4)
para("A centralised OLTP system for donation, screening, component inventory and hospital issue",
     size=11.5, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=26)
para("Muhammad Asad Piracha", bold=True, size=13, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=0)
para("ERP 30621", size=10.5, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=9)
para("Muhammad Taha Ali", bold=True, size=13, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=0)
para("ERP 31545", size=10.5, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=26)
para("Course Code 101949 · Instructor: Abeera Tariq", size=10.5, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para("Fall 2026 · 10 December 2026", size=10.5, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

doc.add_page_break()

# ========================================================= 1 business scenario

doc.add_heading("1. Business Scenario and Research", level=1)

body(
    "Blood banking in Karachi is decentralised. Each bank keeps its own register of donors, collections, "
    "screening results and stock, and those registers do not talk to each other. When a hospital needs a "
    "unit, staff telephone individual banks to ask whether compatible stock exists, whether it has passed "
    "screening and when it expires. The problem is not a shortage of data but its fragmentation: the rules "
    "that make a unit safe to issue are applied differently at each bank, so a unit recorded as available "
    "may in fact be past its screening window, quarantined or already issued."
)
body(
    "This project builds one database shared by several facilities, so a single consistent record "
    "describes every donation, screening result, component unit and issue. It records donations with full "
    "donor-to-recipient traceability, enforces the laboratory and inventory rules in the database rather "
    "than in the screens, and answers the hospital's question — what compatible, screened, unexpired stock "
    "exists and where — in one query. It does not store or transport blood, takes no payment, and never "
    "decides whether a person is fit to donate."
)

doc.add_heading("1.1 Findings from the user interview", level=2)
body(
    "We spoke with the senior blood bank technician at Ziauddin Hospital. The conversation was in person; "
    "the technician did not consent to being recorded, so no recording accompanies this report."
)
bullet(" a unit is eligible for issue only after antibody screening, and that release is valid for 72 "
       "hours; afterwards it must be re-screened. This became BR6.", "Screening is time-limited:")
bullet(" the technician described the workflow but could not share their schema without management "
       "approval, so the model was designed against ISBT 128 — the international standard for blood "
       "product identification and traceability.", "The schema was unavailable:")
bullet(" existing systems are fast for trained staff but opaque to anyone else; our screens are organised "
       "by role instead.", "Usability:")

doc.add_heading("1.2 Comparison with existing systems", level=2)
table(
    ["System", "Strengths", "Limitations"],
    [
        ["Ziauddin Hospital's in-house system",
         "Inventory, test logging and donor registration on one screen; fast for experienced users.",
         "Single facility; no shared visibility; flat button layout; no standard product identification."],
        ["Punjab Blood Transfusion Authority (PITB)",
         "Cross-hospital visibility; aligned with the Punjab Blood Transfusion Act 2016; regulatory reporting.",
         "Top-down oversight rather than day-to-day use by a bank or hospital; Punjab-specific."],
        ["This system",
         "Cross-facility availability in one query; ISBT 128 codes; all 22 rules enforced by the database; screening expiry and quarantine modelled explicitly.",
         "Coordination only: no logistics, no payments, no clinical eligibility decision."],
    ],
    widths=[1.5, 2.7, 2.6],
)
caption("Table 1 — Comparison with two systems in the same domain.")

doc.add_heading("1.3 Scope and limitations", level=2)
body(
    "The system coordinates information; it does not collect, store, transport or issue physical blood. "
    "Medical eligibility stays with staff — the database enforces administrative rules (age, interval, "
    "deferral), not clinical judgement. Message delivery is out of scope: the database identifies which "
    "donors match an open urgent request (BR21), but sending the message is not implemented."
)

# ========================================================= 2 rules / use cases

doc.add_heading("2. Business Rules and Use Cases", level=1)
body(
    "Twenty-two rules were defined in Milestone 1 (Business Rules, tables A–F). Each is listed with the "
    "database object that enforces it, because a rule that lives only in application code can be bypassed "
    "while a rule in the schema cannot."
)
table(
    ["ID", "Rule", "Enforced by"],
    [
        ["BR1", "Donor must be 18–65 on the day of donation.", "trg_donation_check (age is time-dependent, so not a CHECK)"],
        ["BR2", "At least 90 days between whole-blood donations.", "trg_donation_check + trg_donation_recorded"],
        ["BR3", "Deferred donors cannot donate; status and flag must agree.", "donor_deferral_consistent CHECK + trg_donation_check"],
        ["BR4", "Every donation tested for ABO/Rh and the infectious panel before release.", "mark_ready()"],
        ["BR5", "A reactive result quarantines the unit and defers the donor.", "trg_test_result"],
        ["BR6", "Screening release valid 72 hours; then Needs_Retesting.", "trg_unit_status_change + refresh_unit_statuses() + v_unit_overview"],
        ["BR7", "One donation splits into several component units.", "split_donation()"],
        ["BR8", "Unique 13-character ISBT 128 DIN; full traceability.", "donation_din_format CHECK + generate_din()"],
        ["BR9", "Per-component shelf life.", "product_reference.shelf_life_days used by split_donation()"],
        ["BR10", "Per-component storage temperature.", "product_reference CHECKs + storage location from component class"],
        ["BR11", "Expired units cannot be issued; discarded with a reason.", "refresh_unit_statuses() + trg_issue_check"],
        ["BR12", "Quarantine before disposal.", "discard_unit() + unit_discard_has_reason CHECK"],
        ["BR13", "Request specifies group, product, quantity, urgency.", "NOT NULL/CHECK constraints + expire_requests()"],
        ["BR14", "Emergency > Urgent > Routine.", "v_request_queue.urgency_rank"],
        ["BR15", "A unit is issued at most once.", "UNIQUE (unit_id) on issue + trg_issue_check"],
        ["BR16", "Only Ready_for_Issue units can be issued.", "trg_issue_check"],
        ["BR17", "Crossmatch sample must be under 72 hours at issue.", "trg_issue_check"],
        ["BR18", "Record issuer, patient, request and sample.", "issue.issued_by NOT NULL + unit_status_history"],
        ["BR19", "Search centralised inventory across facilities.", "v_central_inventory"],
        ["BR20", "Issue only own stock unless a transfer is recorded.", "transfer_unit() + trg_issue_check"],
        ["BR21", "Match registered donors to open urgent requests.", "v_donor_alerts"],
        ["BR22", "Role-based access.", "staff.role CHECK + five application areas"],
    ],
    widths=[0.45, 2.75, 3.6],
)
caption("Table 2 — Business rules and the object that enforces each one.")

body("The main tasks each user performs map onto the same tables:")
table(
    ["Actor", "Tasks", "Tables"],
    [
        ["Donor", "Register, check eligibility, view donation history", "donor, donation, blood_unit"],
        ["Bank staff", "Record donation and split it; quarantine, discard, transfer; issue units", "donation, blood_unit, unit_status_history, unit_transfer, issue"],
        ["Technician", "Enter results; release a unit when the panel is complete", "testing_result, blood_unit"],
        ["Hospital", "Search stock, submit requests, take samples, issue units", "blood_request, patient_sample, issue"],
        ["Administrator", "Reference data and reports", "facility, staff, product_reference, v_unit_overview"],
    ],
    widths=[0.95, 3.05, 2.8],
)
caption("Table 3 — Use cases per actor.")

# ========================================================= 3 data modelling

doc.add_heading("3. Data Modeling", level=1)
body(
    "The model has 14 relations: eight core entities (donor, donation, blood_unit, testing_result, "
    "hospital, patient, patient_sample, blood_request), four supporting relations (facility, staff, "
    "product_reference, issue) and two added after Milestone 1 (unit_status_history, unit_transfer). A "
    "donation is one collection event identified by its ISBT 128 DIN; it splits into component units, each "
    "of which is screened, stored at a facility and eventually issued to a patient against a hospital "
    "request."
)

doc.add_heading("3.1 Entity-Relationship Diagram", level=2)
figure(os.path.join(ROOT, "docs", "diagrams", "erd.png"), 6.8,
       "Figure 1 — ERD in crow's foot notation. Blue headers were added after Milestone 1; full "
       "resolution in docs/diagrams/erd.png")

body("Cardinality and participation, for the relationships that are not obvious from the diagram:")
table(
    ["Relationship", "Cardinality", "Participation"],
    [
        ["donor — donation", "1:M", "total on donation; partial on donor"],
        ["donation — blood_unit", "1:M", "total on blood_unit"],
        ["blood_unit — issue", "1:0..1", "a unit is issued at most once (UNIQUE)"],
        ["blood_unit — unit_transfer", "1:M", "partial on blood_unit (a unit may never move)"],
        ["blood_request — issue", "1:M", "total on issue"],
        ["patient_sample — issue", "1:M", "total on issue (BR17 requires the sample)"],
        ["hospital — blood_request", "1:M", "total on request; partial on hospital"],
    ],
    widths=[2.1, 0.85, 3.85],
)
caption("Table 4 — Cardinality and participation.")

doc.add_heading("3.2 Changes since Milestone 1", level=2)
body("Two relations and four columns were added; nothing was removed and no relationship changed.")
table(
    ["Addition", "Rule", "Why"],
    [
        ["blood_unit.current_facility_id", "BR19, BR20", "Without it a unit's location is reachable only through donation → facility, so per-bank inventory and transfers are impossible."],
        ["blood_unit.status_updated_at", "BR6", "The 72-hour window runs from when a unit became ready to issue, which is not last_tested_at."],
        ["blood_request.needed_by", "BR13, BR14", "Gives a request a deadline to order the queue by and to expire against."],
        ["donation.status", "appointments, BR2", "Separates a scheduled appointment from a completed collection."],
        ["unit_status_history", "BR12, BR15, BR18", "Records who changed a unit's status, when and why."],
        ["unit_transfer", "BR20", "Makes a transfer an explicit event rather than an unexplained change of location."],
    ],
    widths=[1.75, 0.95, 4.1],
)
caption("Table 5 — Schema amendments, each justified by a business rule.")

# ========================================================= 4 database

doc.add_heading("4. Database Design and Implementation", level=1)

doc.add_heading("4.1 Relational schema", level=2)
figure(os.path.join(ROOT, "docs", "diagrams", "relational-schema.png"), 6.9,
       "Figure 2 — Relational schema with every column, type and foreign key; full resolution in "
       "docs/diagrams/relational-schema.png")

doc.add_heading("4.2 Normalisation", level=2)
body(
    "The schema is in 3NF. First normal form holds because there are no repeating groups: a donation's "
    "components are rows in blood_unit and a unit's tests are rows in testing_result, not columns. Second "
    "normal form holds because blood_unit's candidate key (din, unit_suffix) is UNIQUE and every other "
    "attribute depends on the whole pair; the surrogate unit_id adds no partial dependency. Third normal "
    "form holds because component facts (class, shelf life, storage range) live in product_reference and a "
    "unit stores only product_code; facility details live in facility; and the quantity supplied by a "
    "request is derived with count(*) from issue rather than stored, so it cannot contradict the issues."
)
body(
    "One redundancy is deliberate: blood_unit.abo_rh repeats the donor's group. The group recorded at "
    "collection is the one that belongs to that bag, so a later correction to the donor record must not "
    "rewrite the history of units already issued."
)
code(
    """donor         : donor_id  -> full_name, abo_rh, eligibility_status, last_donation_date, ...
donation      : din       -> donor_id, collection_date_time, facility_id, staff_id, status, ...
blood_unit    : unit_id   -> din, unit_suffix, product_code, expiration_date_time, current_status,
                            current_facility_id, status_updated_at, ...
                (din, unit_suffix) UNIQUE             -> candidate key
blood_request : request_id -> hospital_id, patient_id, required_abo_rh, quantity, urgency, needed_by
issue         : issue_id  -> request_id, unit_id, patient_id, sample_id, crossmatch_result, issued_by
                unit_id UNIQUE                        -> a unit is issued at most once (BR15)"""
)

doc.add_heading("4.3 DDL and constraints", level=2)
body(
    "The complete DDL is db/01_schema.sql. The fragment below shows the constraint the original ERD could "
    "not express: the person recording a donation must work at the facility it is booked at."
)
code(
    """CREATE TABLE staff (
    staff_id    INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    ...
    facility_id INT NOT NULL REFERENCES facility (facility_id),
    CONSTRAINT staff_facility_pair UNIQUE (staff_id, facility_id)   -- enables the FK below
);

CREATE TABLE donation (
    din       CHAR(13) PRIMARY KEY,
    ...
    CONSTRAINT donation_din_format CHECK (din ~ '^[0-9]{13}$'),
    CONSTRAINT donation_collector_facility
        FOREIGN KEY (staff_id, facility_id) REFERENCES staff (staff_id, facility_id)
);"""
)
body(
    "Other constraints carrying rules: UNIQUE (unit_id) on issue (BR15); NOT NULL + CHECK lists for "
    "abo_rh, role, urgency, request status and unit status; unit_discard_has_reason (BR12); "
    "donor_deferral_consistent (BR3); request_needed_by_after_request; transfer_distinct_facilities."
)

doc.add_heading("4.4 Stored procedures, triggers and views", level=2)
body(
    "Ten procedures implement operations that are more than a single INSERT or that must be the only route "
    "to a sensitive change; eight triggers enforce rules that must hold whichever code path writes the row."
)
table(
    ["Procedure / trigger", "Rule", "What it does"],
    [
        ["generate_din(facility, time)", "BR8", "13-character DIN: 3-digit facility + 2-digit year + 8-digit sequence."],
        ["split_donation(din, codes[])", "BR7, BR9, BR10", "One unit per component; expiry from the catalogue, storage location from the class."],
        ["record_test(unit, type, result, technician)", "BR4", "Records a result against a unit and its donation."],
        ["mark_ready(unit, staff)", "BR4, BR6", "Only route to Ready_for_Issue; refuses a missing, reactive or expired result."],
        ["quarantine_unit / discard_unit", "BR12", "Quarantine, then disposal with a mandatory reason; discard refuses an unquarantined unit."],
        ["transfer_unit(unit, facility, staff)", "BR20", "Writes unit_transfer and moves current_facility_id together."],
        ["issue_unit(request, unit, sample, staff)", "BR15–BR18", "Inserts the issue; triggers validate and update the unit and request."],
        ["refresh_unit_statuses() / expire_requests()", "BR6, BR11, BR13", "Time-based sweeps: 72-hour requeue, expiry disposal, request expiry."],
        ["trg_donation_check / trg_donation_recorded", "BR1–BR3, BR8", "Age, deferral, 90-day gap; writes last_donation_date."],
        ["trg_unit_defaults / trg_unit_status_change", "BR9, BR19, BR6, BR12", "Derives ABO, expiry and facility; audits each status change and freezes Issued/Discarded."],
        ["trg_test_status_from_result / trg_test_result", "BR5", "Derives status from the result so 'reactive' cannot be stored as completed; quarantines and defers."],
        ["trg_issue_check / trg_issue_done", "BR11, BR15–BR18, BR20", "The pre-flight for every issue, then marks the unit issued and advances the request."],
    ],
    widths=[2.15, 0.95, 3.7],
)
caption("Table 6 — Procedures and triggers.")

body(
    "Six views carry the read shape of the system: v_unit_overview (effective status and an issuable flag), "
    "v_central_inventory (BR19 search), v_expiring_units, v_donor_eligibility (BR1–BR3), v_request_queue "
    "(urgency rank and derived fulfilment) and v_donor_alerts (BR21)."
)

doc.add_heading("4.5 Sample data and verification", level=2)
body(
    "db/05_seed.sql loads a small data set in which every rule has a visible example: two banks, five "
    "staff, 12 donors (four eligible today, seven inside the 90-day window, one underage, one deferred), "
    "eight donations including a scheduled appointment, eleven units covering all six statuses, one "
    "reactive HIV result, four requests in all three urgency classes and one transfer."
)
body(
    "A rule is only real if an attempt to break it fails. scripts/verify.mjs makes 23 such attempts — an "
    "underage donation, a second donation inside 90 days, releasing without a full panel, issuing a "
    "quarantined unit, a sample older than 72 hours, staff issuing another bank's stock — and asserts the "
    "outcome. It runs inside a transaction that is rolled back, so verification never alters the data. All "
    "23 checks pass on the submitted database (npm run db:verify)."
)

# ========================================================= 5 application

doc.add_heading("5. Application Design and Flow", level=1)
doc.add_heading("5.1 Framework and PostgreSQL connection", level=2)
body(
    "The application is a Next.js 15 (App Router) project in TypeScript with React 19 and Tailwind, "
    "connecting to PostgreSQL 18 through pg (node-postgres). Pages are server components: they run on the "
    "server and await a query function directly, so one process serves both HTML and data. There is "
    "deliberately no ORM — the project is graded on its SQL, and an ORM would generate the DDL and queries "
    "invisibly, making the per-screen SQL in section 6 impossible to present honestly."
)
body(
    "Only one file opens a connection. src/lib/db.ts holds a single pool read from DATABASE_URL, and every "
    "statement uses $1-placeholder parameters, so values never enter the SQL text:"
)
code(
    """const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await pool.query(sql, params);
  return result.rows as T[];
}"""
)
code(
    """Browser
  |  HTTP
Next.js server process
  |- app/<area>/page.tsx          server component: awaits a query function
  |     -> src/lib/queries/*.ts    holds the SQL, one function per query
  |           -> src/lib/db.ts     pool.query(text, params)
  |                 -> PostgreSQL 18 (bloodbank database)
  '- app/**/actions.ts            server action: calls a procedure, redirects"""
)
caption("Figure 3 — Request path. The driver is server-only; the browser never sees SQL or credentials.")

body(
    "Every query lives in src/lib/queries/, one module per area (donors, bank, lab, hospital, admin): a "
    "page never contains SQL and a query never contains HTML. Writes are Server Actions that call the "
    "procedures above, so the rules are enforced in one place for both the web interface and psql."
)

doc.add_heading("5.2 User journeys", level=2)
body(
    "The path a demonstration follows, and the hand-off between the areas at each step. Every arrow is a "
    "write or a read of the same records; the two branches are the exceptions the database enforces "
    "itself — a reactive result and an expired unit."
)
figure(os.path.join(ROOT, "docs", "diagrams", "flow.png"), 6.8,
       "Figure 4 — User journeys through the five areas.")

doc.add_heading("5.3 Wireframes", level=2)
body(
    "Low-fidelity sketches of the six screens the demonstration uses, drawn before implementation and "
    "kept as the layout reference. The implemented versions of the first three appear in section 6."
)
figure(os.path.join(ROOT, "docs", "diagrams", "wireframes.png"), 6.8,
       "Figure 5 — Wireframes: overview, donors, record donation, unit detail, laboratory, hospital search.")

# ========================================================= 6 screens

doc.add_heading("6. Screen-by-Screen Functionality and SQL Queries", level=1)
body(
    "Sixteen screens are implemented across five areas. The table gives each screen's purpose, the query "
    "behind it and the CRUD operation it performs."
)
table(
    ["Screen (route)", "Purpose and actions", "Key SQL", "CRUD"],
    [
        ["Overview (/)", "Ready units, units in testing, open requests, eligible donors; demonstration steps", "counts over v_unit_overview, v_request_queue, v_donor_eligibility", "R"],
        ["Donors (/donor)", "Search by name, phone or group; age, last donation, next eligible", "SELECT … FROM v_donor_eligibility WHERE full_name ILIKE $1 OR abo_rh = $1", "R"],
        ["Register donor (/donor/new)", "Creates a donor", "INSERT INTO donor … RETURNING donor_id", "C"],
        ["Donor profile (/donor/[id])", "Eligibility and donation history with units produced", "donation ⋈ facility LEFT JOIN blood_unit GROUP BY din", "R"],
        ["Bank dashboard (/bank)", "Status counts, expiring units, donors to notify, waiting requests", "GROUP BY effective_status; v_expiring_units; v_donor_alerts", "R"],
        ["Inventory (/bank/inventory)", "All units, filtered by facility, group, component, status", "SELECT * FROM v_unit_overview WHERE ($1::int IS NULL OR facility_id=$1) AND …", "R"],
        ["Record donation (/bank/donations/new)", "Donor, collector, volume, components", "INSERT INTO donation … RETURNING din; SELECT split_donation($1,$2)", "C"],
        ["Donation detail (/bank/donations/[din])", "The collection and the units it created", "SELECT * FROM v_unit_overview WHERE din = $1", "R"],
        ["Unit detail (/bank/units/[id])", "Tests, status history, and release / quarantine / discard / transfer", "unit_status_history ⋈ staff; SELECT mark_ready(…) etc.", "R, U"],
        ["Open requests (/bank/requests)", "Requests waiting for stock, by urgency and deadline", "v_request_queue WHERE status IN ('Pending','Partially Fulfilled')", "R"],
        ["Laboratory (/lab)", "Worklist of units awaiting screening; record a result", "v_unit_overview with correlated counts; SELECT record_test(…)", "R, C"],
        ["Hospital search (/hospital)", "Central availability across all banks", "SELECT * FROM v_central_inventory WHERE ($1::text IS NULL OR abo_rh=$1) …", "R"],
        ["Requests (/hospital/requests)", "All requests, filtered by status", "v_request_queue WHERE ($1::text IS NULL OR status=$1)", "R"],
        ["New request (/hospital/requests/new)", "Hospital, patient, group, product, quantity, urgency, deadline", "INSERT INTO blood_request … RETURNING request_id", "C"],
        ["Request detail (/hospital/requests/[id])", "Request facts, samples, compatible stock, issue", "unitsForRequest; sample validity; SELECT issue_unit(…)", "R, U"],
        ["Administration (/admin)", "Inventory by facility and status, donation activity, staff, products", "GROUP BY facility with FILTER (WHERE effective_status = …)", "R"],
    ],
    widths=[1.45, 2.05, 2.75, 0.55],
)
caption("Table 7 — Screens, the query behind each, and the CRUD operation.")

figure(cropped(os.path.join(ROOT, "docs", "screenshots", "02-record-donation.png")), 5.9,
       "Figure 6 — Recording a donation: eligible donors on top, ineligible ones grouped below. "
       "Submitting an ineligible donor is refused by the database (BR2).")
figure(cropped(os.path.join(ROOT, "docs", "screenshots", "07-unit-detail.png")), 5.9,
       "Figure 7 — Unit detail after a reactive HIV result: the unit is quarantined and the audit row at "
       "the bottom was written by the trigger, not the application (BR5).")
figure(cropped(os.path.join(ROOT, "docs", "screenshots", "05-request-issue.png")), 5.9,
       "Figure 8 — A hospital request with a compatible unit and a valid 72-hour sample ready to issue "
       "(BR15–BR18).")

# ========================================================= 7 contributions

doc.add_heading("7. Team Contributions", level=1)
body(
    "The project was carried out jointly; both members contributed to every stage and both can run and "
    "demonstrate the system end to end."
)
table(
    ["Area", "Work done"],
    [
        ["Research and requirements", "Interview findings, comparison with two existing systems, the business rules and use cases."],
        ["Data modelling", "Entities, attributes, cardinality and participation, the ERD and the relational schema."],
        ["Schema implementation", "db/01_schema.sql: tables, keys, CHECK constraints, indexes; the 3NF argument."],
        ["Programmability", "db/02_functions.sql (10 procedures), db/03_triggers.sql (8 triggers), db/04_views.sql (6 views)."],
        ["Sample data and verification", "db/05_seed.sql and scripts/verify.mjs (23 rule checks)."],
        ["Application", "16 screens, the query layer, the connection module and the server actions."],
        ["Documentation", "Architecture, SQL guide, wireframes, demonstration script and this report."],
    ],
    widths=[1.7, 5.1],
)
caption("Table 8 — Work areas, shared by both members.")

# ========================================================= appendix

doc.add_heading("Appendix A. Running the project", level=1)
code(
    """Copy-Item .env.example .env.local     # set the password in DATABASE_URL
npm.cmd run db:setup                   # create, schema, procedures, triggers, views, seed
npm.cmd run db:verify                  # 23 rule checks, rolled back
npm.cmd run dev                        # http://localhost:3000"""
)
body(
    "The five SQL files also run directly, in order, with psql or pgAdmin "
    "(psql -f db/01_schema.sql, then 02, 03, 04, 05)."
)
body(
    "Submission inventory: db/01–05 (the SQL script), src/ (application), scripts/ (setup and "
    "verification), docs/ (architecture, SQL guide, wireframes, demo script). The interview was not "
    "recorded, as noted in section 1.1; the demonstration video is recorded separately following "
    "docs/DEMO.md."
)

doc.save(OUT)
print("wrote", OUT)
print("size", round(os.path.getsize(OUT) / 1024, 1), "KB")
