import { one, query } from "@/lib/db";

/**
 * Donor screens. Reads come from v_donor_eligibility, which already applies
 * BR1 (age), BR2 (90-day gap) and BR3 (deferral) — the page must not repeat
 * those rules in TypeScript.
 */

export type DonorRow = {
  donor_id: number;
  full_name: string;
  date_of_birth: string;
  gender: string;
  abo_rh: string;
  contact_number: string;
  eligibility_status: string;
  deferred_flag: boolean;
  last_donation_date: string | null;
  age: number;
  days_since_last_donation: number | null;
  next_eligible_date: string | null;
  can_donate: boolean;
};

/** D-01 · donor list with the search box. */
export function listDonors(search?: string | null): Promise<DonorRow[]> {
  return query<DonorRow>(
    `
    SELECT donor_id, full_name, date_of_birth, gender, abo_rh, contact_number,
           eligibility_status, deferred_flag, last_donation_date,
           age, days_since_last_donation, next_eligible_date, can_donate
    FROM   v_donor_eligibility
    WHERE  ($1::text IS NULL
            OR full_name ILIKE '%' || $1 || '%'
            OR contact_number LIKE '%' || $1 || '%'
            OR abo_rh = $1)
    ORDER  BY full_name
    `,
    [search?.trim() || null],
  );
}

/** D-03 · one donor. */
export function getDonor(donorId: number): Promise<DonorRow | null> {
  return one<DonorRow>(`SELECT * FROM v_donor_eligibility WHERE donor_id = $1`, [donorId]);
}

/** D-04 · donation history, with the number of units each donation produced. */
export function donorDonations(donorId: number) {
  return query<{
    din: string;
    collection_date_time: string;
    donation_type: string;
    volume_ml: number;
    status: string;
    facility_name: string;
    units: number;
  }>(
    `
    SELECT d.din, d.collection_date_time, d.donation_type, d.volume_ml, d.status,
           f.facility_name, count(u.unit_id)::int AS units
    FROM   donation d
    JOIN   facility f ON f.facility_id = d.facility_id
    LEFT   JOIN blood_unit u ON u.din = d.din
    WHERE  d.donor_id = $1
    GROUP  BY d.din, d.collection_date_time, d.donation_type, d.volume_ml, d.status, f.facility_name
    ORDER  BY d.collection_date_time DESC
    `,
    [donorId],
  );
}

/** D-01 · the donor home: eligible donors who match an open urgent request (BR21). */
export function donorAlerts() {
  return query<{
    donor_id: number;
    donor_name: string;
    contact_number: string;
    abo_rh: string;
    request_id: number;
    urgency: string;
    needed_by: string | null;
    remaining_units: number;
    hospital_name: string;
  }>(`SELECT * FROM v_donor_alerts ORDER BY urgency_rank, needed_by NULLS LAST LIMIT 20`);
}

/** Register a donor. The database checks nothing here except the CHECK constraints (BR1 is a donation-time rule). */
export async function createDonor(input: {
  fullName: string;
  dateOfBirth: string;
  gender: string;
  aboRh: string;
  contactNumber: string;
}): Promise<number> {
  const row = await one<{ donor_id: number }>(
    `
    INSERT INTO donor (full_name, date_of_birth, gender, abo_rh, contact_number)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING donor_id
    `,
    [input.fullName, input.dateOfBirth, input.gender, input.aboRh, input.contactNumber],
  );
  return row!.donor_id;
}
