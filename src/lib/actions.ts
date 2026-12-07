"use server";

import { redirect } from "next/navigation";
import { createDonor } from "@/lib/queries/donors";
import {
  actingBankStaff,
  discardUnit,
  getUnit,
  markReady,
  quarantineUnit,
  recordDonation,
  staffFacility,
  transferUnit,
} from "@/lib/queries/bank";
import { recordTest } from "@/lib/queries/lab";
import { createRequest, createSample, issueUnit } from "@/lib/queries/hospital";

/**
 * Server Actions: the only place the application writes.
 *
 * They do three things and nothing else:
 *   1. read the form fields,
 *   2. call one function from src/lib/queries (which holds the SQL),
 *   3. redirect — to the detail page on success, back to the form with the
 *      database's own error message on failure.
 *
 * The error message is shown verbatim because the database names the rule that
 * refused the write ("BR2: donor 1 last donated on ..."), which is exactly the
 * behaviour the report needs to demonstrate.
 */

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

function number(formData: FormData, key: string): number {
  return Number(text(formData, key));
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/* ------------------------------------------------------------------------- */
/* donors                                                                    */
/* ------------------------------------------------------------------------- */

export async function createDonorAction(formData: FormData) {
  let target: string;
  try {
    const donorId = await createDonor({
      fullName: text(formData, "full_name"),
      dateOfBirth: text(formData, "date_of_birth"),
      gender: text(formData, "gender"),
      aboRh: text(formData, "abo_rh"),
      contactNumber: text(formData, "contact_number"),
    });
    target = `/donor/${donorId}`;
  } catch (error) {
    target = `/donor/new?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

/* ------------------------------------------------------------------------- */
/* donations                                                                 */
/* ------------------------------------------------------------------------- */

export async function recordDonationAction(formData: FormData) {
  let target: string;
  try {
    const staffId = number(formData, "staff_id");
    // the facility is not chosen separately: it is the collector's facility,
    // which is what the composite foreign key would enforce anyway
    const staff = await staffFacility(staffId);
    if (!staff) throw new Error(`staff ${staffId} does not exist`);

    const din = await recordDonation({
      donorId: number(formData, "donor_id"),
      facilityId: staff.facility_id,
      staffId,
      donationType: text(formData, "donation_type"),
      volumeMl: number(formData, "volume_ml"),
      catalogNo: text(formData, "container_catalog_no"),
      lotNo: text(formData, "container_lot_no"),
      productCodes: formData.getAll("product_codes").map(String),
    });
    target = `/bank/donations/${din}?ok=${encodeURIComponent("Donation recorded and split into components")}`;
  } catch (error) {
    target = `/bank/donations/new?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

/* ------------------------------------------------------------------------- */
/* unit status actions                                                       */
/* ------------------------------------------------------------------------- */

export async function markReadyAction(formData: FormData) {
  const unitId = number(formData, "unit_id");
  let target: string;
  try {
    const staffId = await actingBankStaff(unitId);
    await markReady(unitId, staffId ?? 0);
    target = `/bank/units/${unitId}?ok=${encodeURIComponent("Unit released for issue")}`;
  } catch (error) {
    target = `/bank/units/${unitId}?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

export async function quarantineAction(formData: FormData) {
  const unitId = number(formData, "unit_id");
  let target: string;
  try {
    const staffId = await actingBankStaff(unitId);
    await quarantineUnit(unitId, text(formData, "reason"), staffId ?? 0);
    target = `/bank/units/${unitId}?ok=${encodeURIComponent("Unit quarantined")}`;
  } catch (error) {
    target = `/bank/units/${unitId}?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

export async function discardAction(formData: FormData) {
  const unitId = number(formData, "unit_id");
  let target: string;
  try {
    const staffId = await actingBankStaff(unitId);
    await discardUnit(unitId, text(formData, "reason"), staffId ?? 0);
    target = `/bank/units/${unitId}?ok=${encodeURIComponent("Unit discarded")}`;
  } catch (error) {
    target = `/bank/units/${unitId}?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

export async function transferAction(formData: FormData) {
  const unitId = number(formData, "unit_id");
  let target: string;
  try {
    const staffId = await actingBankStaff(unitId);
    await transferUnit(unitId, number(formData, "to_facility_id"), staffId ?? 0, text(formData, "reason"));
    target = `/bank/units/${unitId}?ok=${encodeURIComponent("Unit transferred")}`;
  } catch (error) {
    target = `/bank/units/${unitId}?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

/* ------------------------------------------------------------------------- */
/* laboratory                                                                */
/* ------------------------------------------------------------------------- */

export async function recordTestAction(formData: FormData) {
  const unitId = number(formData, "unit_id");
  let target: string;
  try {
    await recordTest({
      unitId,
      testType: text(formData, "test_type"),
      result: text(formData, "result_value"),
      technicianId: number(formData, "technician_id"),
    });

    // say what the database did as a consequence, not just "saved"
    const unit = await getUnit(unitId);
    target =
      unit && unit.current_status === "Quarantined"
        ? `/lab?ok=${encodeURIComponent(
            `Result recorded. The database quarantined ${unit.unit_label} and deferred the donor (BR5) — the unit has left this worklist.`,
          )}`
        : `/lab?ok=${encodeURIComponent("Result recorded.")}`;
  } catch (error) {
    target = `/lab?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

/** Release a fully screened unit straight from the worklist (BR4, BR6). */
export async function releaseFromLabAction(formData: FormData) {
  const unitId = number(formData, "unit_id");
  let target: string;
  try {
    const staffId = await actingBankStaff(unitId);
    await markReady(unitId, staffId ?? 0);
    target = `/lab?ok=${encodeURIComponent("Unit released for issue — the 72-hour clock starts now (BR6).")}`;
  } catch (error) {
    target = `/lab?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

/* ------------------------------------------------------------------------- */
/* hospital                                                                  */
/* ------------------------------------------------------------------------- */

export async function createRequestAction(formData: FormData) {
  let target: string;
  try {
    const requestId = await createRequest({
      hospitalId: number(formData, "hospital_id"),
      patientId: number(formData, "patient_id"),
      aboRh: text(formData, "abo_rh"),
      productCode: text(formData, "product_code"),
      quantity: number(formData, "quantity"),
      urgency: text(formData, "urgency"),
      neededBy: text(formData, "needed_by") ? new Date(text(formData, "needed_by")).toISOString() : null,
    });
    target = `/hospital/requests/${requestId}`;
  } catch (error) {
    target = `/hospital/requests/new?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

export async function createSampleAction(formData: FormData) {
  const requestId = number(formData, "request_id");
  let target: string;
  try {
    await createSample(requestId, null);
    target = `/hospital/requests/${requestId}?ok=${encodeURIComponent("Sample recorded — valid for 72 hours")}`;
  } catch (error) {
    target = `/hospital/requests/${requestId}?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}

export async function issueAction(formData: FormData) {
  const requestId = number(formData, "request_id");
  const unitId = number(formData, "unit_id");
  let target: string;
  try {
    const staffId = await actingBankStaff(unitId);
    await issueUnit({
      requestId,
      unitId,
      sampleId: number(formData, "sample_id"),
      staffId: staffId ?? 0,
    });
    target = `/hospital/requests/${requestId}?ok=${encodeURIComponent("Unit issued")}`;
  } catch (error) {
    target = `/hospital/requests/${requestId}?error=${encodeURIComponent(message(error))}`;
  }
  redirect(target);
}
