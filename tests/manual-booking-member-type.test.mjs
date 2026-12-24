import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
// eslint-disable-next-line test/no-import-node-test -- Use the existing Node runner without adding a test dependency.
import { test } from "node:test";
import { runInNewContext } from "node:vm";

const source = readFileSync(
  new URL("../app/components/bookings/manual-booking.vue", import.meta.url),
  "utf8",
);
const declaration = source.match(/function clientTypeLabel\([\s\S]*?\n\}/)?.[0];
assert.ok(declaration, "manual booking client type label function exists");
const clientTypeLabel = runInNewContext(
  `${stripTypeScriptTypes(declaration)}\nclientTypeLabel;`,
);

test("active memberships stay labeled Member when an old pass is present", () => {
  assert.equal(
    clientTypeLabel("membership_plan_user", "Guest Pass ended Dec 8, 2026"),
    "Member",
  );
});

test("running passes and ended passes show the correct client label", () => {
  assert.equal(clientTypeLabel("pass_user"), "Pass Holder");
  assert.equal(clientTypeLabel("user", "Guest Pass ended Dec 8, 2026"), "Walk-in");
  assert.equal(clientTypeLabel("user"), "Walk-in");
});
