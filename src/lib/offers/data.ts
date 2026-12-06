import "server-only";

import { query, transaction } from "@/lib/db";
import { movementDelta, reservationHoldUntil, toDate } from "@/lib/inventory/rules";
import { notifyHospitalOfOffer } from "@/lib/notifications/request-service";
import { getRequestById, toNoticeRequest } from "@/lib/requests/data";
import { isActiveOfferStatus } from "./rules";

/**
 * Module 12 - bank offers and reservations.
 *
 * An offer is a promise of units against one hospital request. It may hold those
 * units in a specific batch; the hold is the inventory reservation created in
 * Module 4 (12.3), so availability drops immediately and returns if the offer is
 * withdrawn or the request closes (12.4).
 */

export interface ReservableBatch {
  id: string;
  reference: string;
  available: number;
  expiresAt: string;
}

interface BatchRow {
  id: string;
  units: number | string;
  expires_at: Date | string;
  reserved: number | string | null;
}

/** 12.3: this bank's approved, unexpired batches with free units for a request. */
export async function listReservableBatches(
  organizationId: string,
  bloodGroup: string,
  component: string,
): Promise<ReservableBatch[]> {
  const result = await query<BatchRow>(
    `SELECT b.id, b.units, b.expires_at,
            COALESCE((
              SELECT SUM(r.units)
                FROM inventory_reservations r
               WHERE r.batch_id = b.id
                 AND r.status = 'active'
                 AND r.hold_until > now()
            ), 0) AS reserved
       FROM inventory_batches b
      WHERE b.organization_id = $1
        AND b.blood_group = $2
        AND b.component = $3
        AND b.archived_at IS NULL
        AND b.status = 'approved'
        AND b.expires_at > now()
      ORDER BY b.expires_at ASC`,
    [organizationId, bloodGroup, component],
  );

  return result.rows
    .map((row) => ({
      id: row.id,
      reference: row.id.slice(0, 8).toUpperCase(),
      available: Math.max(0, Number(row.units) - Number(row.reserved ?? 0)),
      expiresAt: (toDate(row.expires_at) ?? new Date(0)).toISOString(),
    }))
    .filter((batch) => batch.available > 0);
}

export interface MyOffer {
  id: string;
  units: number;
  reservedUnits: number;
  status: string;
}

/** 12.5 (bank side): this bank's live offers, keyed by request id. */
export async function myActiveOffers(
  organizationId: string,
): Promise<Map<string, MyOffer>> {
  const result = await query<{
    id: string;
    request_id: string;
    units: number | string;
    reserved_units: number | string;
    status: string;
  }>(
    `SELECT id, request_id, units, reserved_units, status
       FROM request_offers
      WHERE bank_organization_id = $1
        AND status IN ('offered', 'reserved')`,
    [organizationId],
  );

  const offers = new Map<string, MyOffer>();
  for (const row of result.rows) {
    offers.set(row.request_id, {
      id: row.id,
      units: Number(row.units),
      reservedUnits: Number(row.reserved_units),
      status: row.status,
    });
  }
  return offers;
}

async function notifyOffer(input: {
  organizationId: string;
  requestId: string;
  offerId: string;
  units: number;
  reservedUnits: number;
}): Promise<void> {
  try {
    const [request, bank] = await Promise.all([
      getRequestById(input.requestId),
      query<{ name: string; official_phone: string | null }>(
        `SELECT name, official_phone FROM organizations WHERE id = $1`,
        [input.organizationId],
      ),
    ]);
    if (!request) return;

    const bankRow = bank.rows[0];
    await notifyHospitalOfOffer(
      toNoticeRequest(request, `/hospital/requests/${request.id}`),
      [request.hospitalOrganizationId],
      {
        bankName: bankRow?.name ?? "Blood bank",
        units: input.units,
        reservedUnits: input.reservedUnits,
        phone: bankRow?.official_phone ?? null,
      },
      input.offerId,
    );
  } catch (error) {
    // The offer is already stored; a notification failure must not undo it.
    console.error("[offers] hospital notification failed", error);
  }
}

/**
 * 12.1-12.3: records an offer, optionally reserving units from one batch with the
 * default 6-hour hold. Everything happens in one transaction.
 */
