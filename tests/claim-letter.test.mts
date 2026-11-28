import assert from "node:assert/strict";
import { test } from "node:test";
import { createClaimLetter } from "../lib/claim-letter.mts";
import type { EligibilityResult, FlightClaim } from "../lib/eligibility.mts";

const flight: FlightClaim = {
  departureIata: "SOF", destinationIata: "ATH", departureDate: "2026-10-10",
  disruption: { kind: "delay", arrivalDelayMinutes: 195 },
};
const eligible: EligibilityResult = { status: "potentially_eligible", baseAmountEur: 250,
  estimatedAmountEur: 250, distanceKm: 530 };
const contact = { airline: "Example Air", passengerName: "Alex Example", flightNumber: "EA412" };

test("drafts a plain-text letter with the supplied facts and fixed legal references", () => {
  const result = createClaimLetter(flight, eligible, contact);
  assert.ok(result && "letter" in result);
  assert.match(result.letter.subject, /EA412 on 2026-10-10/);
  assert.match(result.letter.body, /SOF to ATH/);
  assert.match(result.letter.body, /195 minutes/);
  assert.match(result.letter.body, /EUR 250.+Article 7/);
  assert.match(result.letter.body, /C-402\/07 and C-432\/07/);
  assert.match(result.letter.body, /Alex Example/);
  assert.equal(result.letter.attachments.length, 3);
  assert.equal(result.letter.claimsPage, undefined);
  assert.match(result.letter.followUp, /\[date\]/);
  assert.match(result.letter.followUp, /Article 7\(3\)/);
});

test("includes a verified claims page only for a recognized operating airline", () => {
  const result = createClaimLetter(flight, eligible, { ...contact, airline: " Bulgaria  Air " });
  assert.ok(result && "letter" in result);
  assert.equal(result.letter.claimsPage, "https://air.bg/en/complaints");
  const other = createClaimLetter(flight, eligible, { ...contact, airline: "Example Bulgaria Air Charter" });
  assert.ok(other && "letter" in other);
  assert.equal(other.letter.claimsPage, undefined);
});

test("requires complete letter details and an eligible assessment", () => {
  assert.deepEqual(createClaimLetter(flight, eligible, { ...contact, airline: "Example\nAir" }),
    { missingFields: ["airline"] });
  assert.equal(createClaimLetter(flight, { status: "needs_review", reason: "example" }, contact), null);
  assert.equal(createClaimLetter(flight, { status: "ineligible", reason: "example" }, contact), null);
});

test("uses different approved references for cancellations and denied boarding", () => {
  const cancelled = createClaimLetter({ ...flight, disruption: { kind: "cancellation" } }, eligible, contact);
  const refused = createClaimLetter({ ...flight, disruption: { kind: "denied_boarding" } }, eligible, contact);
  assert.ok(cancelled && "letter" in cancelled && refused && "letter" in refused);
  assert.match(cancelled.letter.body, /Articles 5\(1\)\(c\) and 7/);
  assert.match(refused.letter.body, /Articles 4\(3\) and 7/);
  assert.doesNotMatch(refused.letter.body, /Article 5\(3\)/);
});
