import assert from "node:assert/strict";
// eslint-disable-next-line test/no-import-node-test -- Use the existing Node runner without adding a test dependency.
import { test } from "node:test";

import { getManualBookingErrorMessage } from "../app/utils/error.ts";

const uncertainMessage = "This is taking longer than usual. The booking may already be saved. Please check Bookings before trying again.";

test("manual booking timeouts tell staff to check bookings before retrying", () => {
  assert.equal(
    getManualBookingErrorMessage(new Error("Request timeout"), "Booking failed"),
    uncertainMessage,
  );
});

test("manual booking network errors show the same save uncertainty guidance", () => {
  assert.equal(
    getManualBookingErrorMessage(new TypeError("Failed to fetch"), "Booking failed"),
    uncertainMessage,
  );
});

test("manual booking API validation errors retain their server message", () => {
  const error = Object.assign(new Error("Invalid booking"), {
    status: 400,
    data: { message: "Booking date is unavailable." },
  });
  assert.equal(
    getManualBookingErrorMessage(error, "Booking failed"),
    "Booking date is unavailable.",
  );
});
