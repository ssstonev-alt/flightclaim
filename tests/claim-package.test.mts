import assert from "node:assert/strict";
import { test } from "node:test";
import { createClaimLetter } from "../lib/claim-letter.mts";
import { renderClaimPackage } from "../lib/claim-package.mts";
import type { EligibilityResult, FlightClaim } from "../lib/eligibility.mts";

const claim: FlightClaim = {
  departureIata: "SOF", destinationIata: "ATH", departureDate: "2026-10-10",
  disruption: { kind: "delay", arrivalDelayMinutes: 190 },
};
const result: EligibilityResult = { status: "potentially_eligible", baseAmountEur: 250,
  estimatedAmountEur: 250, distanceKm: 530 };

test("the printable example combines the letters, route, evidence and submission record", () => {
  const draft = createClaimLetter(claim, result, { passengerName: "Alex Example", airline: "Bulgaria Air", flightNumber: "FB412" });
  assert.ok(draft && "letter" in draft);
  const html = renderClaimPackage({ claim, letter: draft.letter, estimatedAmountEur: 250, example: true });
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /Fictional example for practice/);
  assert.match(html, /SOF → ATH/);
  assert.match(html, /€250/);
  assert.match(html, /Compensation request for flight FB412 on 2026-10-10/);
  assert.match(html, /Follow-up letter/);
  assert.equal(html.match(/Alex Example/g)?.length, 2);
  assert.match(html, /when passengers could leave the aircraft/);
  assert.match(html, /href="https:\/\/air\.bg\/en\/complaints"/);
  assert.match(html, /Airline case number/);
});

test("export escapes letter text and falls back to airline lookup with no recognized link", () => {
  const cancellation: FlightClaim = { ...claim, disruption: { kind: "cancellation" } };
  const draft = createClaimLetter(cancellation, result, {
    passengerName: "Demo <strong>Sample</strong>", airline: "Demo & Example", flightNumber: "DE412",
  });
  assert.ok(draft && "letter" in draft);
  const html = renderClaimPackage({ claim: cancellation, letter: { ...draft.letter, claimsPage: "javascript:alert(1)" },
    estimatedAmountEur: 250, example: false });
  assert.match(html, /Demo &lt;strong&gt;Sample&lt;\/strong&gt;/);
  assert.match(html, /Demo &amp; Example/);
  assert.match(html, /timestamped cancellation or schedule-change notice/);
  assert.match(html, /Find the passenger claims section/);
  assert.doesNotMatch(html, /<strong>Sample|javascript:|Fictional example|<script/i);
});
