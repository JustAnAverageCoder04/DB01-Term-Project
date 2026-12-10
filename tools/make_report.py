"""
Builds the final report .docx from the project's own artefacts.

    python tools/make_report.py

Reads:  docs/diagrams/*.png, docs/screenshots/*.png
Writes: ../BloodBank Final Report 30621, 31545.docx
"""

import os

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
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

# ---------------------------------------------------------------------------
# page + base styles
# ---------------------------------------------------------------------------

section = doc.sections[0]
section.page_width = Inches(8.5)
section.page_height = Inches(11)
section.left_margin = Inches(0.85)
section.right_margin = Inches(0.85)
section.top_margin = Inches(0.8)
section.bottom_margin = Inches(0.8)

normal = doc.styles["Normal"]
normal.font.name = "Calibri"
normal.font.size = Pt(10.5)
normal.paragraph_format.space_after = Pt(4)
normal.paragraph_format.line_spacing = 1.1

for name, size, colour, before, after in [
    ("Heading 1", 16, BRAND, 16, 6),
    ("Heading 2", 12.5, BRAND, 12, 4),
    ("Heading 3", 11, GREY, 10, 3),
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


def body(text, bold_lead=None):
    p = doc.add_paragraph()
    if bold_lead:
        r = p.add_run(bold_lead)
        r.bold = True
    p.add_run(text)
    return p


def bullet(text, bold_lead=None):
    p = doc.add_paragraph(style="List Bullet")
    if bold_lead:
        r = p.add_run(bold_lead)
        r.bold = True
    p.add_run(text)
    p.paragraph_format.space_after = Pt(2)
    return p


def table(headers, rows, widths, font_size=8.7, header_bg=HEAD_BG):
    t = doc.add_table(rows=1, cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False

    # the header row repeats on every page the table spans
    tr_pr = t.rows[0]._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)

    hdr = t.rows[0].cells
    for i, head in enumerate(headers):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]
        run = p.add_run(head)
        run.bold = True
        run.font.size = Pt(font_size)
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        shade(hdr[i], header_bg)

    for row in rows:
        cells = t.add_row().cells
        for i, value in enumerate(row):
            cells[i].text = ""
            p = cells[i].paragraphs[0]
            run = p.add_run(str(value))
            run.font.size = Pt(font_size)
            p.paragraph_format.space_after = Pt(0)

    for row in t.rows:
        for i, width in enumerate(widths):
            row.cells[i].width = Inches(width)
        # a row may not be broken across two pages
        cant = OxmlElement("w:cantSplit")
        row._tr.get_or_add_trPr().append(cant)

    doc.add_paragraph().paragraph_format.space_after = Pt(2)
    return t


def code(text):
    for line in text.strip("\n").split("\n"):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.left_indent = Inches(0.12)
        run = p.add_run(line if line else " ")
        run.font.name = "Consolas"
        run.font.size = Pt(8.2)
        rpr = run._element.get_or_add_rPr()
        shd = OxmlElement("w:shd")
        shd.set(qn("w:val"), "clear")
        shd.set(qn("w:fill"), CODE_BG)
        rpr.append(shd)
    doc.add_paragraph().paragraph_format.space_after = Pt(2)


def figure(path, width, caption):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(path, width=Inches(width))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = cap.add_run(caption)
    run.italic = True
    run.font.size = Pt(8.5)
    run.font.color.rgb = GREY


def caption_table(text):
    cap = doc.add_paragraph()
    run = cap.add_run(text)
    run.italic = True
    run.font.size = Pt(8.5)
    run.font.color.rgb = GREY
    cap.paragraph_format.space_after = Pt(6)


section.different_first_page_header_footer = True

# header / footer
header = section.header.paragraphs[0]
header.text = "CS 341 Database Systems · Blood Bank Management System · Fall 2026"
header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
for run in header.runs:
    run.font.size = Pt(8)
    run.font.color.rgb = GREY

footer = section.footer.paragraphs[0]
footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
run = footer.add_run()
fld_begin = OxmlElement("w:fldChar")
fld_begin.set(qn("w:fldCharType"), "begin")
instr = OxmlElement("w:instrText")
instr.set(qn("xml:space"), "preserve")
instr.text = "PAGE"
fld_end = OxmlElement("w:fldChar")
fld_end.set(qn("w:fldCharType"), "end")
run._r.append(fld_begin)
run._r.append(instr)
run._r.append(fld_end)
run.font.size = Pt(8.5)
run.font.color.rgb = GREY

# ===========================================================================
# TITLE PAGE
# ===========================================================================

for _ in range(3):
    doc.add_paragraph()

para("CS 341 — DATABASE SYSTEMS", bold=True, size=12, colour=BRAND, align=WD_ALIGN_PARAGRAPH.CENTER)
para("Semester Project — Final Report", size=10.5, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=24)

para("Blood Bank Management System", bold=True, size=30, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=4)
para(
    "A centralised OLTP system for donation, screening, component inventory and hospital issue",
    size=12, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=30,
)

para("Muhammad Asad Piracha", bold=True, size=13, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=0)
para("ERP 30621", size=11, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=10)
para("Muhammad Taha Ali", bold=True, size=13, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=0)
para("ERP 31545", size=11, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=30)