export async function createOffer(input: {
  organizationId: string;
  actorUserId: string;
  requestId: string;
  units: number;
  reserveUnits: number;
  batchId: string | null;
  note: string | null;
}): Promise<{ offerId: string }> {
  const { organizationId, actorUserId, requestId, units, reserveUnits, batchId, note } = input;

  const created = await transaction(async (tx) => {
    const found = await tx.query<{
      id: string;
      status: string;
      needed_by: Date | string;
      units: number | string;
      units_received: number | string;
      blood_group: string;
      component: string;
    }>(
      `SELECT id, status, needed_by, units, units_received, blood_group, component
         FROM requests
        WHERE id = $1
        FOR UPDATE`,
      [requestId],
    );

    const request = found.rows[0];
    if (!request) throw new Error("request_not_found");
    if (request.status !== "open" && request.status !== "partially_fulfilled") {
      throw new Error("request_closed");
    }
    const due = toDate(request.needed_by);
    if (!due || due.getTime() <= Date.now()) throw new Error("request_closed");

    // 12.2: never promise more units than this bank actually has free. The route
    // validates first; this re-check inside the transaction closes the race.
    const stock = await tx.query<{ available: number | string }>(
      `SELECT COALESCE(SUM(b.units), 0)
              - COALESCE(SUM((
                  SELECT COALESCE(SUM(r.units), 0)
                    FROM inventory_reservations r
                   WHERE r.batch_id = b.id
                     AND r.status = 'active'
                     AND r.hold_until > now()
                )), 0) AS available
         FROM inventory_batches b
        WHERE b.organization_id = $1
          AND b.blood_group = $2
          AND b.component = $3
          AND b.archived_at IS NULL
          AND b.status = 'approved'
          AND b.expires_at > now()`,
      [organizationId, request.blood_group, request.component],
    );
    const available = Math.max(0, Number(stock.rows[0]?.available ?? 0));
    if (units > available) throw new Error("not_enough_offer");

    const existing = await tx.query<{ id: string }>(
      `SELECT id
         FROM request_offers
        WHERE request_id = $1
          AND bank_organization_id = $2
          AND status IN ('offered', 'reserved')`,
      [requestId, organizationId],
    );
    if (existing.rows.length > 0) throw new Error("offer_exists");

    let reservationId: string | null = null;

    if (reserveUnits > 0 && batchId) {
      const batch = await tx.query<{
        units: number | string;
        reserved: number | string | null;
      }>(
        `SELECT b.units,
                COALESCE((
                  SELECT SUM(r.units)
                    FROM inventory_reservations r
                   WHERE r.batch_id = b.id
                     AND r.status = 'active'
                     AND r.hold_until > now()
                ), 0) AS reserved
           FROM inventory_batches b
          WHERE b.id = $1
            AND b.organization_id = $2
            AND b.archived_at IS NULL
            AND b.status = 'approved'
            AND b.expires_at > now()
          FOR UPDATE`,
        [batchId, organizationId],
      );

      const batchRow = batch.rows[0];
      if (!batchRow) throw new Error("batch_not_found");

      const available = Math.max(0, Number(batchRow.units) - Number(batchRow.reserved ?? 0));
      if (reserveUnits > available) throw new Error("not_enough_units");

      const holdUntil = reservationHoldUntil(new Date());
      const reservation = await tx.query<{ id: string }>(
        `INSERT INTO inventory_reservations
           (batch_id, organization_id, units, request_id, hold_until, status, created_by)
         VALUES ($1, $2, $3, $4, $5, 'active', $6)
         RETURNING id`,
        [batchId, organizationId, reserveUnits, requestId, holdUntil.toISOString(), actorUserId],
      );
      reservationId = reservation.rows[0].id;

      await tx.query(
        `INSERT INTO inventory_movements
           (batch_id, organization_id, movement_type, quantity, related_request_id, actor_user_id)
         VALUES ($1, $2, 'reserved', $3, $4, $5)`,
        [
          batchId,
          organizationId,
          movementDelta("reserved", reserveUnits),
          requestId,
          actorUserId,
        ],
      );
    }

    const inserted = await tx.query<{ id: string }>(
      `INSERT INTO request_offers
         (request_id, bank_organization_id, units, reserved_units, status, reservation_id, note)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [
        requestId,
        organizationId,
        units,
        reservationId ? reserveUnits : 0,
        reservationId ? "reserved" : "offered",
        reservationId,
        note,
      ],
    );

    return { offerId: inserted.rows[0].id };
  });

  await notifyOffer({
    organizationId,
    requestId,
    offerId: created.offerId,
    units,
    reservedUnits: reserveUnits,
  });

  return created;
}

/**
 * 12.4: withdraws an offer, releasing its hold and recording the release movement
 * so the batch becomes available again.
 */
export async function withdrawOffer(input: {
  organizationId: string;
  actorUserId: string;
  offerId: string;
}): Promise<{ requestId: string }> {
  const { organizationId, actorUserId, offerId } = input;

  return transaction(async (tx) => {
    const found = await tx.query<{
      id: string;
      request_id: string;
      status: string;
      reservation_id: string | null;
    }>(
      `SELECT id, request_id, status, reservation_id
         FROM request_offers
        WHERE id = $1
          AND bank_organization_id = $2
        FOR UPDATE`,
      [offerId, organizationId],
    );

    const offer = found.rows[0];
    if (!offer) throw new Error("offer_not_found");
    if (!isActiveOfferStatus(offer.status)) throw new Error("offer_not_active");

    if (offer.reservation_id) {
      const reservation = await tx.query<{
        id: string;
        batch_id: string;
        units: number | string;
        status: string;
      }>(
        `SELECT id, batch_id, units, status
           FROM inventory_reservations
          WHERE id = $1
          FOR UPDATE`,
        [offer.reservation_id],
      );

      const held = reservation.rows[0];
      if (held && held.status === "active") {
        await tx.query(
          `UPDATE inventory_reservations
              SET status = 'released',
                  released_at = now()
            WHERE id = $1`,
          [held.id],
        );

        await tx.query(
          `INSERT INTO inventory_movements
             (batch_id, organization_id, movement_type, quantity, related_request_id, actor_user_id)
           VALUES ($1, $2, 'reservation_released', $3, $4, $5)`,
          [
            held.batch_id,
            organizationId,
            movementDelta("reservation_released", Number(held.units)),
            offer.request_id,
            actorUserId,
          ],
        );
      }
    }

    await tx.query(
      `UPDATE request_offers
          SET status = 'withdrawn',
              withdrawn_at = now()
        WHERE id = $1`,
      [offerId],
    );

    return { requestId: offer.request_id };
  });
}

/**
 * 12.4: a request that is fulfilled, cancelled, expired or past its needed-by time
 * releases every live offer's hold. Runs when a bank opens B-06, so no background
 * worker is needed.
 */
export async function releaseOffersForClosedRequests(): Promise<number> {
  const stale = await query<{ id: string; reservation_id: string | null }>(
    `SELECT o.id, o.reservation_id
       FROM request_offers o
       JOIN requests r ON r.id = o.request_id
      WHERE o.status IN ('offered', 'reserved')
        AND (r.status IN ('fulfilled', 'cancelled', 'expired') OR r.needed_by <= now())`,
  );

  let released = 0;

  for (const offer of stale.rows) {
    await transaction(async (tx) => {
      if (offer.reservation_id) {
        const reservation = await tx.query<{
          id: string;
          batch_id: string;
          units: number | string;
          status: string;
          organization_id: string;
        }>(
          `SELECT r.id, r.batch_id, r.units, r.status, b.organization_id
             FROM inventory_reservations r
             JOIN inventory_batches b ON b.id = r.batch_id
            WHERE r.id = $1
            FOR UPDATE`,
          [offer.reservation_id],
        );

        const held = reservation.rows[0];
        if (held && held.status === "active") {
          await tx.query(
            `UPDATE inventory_reservations
                SET status = 'released',
                    released_at = now()
              WHERE id = $1`,
            [held.id],
          );

          await tx.query(
            `INSERT INTO inventory_movements
               (batch_id, organization_id, movement_type, quantity, note)
             VALUES ($1, $2, 'reservation_released', $3, $4)`,
            [
              held.batch_id,
              held.organization_id,
              movementDelta("reservation_released", Number(held.units)),
              JSON.stringify({ auto: true, reason: "request_closed" }),
            ],
          );
        }
      }

      await tx.query(
        `UPDATE request_offers
            SET status = 'withdrawn',
                withdrawn_at = now()
          WHERE id = $1`,
        [offer.id],
      );
    });

    released += 1;
  }

  return released;
}
