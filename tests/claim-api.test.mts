import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { parseAirportCsv } from "../lib/airports.mts";
import { handleClaimRequest } from "../lib/claim-api.mts";
import { createClaimLetter } from "../lib/claim-letter.mts";

const airports = parseAirportCsv(readFileSync(new URL("../data/airports.csv", import.meta.url), "utf8"), { includeSearchDetails: true });
const contact = { passengerName: "Alex Example", airline: "Example Air", flightNumber: "EA412" };

const claim = {
  departureIata: "SOF", destinationIata: "ATH", departureDate: "2026-10-10",
  passengerStatus: "confirmed_public_or_loyalty", checkIn: "on_time",
  disruption: { kind: "delay", arrivalDelayMinutes: 190, airlineDefense: "not_established" },
};

test("takes a synthetic booking through extraction, explanation, assessment and a letter", async () => {
  const parsed = await handleClaimRequest({ action: "booking",
    text: "Example Air: Alex Example, EA412, SOF to ATH, 2026-10-10" }, {
    airports: () => airports,
    generate: async () => ({ departureIata: "SOF", destinationIata: "ATH", departureDate: "2026-10-10",
      ...contact, needsSelection: false }),
  });
  assert.equal(parsed.body.stage, "booking");
  const circumstances = await handleClaimRequest({ action: "circumstances", text: "Broken coffee machine" }, {
    airports: () => airports,
    generate: async () => ({ category: "routine_technical_fault", confidence: "high", contested: false,
      evidence: "Broken coffee machine" }),
  });
  assert.equal(circumstances.body.stage, "circumstances");
  assert.equal(circumstances.body.result.finding, "unlikely_exception");

  const { departureIata, destinationIata, departureDate, ...letterContact } = parsed.body.result.details;
  const result = await handleClaimRequest({ action: "assess", contact: letterContact,
    claim: { ...claim, departureIata, destinationIata, departureDate, estimatedAmountEur: 9999 } },
  { airports: () => airports });
  assert.equal(result.status, 200);
  assert.equal(result.body.stage, "assessment");
  assert.equal(result.body.result.status, "potentially_eligible");
  assert.equal(result.body.result.estimatedAmountEur, 250);
  assert.match(result.body.letter?.body ?? "", /EUR 250/);
  assert.doesNotMatch(result.body.letter?.body ?? "", /9999/);
});

test("keeps the manual flow available without a model and rejects malformed claims", async () => {
  const services = { airports: () => airports };
  const disabled = await handleClaimRequest({ action: "booking", text: "SOF to ATH" }, services);
  assert.equal(disabled.status, 503);
  assert.equal((await handleClaimRequest({ action: "assess", contact, claim }, services)).status, 200);
  assert.equal((await handleClaimRequest({ action: "assess", contact, claim: { ...claim,
    disruption: { ...claim.disruption, arrivalDelayMinutes: "190" } } }, services)).status, 400);
  const failure = await handleClaimRequest({ action: "booking", text: "SOF to ATH" }, {
    airports: () => airports, generate: async () => { throw new Error("internal provider details"); },
  });
  assert.equal(failure.status, 502);
  assert.doesNotMatch(JSON.stringify(failure), /internal provider details/);
});

test("assesses a flight without letter details so the browser can generate the same draft", async () => {
  const services = { airports: () => airports };
  const result = await handleClaimRequest({ action: "assess", claim }, services);
  assert.equal(result.status, 200);
  assert.equal(result.body.stage, "assessment");
  assert.equal(result.body.result.status, "potentially_eligible");
  assert.ok(result.body.claim);
  assert.equal(result.body.letter, undefined);
  assert.equal(result.body.missingLetterFields, undefined);

  const serverDraft = await handleClaimRequest({ action: "assess", claim, contact }, services);
  assert.equal(serverDraft.body.stage, "assessment");
  assert.ok(serverDraft.body.letter);
  assert.deepEqual(createClaimLetter(result.body.claim, result.body.result, contact), { letter: serverDraft.body.letter });
  assert.deepEqual(createClaimLetter(result.body.claim, result.body.result, { ...contact, passengerName: "" }),
    { missingFields: ["passengerName"] });
});

test("searches the included airports by city, name, or code without an AI service", async () => {
  const services = { airports: () => airports };
  for (const [query, expected] of [["sofia", "SOF"], ["ath", "ATH"], ["malaga", "AGP"], ["heathrow", "LHR"]]) {
    const result = await handleClaimRequest({ action: "search_airports", query }, services);
    assert.equal(result.status, 200);
    assert.equal(result.body.stage, "airport_search");
    assert.equal(result.body.airports[0]?.code, expected);
    assert.ok(result.body.airports[0]?.name);
    assert.ok(result.body.airports.length <= 7);
  }
  const noMatch = await handleClaimRequest({ action: "search_airports", query: "zz-no-such-city-zz" }, services);
  assert.deepEqual(noMatch.body, { stage: "airport_search", airports: [] });
  assert.equal((await handleClaimRequest({ action: "search_airports", query: "a".repeat(101) }, services)).status, 400);
});