para("Course Code 101949 · Instructor: Abeera Tariq", size=10.5, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
para("Fall 2026 · Submitted 10 December 2026", size=10.5, colour=GREY, align=WD_ALIGN_PARAGRAPH.CENTER)

doc.add_page_break()

# ===========================================================================
# CONTENTS
# ===========================================================================

doc.add_heading("Contents", level=1)
contents = [
    ("1", "Business Scenario and Research"),
    ("2", "Business Rules and Use Cases"),
    ("3", "Data Modeling"),
    ("4", "Database Design and Implementation"),
    ("5", "Application Design and Flow"),
    ("6", "Screen-by-Screen Functionality and SQL Queries"),
    ("7", "Team Contributions"),
    ("A", "Appendix — running the project and the submission inventory"),
]
for number, title in contents:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(f"{number}.  ")
    r.bold = True
    r.font.color.rgb = BRAND
    p.add_run(title)

doc.add_paragraph()
para(
    "Deliverables accompanying this report: db/01_schema.sql, db/02_functions.sql, db/03_triggers.sql, "
    "db/04_views.sql, db/05_seed.sql (the SQL script submission), the application source in src/, and "
    "scripts/verify.mjs (rule-verification suite).",
    size=9, italic=True, colour=GREY,
)

doc.add_page_break()

# ===========================================================================
# 1. BUSINESS SCENARIO AND RESEARCH
# ===========================================================================

doc.add_heading("1. Business Scenario and Research", level=1)

doc.add_heading("1.1 Problem domain", level=2)
body(
    "Blood banking in Karachi is decentralised. Each blood bank keeps its own register of donors, "
    "collections, screening results and stock, and those registers do not talk to each other. When a "
    "hospital needs a unit, staff telephone individual banks to ask whether a compatible unit exists, "
    "whether it has passed screening, and when it expires. The search is inconsistent and it consumes "
    "time in exactly the situation where time is critical."
)
body(
    "The problem is not a shortage of data — it is that the data is fragmented, and that the rules which "
    "make a unit safe to issue are applied differently (and informally) at each bank. A unit that is "
    "recorded as available in one register may in fact be past its antibody-screening window, or "
    "quarantined, or already issued."
)

doc.add_heading("1.2 Purpose of the system", level=2)
body(
    "This project builds one database that several facilities share, so that a single consistent set of "
    "records describes every donation, every screening result, every component unit and every issue. "
    "The system deliberately does three things and no more:"
)
bullet(" records the donation and the components it produces, with full traceability from donor to recipient;", "It")
bullet(" enforces the laboratory and inventory rules in the database itself, so they cannot be bypassed by a screen;", "It")
bullet(" answers the hospital's question — what compatible, screened, unexpired stock exists, in which bank — in one query.", "It")
body(
    "It does not store or transport blood, it takes no payment, and it never decides whether a person is "
    "medically fit to donate; that decision stays with qualified staff at the time of donation."
)

doc.add_heading("1.3 Findings from the user interview", level=2)
body(
    "We visited Ziauddin Hospital and spoke with the senior blood bank technician. The interview was "
    "conducted in person; at the technician's request it was not recorded, so no recording is submitted "
    "with this report."
)
para("Three findings shaped the design:", bold=True, space_after=3)
bullet(
    " a unit is only eligible for issue once it has passed antibody screening, and that screening "
    "remains valid for 72 hours. After that the unit must be re-screened before it can be released. "
    "This became business rule BR6 and it is the reason blood_unit stores the moment its status last changed.",
    "Time-limited eligibility:",
)
bullet(
    " the technician could describe the workflow precisely but was not permitted to share their schema, "
    "because it required approval from their management. We therefore designed against ISBT 128, the "
    "international standard for blood product identification and traceability.",
    "The schema was not shared:",
)
bullet(
    " existing systems are fast for trained staff but hard for anyone else — the same undifferentiated "
    "buttons for registering donors, entering tests and adding donations. Our screens are organised by "
    "role instead.",
    "Usability:",
)

doc.add_heading("1.4 Comparison with existing systems", level=2)
table(
    ["System", "Strengths", "Limitations"],
    [
        [
            "Ziauddin Hospital's in-house system",
            "Inventory management, test-result logging and donor registration on one screen; fast for experienced staff; no menu navigation required.",
            "Single facility only; no shared visibility; the flat button layout confuses new users; schema not published; no standard product identification.",
        ],
        [
            "Punjab Blood Transfusion Authority (PBTA) system, built by PITB",
            "Cross-hospital inventory visibility; aligned with the Punjab Blood Transfusion Act 2016; regulatory reporting.",
            "Government/top-down oversight rather than direct operational use by a bank or a hospital; not a donor-facing system; Punjab-specific, not available in Karachi.",
        ],
        [
            "This system",
            "Cross-facility availability with one query; ISBT 128 product codes; all 22 rules enforced by the database; screening expiry and quarantine modelled explicitly.",
            "Coordination only — no logistics, no payments, no clinical eligibility decision; donor notifications are matched, not delivered.",
        ],
    ],
    widths=[1.55, 2.65, 2.6],
)
caption_table("Table 1 — Comparison with two existing systems in the same domain.")

doc.add_heading("1.5 Scope and limitations", level=2)
bullet("The system coordinates information. It does not collect, store, transport or issue physical blood; it records what is where.")
bullet("Medical eligibility for donation remains with staff; the database enforces the administrative rules (age, interval, deferral), not clinical judgement.")
bullet("SMS and WhatsApp delivery is out of scope. The database identifies which donors should be told about an open urgent request (BR21), but sending the message is not implemented.")
bullet("The system is single-tenant in this submission: one PostgreSQL database serves the facilities in the seed data.")

doc.add_page_break()

# ===========================================================================
# 2. BUSINESS RULES AND USE CASES
# ===========================================================================

doc.add_heading("2. Business Rules and Use Cases", level=1)

body(
    "Twenty-two rules were derived from the interview, from ISBT 128 and from standard transfusion practice. "
    "Each one is listed with the database object that enforces it, because a rule that exists only in "
    "application code can be bypassed; a rule that exists in the schema cannot."
)

doc.add_heading("2.1 A. Donor eligibility", level=2)
table(
    ["ID", "Rule", "Enforced by"],
    [
        ["BR1", "A donor must be 18–65 years old on the day of donation.", "trg_donation_check (age is time-dependent, so a CHECK cannot express it)"],
        ["BR2", "At least 90 days must pass between whole-blood donations; the system compares Last_Donation_Date with the collection date.", "trg_donation_check + trg_donation_recorded"],
        ["BR3", "A donor may be temporarily or permanently deferred; Eligibility_Status and Deferred_Flag must agree.", "donor_deferral_consistent CHECK + trg_donation_check"],
    ],
    widths=[0.5, 2.9, 3.4],
)

doc.add_heading("2.2 B. Donation and testing", level=2)
table(
    ["ID", "Rule", "Enforced by"],
    [
        ["BR4", "Every donation is tested for ABO/Rh and the infectious panel (HIV, HBV, HCV, Syphilis, Malaria) before any component is released.", "mark_ready() refuses release until the full panel is complete"],
        ["BR5", "A reactive infectious result quarantines the unit and flags the donor for deferral.", "trg_test_result (fires regardless of which screen wrote the result)"],
        ["BR6", "A unit must pass antibody screening to be Ready_for_Issue, and that release is valid for 72 hours; after that the unit becomes Needs_Retesting.", "trg_unit_status_change sets Status_Updated_At; refresh_unit_statuses() performs the sweep; v_unit_overview computes the effective status"],
        ["BR7", "One donation can be split into several components, each tracked as its own unit with its own product code, expiry and storage.", "split_donation()"],
        ["BR8", "Every donation carries a unique 13-character ISBT 128 DIN, and every unit is traceable from donor to recipient.", "donation_din_format CHECK + generate_din()"],
    ],
    widths=[0.5, 2.9, 3.4],
)

doc.add_heading("2.3 C. Inventory and storage", level=2)
table(
    ["ID", "Rule", "Enforced by"],
    [
        ["BR9", "Each component has its own shelf life (whole blood ≈35 days, red cells ≈42, platelets ≈5, plasma ≈365).", "product_reference.shelf_life_days consumed by split_donation()"],
        ["BR10", "Components are stored within their required temperature range.", "product_reference CHECK constraints + storage location assigned by split_donation()"],
        ["BR11", "An expired unit cannot be issued and must be discarded with a recorded reason.", "refresh_unit_statuses() + trg_issue_check"],
        ["BR12", "A unit that fails testing or is damaged is quarantined before disposal, never silently removed.", "discard_unit() refuses a unit that was not quarantined; unit_discard_has_reason CHECK"],
    ],
    widths=[0.5, 2.9, 3.4],
)

doc.add_heading("2.4 D. Requesting and issuing", level=2)
table(
    ["ID", "Rule", "Enforced by"],
    [
        ["BR13", "A request must specify blood group, product, quantity and urgency.", "NOT NULL + CHECK constraints on blood_request; expire_requests() closes an unfulfilled request past its deadline"],
        ["BR14", "Emergency is prioritised over Urgent, which is prioritised over Routine.", "v_request_queue.urgency_rank"],
        ["BR15", "A unit can only be issued once.", "UNIQUE (unit_id) on issue + trg_issue_check"],
        ["BR16", "Only a Ready_for_Issue unit may be issued.", "trg_issue_check"],
        ["BR17", "For a specific patient, the crossmatch sample must be within its 72-hour window at the moment of issue.", "trg_issue_check"],
        ["BR18", "The system records which staff member issued each unit, to which patient, against which request and using which sample.", "issue.issued_by NOT NULL + unit_status_history"],
    ],
    widths=[0.5, 2.9, 3.4],
)

doc.add_heading("2.5 E. Centralisation and F. access control", level=2)
table(
    ["ID", "Rule", "Enforced by"],
    [
        ["BR19", "Hospitals can search the centralised inventory across multiple facilities from one interface.", "v_central_inventory"],
        ["BR20", "A facility issues only from its own inventory unless a transfer is explicitly recorded.", "transfer_unit() writes unit_transfer and moves current_facility_id together; trg_issue_check refuses an issuer from another facility"],
        ["BR21", "Registered donors may be matched against open urgent requests so they can be contacted.", "v_donor_alerts"],
        ["BR22", "Access is role-based: donor, blood-bank staff, laboratory technician, hospital, administrator.", "staff.role CHECK + the five areas of the application"],
    ],
    widths=[0.5, 2.9, 3.4],
)

doc.add_heading("2.6 Use cases", level=2)
table(
    ["Actor", "Use case", "What happens in the database", "Tables"],
    [
        ["Donor", "Register", "INSERT into donor", "donor"],
        ["Donor", "Check eligibility", "v_donor_eligibility evaluates age, interval and deferral", "donor"],
        ["Donor", "View donation history", "SELECT donation WHERE donor_id", "donation, blood_unit"],
        ["Bank staff", "Record a donation", "INSERT donation (DIN generated), then split_donation()", "donation, blood_unit"],
        ["Bank staff", "Quarantine / discard", "quarantine_unit(), discard_unit() — both audited", "blood_unit, unit_status_history"],
        ["Bank staff", "Transfer stock", "transfer_unit() writes unit_transfer and moves the unit", "unit_transfer, blood_unit"],
        ["Technician", "Enter a result", "record_test(); a reactive value triggers quarantine and deferral", "testing_result, blood_unit, donor"],
        ["Technician", "Release a unit", "mark_ready() after the full panel", "blood_unit, unit_status_history"],
        ["Hospital", "Search central stock", "SELECT from v_central_inventory with group/product filters", "v_central_inventory"],
        ["Hospital", "Submit a request", "INSERT blood_request with urgency and deadline", "blood_request"],
        ["Hospital", "Take a crossmatch sample", "INSERT patient_sample (valid 72 hours)", "patient_sample"],
        ["Hospital", "Issue a unit", "issue_unit(); triggers mark the unit Issued and update the request", "issue, blood_unit, blood_request"],
        ["Administrator", "View reports", "Aggregates over v_unit_overview and donation", "v_unit_overview, donation"],
    ],
    widths=[0.85, 1.55, 3.05, 1.35],
)
caption_table("Table 2 — Use cases and the database operations behind them.")

doc.add_page_break()

# ===========================================================================
# 3. DATA MODELING
# ===========================================================================

doc.add_heading("3. Data Modeling", level=1)
body(
    "The model has 14 relations: eight core entities (donor, donation, blood_unit, testing_result, "
    "hospital, patient, patient_sample, blood_request), four supporting relations (facility, staff, "
    "product_reference, issue) and two relations added after Milestone 1 (unit_status_history and "
    "unit_transfer), which are explained in section 3.4."
)

doc.add_heading("3.1 Entities", level=2)
table(
    ["Entity", "Represents", "Key attributes"],
    [
        ["donor", "A registered donor", "donor_id, full_name, abo_rh, eligibility_status, last_donation_date"],
        ["donation", "One collection event", "din (13-char ISBT 128), donor_id, collection_date_time, facility_id, staff_id"],
        ["blood_unit", "One physical component bag", "unit_id, din, product_code, expiration_date_time, current_status, current_facility_id"],
        ["testing_result", "One laboratory result", "test_id, din/unit_id, test_type, result_value, test_status, technician_id"],
        ["facility", "A blood bank or collection centre", "facility_id, facility_name, address, facility_type"],
        ["staff", "An employee (admin, technician, bank staff)", "staff_id, full_name, role, facility_id"],
        ["product_reference", "The ISBT 128 product catalogue", "product_code, component_class, shelf_life_days, storage_temp_min/max"],
        ["hospital", "A requesting hospital", "hospital_id, hospital_name, contact_person, email"],
        ["patient", "A recipient", "patient_id, full_name, abo_rh, hospital_id, mrn"],
        ["blood_request", "A hospital's demand for units", "request_id, required_abo_rh, requested_product_code, quantity, urgency, needed_by, status"],
        ["patient_sample", "The sample used for crossmatching", "sample_id, patient_id, request_id, collected_at, received_at"],
        ["issue", "The handover of a unit to a patient", "issue_id, request_id, unit_id, sample_id, crossmatch_result, issued_by"],
        ["unit_status_history", "Audit of every status change", "history_id, unit_id, old_status, new_status, changed_at, changed_by, reason"],
        ["unit_transfer", "Movement of a unit between facilities", "transfer_id, unit_id, from_facility_id, to_facility_id, transferred_by"],
    ],
    widths=[1.25, 1.9, 3.65],
)

doc.add_heading("3.2 Relationships, cardinality and participation", level=2)
table(
    ["Relationship", "Cardinality", "Participation"],
    [
        ["donor — donation", "1:M", "total on donation (a donation cannot exist without a donor); partial on donor"],
        ["donation — blood_unit", "1:M", "total on blood_unit (every unit comes from a donation)"],
        ["donation / blood_unit — testing_result", "1:M", "total on testing_result"],
        ["facility — staff", "1:M", "total on staff"],
        ["facility — donation", "1:M", "total on donation"],
        ["staff — donation (collector)", "1:M", "total on donation"],
        ["product_reference — blood_unit", "1:M", "total on blood_unit"],
        ["blood_unit — unit_status_history", "1:M", "total on history (a history row describes one unit)"],
        ["blood_unit — unit_transfer", "1:M", "partial on blood_unit (a unit may never move)"],
        ["hospital — patient", "1:M", "total on patient"],
        ["hospital — blood_request", "1:M", "total on request; partial on hospital"],
        ["patient — blood_request", "1:M", "total on request"],
        ["blood_request — patient_sample", "1:M", "total on sample"],
        ["blood_request — issue", "1:M", "total on issue"],
        ["blood_unit — issue", "1:0..1", "a unit is issued at most once (UNIQUE constraint)"],
        ["patient_sample — issue", "1:M", "total on issue (BR17 requires the sample)"],
    ],
    widths=[2.15, 0.85, 3.8],
)
caption_table("Table 3 — Cardinality and participation constraints.")

doc.add_heading("3.3 Entity-Relationship Diagram", level=2)
body(
    "Figure 1 shows the model in crow's foot notation. Entities with blue headers were added after "
    "Milestone 1; primary keys are underlined and foreign keys marked FK."
)
figure(os.path.join(ROOT, "docs", "diagrams", "erd.png"), 6.7,
       "Figure 1 — Entity-Relationship diagram (crow's foot), 14 entities. Full resolution: docs/diagrams/erd.png")

doc.add_heading("3.4 Changes since Milestone 1", level=2)
body(
    "Two relations and four columns were added after Milestone 1. Each is a consequence of a rule that "
    "the original schema could not express; nothing was removed and no relationship was altered."
)
table(
    ["Addition", "Rule it serves", "Why it was needed"],
    [
        ["blood_unit.current_facility_id", "BR19, BR20", "Without it a unit's location is reachable only through donation → facility, so per-bank inventory and transfers are impossible."],
        ["blood_unit.status_updated_at", "BR6", "The 72-hour screening window runs from the moment a unit became Ready_for_Issue, which is not the same as last_tested_at."],
        ["blood_request.needed_by", "BR13, BR14", "Gives a request a deadline: it orders the queue and lets an unfulfilled request expire."],
        ["donation.status", "appointment use case, BR2", "Distinguishes a scheduled appointment from a completed collection, and keeps BR2 counting completed donations only."],
        ["unit_status_history", "BR12, BR15, BR18", "Records who changed a unit's status, when and why — the audit trail the original model had no place for."],
        ["unit_transfer", "BR20", "Makes a transfer an explicit, recorded event rather than an unexplained change of location."],
    ],
    widths=[1.7, 1.05, 4.05],
)
caption_table("Table 4 — Schema amendments, each justified by a business rule.")

doc.add_page_break()

# ===========================================================================
# 4. DATABASE DESIGN AND IMPLEMENTATION
# ===========================================================================

doc.add_heading("4. Database Design and Implementation", level=1)

doc.add_heading("4.1 Relational schema", level=2)
body(
    "The relational schema below lists every relation with its columns, data types and foreign keys. It "
    "was produced from the implemented schema, not drawn by hand, so it matches db/01_schema.sql exactly."
)
figure(os.path.join(ROOT, "docs", "diagrams", "relational-schema.png"), 6.9,
       "Figure 2 — Relational schema of the 14 relations. Full resolution: docs/diagrams/relational-schema.png")

doc.add_heading("4.2 Normalisation to third normal form", level=2)
para("The schema is in 1NF, 2NF and 3NF; the argument for each follows.", bold=True, space_after=4)

para("First normal form — no repeating groups, atomic values", bold=True, space_after=2)
bullet("There is no multi-valued column anywhere. A donation's components are separate rows in blood_unit, not a list; a unit's tests are separate rows in testing_result, not columns test1, test2, test3.")
bullet("Every column holds one value: blood_unit.abo_rh holds a single group such as O+, not a set.")

para("Second normal form — no attribute depends on part of a key", bold=True, space_after=2)
bullet("blood_unit's natural key is the pair (din, unit_suffix), which is declared UNIQUE. Every other attribute — product_code, expiry, status — depends on the whole pair. The surrogate unit_id carries no information and therefore creates no partial dependency.")
bullet("issue's natural key would be (request_id, unit_id); every non-key attribute depends on that pair.")

para("Third normal form — no transitive dependencies", bold=True, space_after=2)
bullet("Component facts live with the component. product_code → component_class, shelf_life_days, storage_temp_min/max is a separate relation (product_reference); blood_unit stores only product_code. Storing the shelf life on every unit would repeat it thousands of times and let two units of the same product disagree.")
bullet("Facility details live with the facility. donation stores facility_id, not the bank's name and address.")
bullet("The quantity supplied for a request is not stored. It is derived with count(*) from issue, so it can never contradict the issues themselves.")
bullet("A donor's ABO group is stored on blood_unit as a snapshot. This is deliberate, controlled redundancy: the group recorded at collection is the one that belongs to that bag, and a later correction to the donor record must not rewrite the history of units already issued.")

para("Functional dependencies", bold=True, space_after=2)
code(
    """donor            : donor_id  -> full_name, date_of_birth, gender, abo_rh, contact_number,
                                eligibility_status, deferred_flag, last_donation_date
donation         : din       -> donor_id, collection_date_time, facility_id, staff_id,
                                donation_type, volume_ml, container_catalog_no, container_lot_no, status
blood_unit       : unit_id   -> din, unit_suffix, product_code, abo_rh, volume_ml,
                                storage_location, expiration_date_time, last_tested_at,
                                current_status, discard_reason, current_facility_id, status_updated_at
                   (din, unit_suffix) is UNIQUE  -> candidate key
product_reference: product_code -> component_class, modifier, shelf_life_days,
                                storage_temp_min, storage_temp_max
testing_result   : test_id   -> din, unit_id, test_type, result_value, test_status,
                                test_timestamp, technician_id
blood_request    : request_id -> hospital_id, patient_id, required_abo_rh,
                                requested_product_code, quantity, urgency, request_date,
                                needed_by, status
issue            : issue_id  -> request_id, unit_id, patient_id, sample_id,
                                crossmatch_result, issued_by, issue_timestamp
                   unit_id is UNIQUE  -> a unit is issued at most once (BR15)"""
)

doc.add_heading("4.3 DDL and constraints", level=2)
body(
    "The complete DDL is db/01_schema.sql (about 400 lines, commented table by table). Two fragments "
    "show how the schema encodes rules that are usually left to the application:"
)
code(
    """-- The collector must work at the facility the donation is recorded at.
CREATE TABLE staff (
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
        FOREIGN KEY (staff_id, facility_id)
        REFERENCES staff (staff_id, facility_id)
);"""
)
code(
    """-- BR15 in one line: a unit is issued at most once.
CREATE TABLE issue (
    issue_id   INT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    request_id INT NOT NULL REFERENCES blood_request (request_id),
    unit_id    INT NOT NULL UNIQUE REFERENCES blood_unit (unit_id),
    ...
);"""
)

para("The constraints that carry the most weight are listed below.", bold=True, space_after=3)
table(
    ["Constraint", "Type", "Rule"],
    [
        ["donation_din_format", "CHECK", "DIN is exactly 13 digits (BR8)"],
        ["donation_collector_facility", "composite FK", "collector and facility must match"],
        ["unit_suffix_unique", "UNIQUE", "one donation cannot have two units numbered 01"],
        ["unit_discard_has_reason", "CHECK", "a discarded unit always carries a reason (BR12)"],
        ["issue.unit_id", "UNIQUE", "a unit is issued at most once (BR15)"],
        ["blood_request.urgency", "CHECK", "Emergency / Urgent / Routine only (BR13)"],
        ["blood_unit.current_status", "CHECK", "the six defined statuses only"],
        ["donor_deferral_consistent", "CHECK", "deferred_flag = (eligibility_status <> 'Eligible') (BR3)"],
        ["request_needed_by_after_request", "CHECK", "a deadline cannot precede the request"],
        ["transfer_distinct_facilities", "CHECK", "a transfer must go somewhere else"],
    ],
    widths=[2.0, 0.95, 3.85],
)

doc.add_heading("4.4 Stored procedures", level=2)
body(
    "Ten procedures implement the operations that are more than a single INSERT, or that must be the "
    "only route to a sensitive change. They live in db/02_functions.sql."
)
table(
    ["Procedure", "Rule", "Purpose"],
    [
        ["generate_din(facility, time)", "BR8", "Builds the 13-character donation number: 3-digit facility + 2-digit year + 8-digit sequence."],
        ["split_donation(din, codes[], volumes[])", "BR7, BR9, BR10", "Creates one unit per component, taking expiry from the catalogue and storage location from the component class."],
        ["record_test(unit, type, result, technician)", "BR4", "Records one laboratory result against a unit and its donation."],
        ["mark_ready(unit, staff)", "BR4, BR6", "The only route to Ready_for_Issue: refuses while any required test is missing, reactive, or the unit has expired."],
        ["quarantine_unit(unit, reason, staff)", "BR12", "Moves a unit to Quarantined and records who and why."],
        ["discard_unit(unit, reason, staff)", "BR12", "Disposes of a quarantined unit; refuses a unit that was never quarantined."],
        ["transfer_unit(unit, facility, staff, reason)", "BR20", "Records the transfer and moves current_facility_id in the same statement."],
        ["issue_unit(request, unit, sample, crossmatch, staff)", "BR15–BR18", "Inserts the issue; the row triggers perform all validation and the follow-up updates."],
        ["refresh_unit_statuses()", "BR6, BR11", "Applies the two time-based rules: 72-hour requeue and expiry discarding. Returns the counts."],
        ["expire_requests()", "BR13", "Closes unfulfilled requests whose deadline has passed."],
    ],
    widths=[2.05, 0.9, 3.85],
)

body(
    "Time-based rules need a procedure because PostgreSQL has no trigger that fires when time passes. "
    "The application calls refresh_unit_statuses() once per request, and the same call can be scheduled; "
    "independently, v_unit_overview computes the effective status on the fly, so a stale row is never "
    "shown as issuable."
)

doc.add_heading("4.5 Triggers", level=2)
body("Eight triggers enforce the rules that must hold no matter which code path writes the row.")
table(
    ["Trigger", "Table / event", "Rule", "Behaviour"],
    [
        ["trg_donation_check", "donation, BEFORE INSERT/UPDATE", "BR1, BR2, BR3, BR8", "Age 18–65, no deferral, 90-day gap; generates the DIN when absent."],
        ["trg_donation_recorded", "donation, AFTER INSERT/UPDATE", "BR2", "Writes donor.last_donation_date so the next donation can be checked."],
        ["trg_unit_defaults", "blood_unit, BEFORE INSERT", "BR9, BR19", "Fills ABO/Rh from the donor, expiry from the shelf life, facility from the donation, unit suffix."],
        ["trg_unit_status_change", "blood_unit, BEFORE UPDATE OF current_status", "BR6, BR12, BR15", "Writes unit_status_history, sets status_updated_at, freezes Issued and Discarded units."],
        ["trg_test_status_from_result", "testing_result, BEFORE INSERT/UPDATE", "BR5", "Derives test_status from result_value so a reactive result cannot be stored as merely Completed."],
        ["trg_test_result", "testing_result, AFTER INSERT/UPDATE", "BR4, BR5", "Stamps last_tested_at; a reactive result quarantines the unit and defers the donor."],
        ["trg_issue_check", "issue, BEFORE INSERT", "BR11, BR15–BR17, BR20", "The full pre-flight: unit ready, unexpired, right group and product, sample under 72 hours, issuer at the holding facility."],
        ["trg_issue_done", "issue, AFTER INSERT", "BR15, BR18", "Marks the unit Issued, updates the request to Partially Fulfilled or Fulfilled, marks the sample crossmatched."],
    ],
    widths=[1.5, 1.65, 0.85, 2.7],
)

doc.add_heading("4.6 Views", level=2)
table(
    ["View", "Purpose"],
    [
        ["v_unit_overview", "One row per unit with its effective status and an issuable flag — the single source of truth for inventory screens."],
        ["v_central_inventory", "Available stock per facility, group and component; the hospital search reads only this (BR19)."],
        ["v_expiring_units", "Units expiring within seven days."],
        ["v_donor_eligibility", "Age, days since last donation, next eligible date and a can_donate flag (BR1–BR3)."],
        ["v_request_queue", "Requests with urgency rank, derived issued/remaining counts and an overdue flag (BR13, BR14)."],
        ["v_donor_alerts", "Eligible donors whose group matches an open Emergency or Urgent request (BR21)."],
    ],
    widths=[1.75, 5.05],
)

doc.add_heading("4.7 Sample data", level=2)
body(
    "db/05_seed.sql loads a deliberately small data set in which every rule has a visible example, so the "
    "system can be demonstrated without inventing data on the spot."
)
table(
    ["Data", "Contents"],
    [
        ["Facilities and staff", "2 blood banks, 5 staff (1 administrator, 2 technicians, 2 bank staff)"],
        ["Donors", "12 donors: 4 eligible today, 7 inside the 90-day window, 1 underage (16), 1 deferred by a reactive test"],
        ["Donations", "8 donations including one scheduled appointment, each split into components by split_donation()"],
        ["Units", "11 units covering every status: Needs_Testing, Ready_for_Issue, Needs_Retesting, Quarantined, Issued, Discarded"],
        ["Laboratory", "57 test results; one reactive HIV result that demonstrates BR5"],
        ["Hospitals and patients", "2 hospitals, 4 patients, 4 requests in all three urgency classes, one overdue"],
        ["Issues and transfers", "1 issue (partially fulfilled request) and 1 transfer between the two banks"],
    ],
    widths=[1.5, 5.3],
)

doc.add_heading("4.8 Verifying that the rules hold", level=2)
body(
    "A rule is only real if an attempt to break it fails. scripts/verify.mjs runs 23 such attempts "
    "against the database — an underage donation, a second donation inside 90 days, releasing a unit "
    "without a full panel, issuing a quarantined unit, a sample older than 72 hours, staff issuing "
    "another bank's stock, and so on — and asserts the outcome. The whole run happens inside a "
    "transaction that is rolled back, so verification never alters the data."
)
para("Result on the submitted database: 23 of 23 checks pass.", bold=True, space_after=4)
table(
    ["Rule", "Check", "Result"],
    [
        ["schema", "14 tables, 6 views, 8 triggers and the procedures are present", "PASS"],
        ["BR1", "an underage donor cannot donate", "PASS"],
        ["BR2", "a second donation inside 90 days is refused", "PASS"],
        ["BR3", "a deferred donor cannot donate", "PASS"],
        ["BR4", "a unit cannot be released before its panel is complete", "PASS"],
        ["BR5", "a reactive result quarantines the unit and defers the donor", "PASS"],
        ["BR6", "a Ready unit older than 72 hours becomes Needs_Retesting", "PASS"],
        ["BR7", "one donation splits into one unit per component", "PASS"],
        ["BR8", "the generated DIN is 13 digits", "PASS"],
        ["BR9", "expiry is collection time plus the product shelf life", "PASS"],
        ["BR11", "an expired unit is discarded by the sweep, with a reason", "PASS"],
        ["BR12", "a unit must be quarantined before it can be discarded", "PASS"],
        ["BR13", "a request with an unknown urgency is rejected", "PASS"],
        ["BR14", "the queue ranks Emergency < Urgent < Routine", "PASS"],
        ["BR15", "a unit can only be issued once", "PASS"],
        ["BR16", "only a Ready_for_Issue unit can be issued", "PASS"],
        ["BR17", "a crossmatch sample older than 72 hours is refused", "PASS"],
        ["BR18", "the issue records who issued it, for which patient and request", "PASS"],
        ["BR19", "the central inventory only reports stock that can be issued", "PASS"],
        ["BR20", "a unit moves between facilities only through a transfer", "PASS"],
        ["BR20", "staff cannot issue a unit held by another facility", "PASS"],
        ["BR21", "donor alerts only contain donors who can donate today", "PASS"],
        ["BR22", "roles are restricted to the three allowed values", "PASS"],
    ],
    widths=[0.75, 4.9, 0.75],
)
caption_table("Table 5 — Rule verification (npm run db:verify).")

doc.add_page_break()

# ===========================================================================
# 5. APPLICATION DESIGN AND FLOW
# ===========================================================================

doc.add_heading("5. Application Design and Flow", level=1)

doc.add_heading("5.1 Framework", level=2)
table(
    ["Layer", "Choice", "Reason"],
    [
        ["Framework", "Next.js 15 (App Router)", "Pages are React Server Components: they run on the server and can await a database query directly, so one process serves both HTML and data."],
        ["UI", "React 19 + Tailwind CSS 3.4", "Component model for the screens; styling stays in the markup."],
        ["Language", "TypeScript 5.9 (strict)", "Row shapes are typed, so a query returning current_status cannot be mistaken for an expiry date."],
        ["Driver", "pg (node-postgres) 8.23", "The standard PostgreSQL driver; parameterised queries and a connection pool."],
        ["Database", "PostgreSQL 18", "Required by the brief; every rule lives in the database."],
        ["ORM", "none — deliberately", "The project is graded on its SQL. An ORM would generate the DDL and queries invisibly and make the per-screen SQL in section 6 impossible to present honestly."],
    ],
    widths=[0.95, 1.85, 4.0],
)

doc.add_heading("5.2 How the application connects to PostgreSQL", level=2)
body(
    "The application and the command-line tools share one connection string, DATABASE_URL, held in "
    ".env.local. Only one file opens a connection:"
)
code(
    """// src/lib/db.ts
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: Number(process.env.PGPOOL_MAX ?? 10),
});

export async function query<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  const result = await pool.query(sql, params);   // parameters are sent separately
  return result.rows as T[];
}"""
)
body("Three properties follow from this design:")
bullet(" The pool is created once per process and reused; Next.js hot-reload cannot exhaust connections.", "One pool.")
bullet(" Every statement uses $1, $2 placeholders. Values never enter the SQL text, so user input cannot change the shape of a query.", "Parameterised queries.")
bullet(" Pages are server components and writes are Server Actions, so the driver never reaches the browser and the credentials stay on the server.", "Server-only execution.")
code(
    """Browser
  |  HTTP
Next.js server process
  |- app/<area>/page.tsx        server component: awaits a query function
  |     -> src/lib/queries/*.ts  holds the SQL, one function per query
  |           -> src/lib/db.ts   pool.query(text, params)
  |                 -> PostgreSQL 18 (127.0.0.1:5432, database bloodbank)
  '- app/**/actions.ts          server action: validates, calls a procedure, redirects"""
)
caption_table("Figure 3 — Request path from browser to database.")

doc.add_heading("5.3 Structure of the source", level=2)
table(
    ["Path", "Contents"],
    [
        ["db/01_schema.sql", "14 tables, keys, CHECK constraints, indexes"],
        ["db/02_functions.sql", "10 stored procedures"],
        ["db/03_triggers.sql", "8 triggers"],
        ["db/04_views.sql", "6 views"],
        ["db/05_seed.sql", "demo data"],
        ["scripts/db.mjs", "create / reset / setup / seed / status"],
        ["scripts/verify.mjs", "23 rule checks, rolled back"],
        ["src/lib/db.ts", "connection pool and query helpers"],
        ["src/lib/queries/*.ts", "every SQL statement the application runs"],
        ["src/app/**", "the 16 screens"],
        ["docs/", "architecture, SQL guide, wireframes, demo script"],
    ],
    widths=[1.7, 5.1],
)

doc.add_heading("5.4 Navigation and user flow", level=2)
body(
    "The application has five areas, one per role in the design, reachable from the header. The diagram "
    "below shows the path a demonstration follows: a donation is recorded, the laboratory screens it, the "
    "unit is stored, and a hospital searches that stock and issues a unit against a request."
)
code(
    """Overview
  |- Donors --- register donor -> donor profile -> donation history
  |- Blood bank --- dashboard --+-- record donation -> donation detail (units created)
  |                            +-- inventory -> unit detail (release/quarantine/discard/transfer)
  |                            '- open requests -> request detail (issue)
  |- Laboratory --- worklist: record result -> reactive result quarantines the unit (BR5)
  |                '- release for issue when the panel is complete (BR4)
  |- Hospital --- central availability -> new request -> request detail -> take sample -> issue unit
  '- Administration --- facilities, staff, product catalogue, inventory and donation reports"""
)
caption_table("Figure 4 — Screen flow.")
body(
    "Sketches of every screen are in docs/WIREFRAMES.md. The implemented screens are shown in section 6."
)

doc.add_page_break()

# ===========================================================================
# 6. SCREEN-BY-SCREEN
# ===========================================================================

doc.add_heading("6. Screen-by-Screen Functionality and SQL Queries", level=1)
body(
    "Sixteen screens are implemented. The table gives each screen's purpose, the actions it offers and "
    "where it sits in the navigation; the key query for each group follows."
)

doc.add_heading("6.1 Screens and actions", level=2)
table(
    ["#", "Screen (route)", "Purpose and actions", "Reached from"],
    [
        ["1", "Overview (/)", "Current position: ready units, units awaiting tests, open requests, eligible donors; links into the three demonstration steps.", "Header"],
        ["2", "Donors (/donor)", "List with search by name, phone or group; shows age, last donation, next eligible date and whether the donor can donate today.", "Header"],
        ["3", "Register donor (/donor/new)", "Creates a donor record; age is not checked here — it is checked when the donation is recorded.", "Donors → Register donor"],
        ["4", "Donor profile (/donor/[id])", "Eligibility panel and donation history with the units each donation produced.", "Donors → name"],
        ["5", "Blood-bank dashboard (/bank)", "Counts by status, expiring units, donors to notify, requests waiting for stock.", "Header"],
        ["6", "Inventory (/bank/inventory)", "All units with four filters: facility, group, component, status.", "Dashboard → Full inventory"],
        ["7", "Record donation (/bank/donations/new)", "Choose donor, collector, volume and components; submits to the donation and split procedures.", "Dashboard → Record donation"],
        ["8", "Donation detail (/bank/donations/[din])", "The collection row and the component units it created.", "After recording; donor history"],
        ["9", "Unit detail (/bank/units/[id])", "Tests, status history and the four actions: release, quarantine, discard, transfer.", "Inventory; donation detail"],
        ["10", "Open requests (/bank/requests)", "Requests still waiting, ordered by urgency and deadline.", "Dashboard; bank area"],
        ["11", "Laboratory (/lab)", "Worklist of units awaiting screening with per-unit result entry; crossmatch sample list with validity.", "Header"],
        ["12", "Hospital search (/hospital)", "Central availability across all banks, filtered by group and component, with a request shortcut.", "Header"],
        ["13", "Requests (/hospital/requests)", "All requests with status filter.", "Hospital area"],
        ["14", "New request (/hospital/requests/new)", "Hospital, patient, group, component, quantity, urgency and deadline.", "Search → Request"],
        ["15", "Request detail (/hospital/requests/[id])", "Request facts, samples, compatible units, issue action and the units issued.", "Requests; open requests"],
        ["16", "Administration (/admin)", "Inventory by facility and status, donation activity, staff list and product catalogue.", "Header"],
    ],
    widths=[0.3, 1.75, 3.55, 1.2],
)

doc.add_heading("6.2 SQL behind the screens", level=2)
body(
    "Every statement lives in src/lib/queries/, one module per area. The table lists the query that "
    "carries each screen and the CRUD operation it performs."
)
table(
    ["Screen", "Key SQL", "CRUD"],
    [
        ["Overview", "count(*) over v_unit_overview, v_request_queue and v_donor_eligibility", "R"],
        ["Donors", "SELECT … FROM v_donor_eligibility WHERE full_name ILIKE $1 OR contact_number LIKE $1 OR abo_rh = $1", "R"],
        ["Register donor", "INSERT INTO donor (…, abo_rh, contact_number) RETURNING donor_id", "C"],
        ["Donor profile", "SELECT from v_donor_eligibility; SELECT donation ⋈ facility LEFT JOIN blood_unit GROUP BY din", "R"],
        ["Dashboard", "GROUP BY effective_status; v_expiring_units; v_donor_alerts; v_request_queue", "R"],
        ["Inventory", "SELECT * FROM v_unit_overview WHERE ($1::int IS NULL OR facility_id=$1) AND ($2::text IS NULL OR abo_rh=$2) …", "R"],
        ["Record donation", "INSERT INTO donation … RETURNING din; SELECT split_donation($1, $2) — one transaction", "C"],
        ["Donation detail", "SELECT donation ⋈ staff ⋈ donor ⋈ facility; SELECT * FROM v_unit_overview WHERE din = $1", "R"],
        ["Unit detail", "SELECT v_unit_overview; unit_status_history ⋈ staff; testing_result ⋈ staff; SELECT mark_ready/quarantine_unit/discard_unit/transfer_unit(…)", "R, U"],
        ["Open requests", "SELECT * FROM v_request_queue WHERE status IN ('Pending','Partially Fulfilled') ORDER BY urgency_rank", "R"],
        ["Laboratory", "v_unit_overview WHERE effective_status IN (…) with correlated counts of completed and reactive tests; SELECT record_test(…)", "R, C"],
        ["Hospital search", "SELECT * FROM v_central_inventory WHERE ($1::text IS NULL OR abo_rh=$1) AND ($2::text IS NULL OR product_code=$2)", "R"],
        ["New request", "INSERT INTO blood_request (…) RETURNING request_id", "C"],
        ["Request detail", "v_request_queue; patient_sample with 72-hour test; unitsForRequest; SELECT issue_unit(…)", "R, U"],
        ["Administration", "GROUP BY facility with FILTER (WHERE effective_status = …)", "R"],
    ],
    widths=[1.1, 4.55, 0.55],
)

doc.add_heading("6.3 Implemented screens", level=2)

shots = [
    ("01-overview.png", "Figure 5 — Overview: what the system is doing now, and the three demonstration steps."),
    ("02-record-donation.png", "Figure 6 — Record a donation: eligible donors on top, ineligible ones grouped below; the database refuses the ineligible ones on submit (BR2)."),
    ("03-donors.png", "Figure 7 — Donors: eligibility computed by v_donor_eligibility (BR1–BR3)."),
    ("06-inventory.png", "Figure 8 — Inventory: every unit with its effective status; 'issuable' means ready, inside 72 hours and unexpired."),
    ("07-unit-detail.png", "Figure 9 — Unit detail: a reactive HIV result has quarantined the unit; the audit row below was written by the trigger (BR5)."),
    ("04-laboratory.png", "Figure 10 — Laboratory: the screening worklist, showing how many of the seven tests each unit has."),
    ("08-hospital-search.png", "Figure 11 — Central availability: one query across every bank, showing only issuable stock (BR19)."),
    ("05-request-issue.png", "Figure 12 — Request detail: a compatible unit with a valid sample, ready to issue (BR15–BR18)."),
    ("10-admin.png", "Figure 13 — Administration: inventory by facility and status, donation activity, staff and product catalogue."),
]
for name, caption in shots:
    figure(os.path.join(ROOT, "docs", "screenshots", name), 6.5, caption)

doc.add_page_break()

# ===========================================================================
# 7. TEAM CONTRIBUTIONS
# ===========================================================================

doc.add_heading("7. Team Contributions", level=1)
body(
    "The project was carried out jointly; both members contributed to every stage. The table records the "
    "work areas and the artefacts each produced."
)
table(
    ["Area", "Work done", "Owner"],
    [
        ["Research and requirements", "Interview at Ziauddin Hospital, comparison with the Ziauddin and PBTA systems, the 22 business rules, use cases.", "Both"],
        ["Data modelling", "Entity identification, attributes, cardinality and participation, the ERD, the relational schema.", "Both"],
        ["Schema implementation", "db/01_schema.sql: tables, keys, CHECK constraints, indexes; normalisation argument.", "Both"],
        ["Programmability", "db/02_functions.sql (10 procedures), db/03_triggers.sql (8 triggers), db/04_views.sql (6 views).", "Both"],
        ["Sample data and verification", "db/05_seed.sql; scripts/verify.mjs with 23 rule checks.", "Both"],
        ["Application", "16 screens, the query layer, the connection module and the server actions.", "Both"],
        ["Documentation", "Architecture, SQL guide, wireframes, demonstration script, this report.", "Both"],
    ],
    widths=[1.5, 4.4, 0.9],
)
body(
    "Both members reviewed the schema, the routines and the application, and both can run and demonstrate "
    "the system end to end (npm run db:setup, npm run db:verify, npm run dev)."
)

doc.add_page_break()

# ===========================================================================
# APPENDIX
# ===========================================================================

doc.add_heading("Appendix A. Running the project", level=1)
body("Prerequisites: Node.js 20+, PostgreSQL 18 running locally, npm.")
code(
    """# 1. configure the connection
Copy-Item .env.example .env.local        # set the password in DATABASE_URL

# 2. build the database: create, schema, procedures, triggers, views, seed
npm.cmd run db:setup

# 3. prove the rules hold (23 checks, rolled back)
npm.cmd run db:verify

# 4. run the application
npm.cmd run dev                          # http://localhost:3000"""
)
body("The five SQL files can also be run directly, in order, with psql or pgAdmin:")
code("psql -h 127.0.0.1 -U postgres -d bloodbank -f db/01_schema.sql   # then 02, 03, 04, 05")

doc.add_heading("Appendix B. Submission inventory", level=1)
table(
    ["Required item", "Where it is"],
    [
        ["SQL script to create the database", "db/01_schema.sql … db/05_seed.sql (schema, procedures, triggers, views, seed data)"],
        ["Proof of interview", "Not recorded — the interview was conducted in person and the technician asked not to be recorded; the findings are summarised in section 1.3."],
        ["All code files", "src/ (application), db/ (SQL), scripts/ (setup and verification), docs/"],
        ["Report", "This document"],
        ["Demonstration video", "Recorded separately, following docs/DEMO.md."],
    ],
    widths=[2.1, 4.7],
)

doc.save(OUT)
print("wrote", OUT)
print("size", os.path.getsize(OUT), "bytes")
