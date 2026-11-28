import assert from "node:assert/strict";
import { test } from "node:test";
import { baggageGuidance, baggageLimit } from "../lib/baggage.mts";

test("keeps baggage limits and filing events separate by disruption type", () => {
  assert.deepEqual(baggageLimit, { amountSdr: 1519, effectiveDate: "28 December 2024" });
  assert.match(baggageGuidance.damaged.deadline, /7 days after receiving checked baggage/);
  assert.match(baggageGuidance.delayed.deadline, /21 days after the airline makes the bag available/);
  assert.match(baggageGuidance.lost.deadline, /21 days after it should have arrived/);
  assert.doesNotMatch(baggageGuidance.lost.deadline, /file within 21 days/);
});
