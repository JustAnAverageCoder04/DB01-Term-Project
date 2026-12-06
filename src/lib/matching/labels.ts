/** Dictionary keys the D-01 / D-02 client components receive as translated labels (NFR-LOC-01). */
export const DONOR_RESPONSE_LABELS = [
  "donor.request.willing",
  "donor.request.decline",
  "donor.request.withdraw",
  "donor.request.saved.willing",
  "donor.request.saved.declined",
  "donor.request.saved.withdrawn",
  "donor.request.error.closed",
  "donor.request.error.notAllowed",
  "donor.request.error.generic",
] as const;

export const DONOR_AVAILABILITY_LABELS = [
  "donor.home.available",
  "donor.home.availabilityHint",
  "donor.home.availabilityError",
] as const;
