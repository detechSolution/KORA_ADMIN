import assert from "node:assert/strict";
// eslint-disable-next-line test/no-import-node-test -- Follow the existing Node test runner.
import { test } from "node:test";

import { availableBookingTickets, bookingDetailItems, bookingScheduleLabels, bookingServiceLabels, bookingTypeLabels, bookingTypeNames } from "../app/utils/booking-lines.ts";

test("legacy responses preserve their service labels", () => {
  assert.deepEqual(bookingServiceLabels({ itemNames: ["Workshop", "Spa"] }), ["Workshop", "Spa"]);
  assert.deepEqual(bookingServiceLabels({ itemNames: [], lines: [] }), []);
});

test("availability uses the backend number including holds", () => {
  assert.equal(availableBookingTickets({ availability: 2 }), 2);
  assert.equal(availableBookingTickets({ availability: 0 }), 0);
  assert.equal(availableBookingTickets(undefined), 0);
});

test("each service schedule is formatted in Nepal time, including date rollover", () => {
  assert.deepEqual(bookingScheduleLabels({ bookedFor: "2026-12-01T20:15:00Z" }), ["Dec 2, 2026, 2:00 AM"]);
  assert.deepEqual(bookingScheduleLabels({ bookedFor: "invalid" }), ["N/A"]);
  assert.deepEqual(bookingDetailItems(null), []);
});

test("line responses display original and cancelled quantities without extra detail requests", () => {
  assert.deepEqual(bookingServiceLabels({
    itemNames: ["Old truncated title"],
    lines: [{
      id: 1,
      lineType: "session",
      referenceId: 173,
      title: "Workshop",
      startsAt: null,
      endsAt: null,
      roomType: null,
      quantity: 3,
      quantityCancelled: 2,
      remainingQuantity: 1,
      status: "partly_cancelled",
      unitRate: 500,
      discountAmount: 0,
      lineTotal: 1500,
    }],
  }), ["Workshop × 3 (2 cancelled)"]);
});

test("type labels list what was booked, with the room for spa only", () => {
  const line = {
    id: 1,
    lineType: "spa" as const,
    referenceId: 1,
    title: "Facial Massage",
    startsAt: null,
    endsAt: null,
    roomType: "shared",
    quantity: 2,
    quantityCancelled: 1,
    remainingQuantity: 1,
    status: "partly_cancelled" as const,
    unitRate: 400,
    discountAmount: 0,
    lineTotal: 800,
  };
  const yoga = { ...line, id: 4, lineType: "session" as const, sessionType: "class", title: "Morning Yoga", roomType: null };
  const lines = [line, { ...line, id: 2, roomType: "private" }, { ...line, id: 3 }, yoga, { ...yoga, id: 5, lineType: "pass" as const, title: "10 Class Pass" }];

  assert.deepEqual(bookingTypeLabels({ lines }), ["Spa", "Class", "Pass"]);
  assert.deepEqual(bookingTypeNames({ lines }, "Spa"), ["Facial Massage · Shared", "Facial Massage · Private"]);
  assert.deepEqual(bookingTypeNames({ lines }, "Class"), ["Morning Yoga"]);
  assert.deepEqual(bookingTypeNames({ lines }, "Pass"), ["10 Class Pass"]);
  assert.deepEqual(bookingTypeNames({ lines: [{ ...line, roomType: null }] }, "Spa"), ["Facial Massage"]);
  assert.deepEqual(bookingServiceLabels({ lines: [line] }), ["Facial Massage × 2 · Shared (1 cancelled)"]);
});
