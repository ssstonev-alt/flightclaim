import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { calculateGreatCircleDistance, parseAirportCsv } from "../lib/airports.mts";
import { assessEligibility, type FlightClaim } from "../lib/eligibility.mts";

const airports = parseAirportCsv(readFileSync(new URL("../data/airports.csv", import.meta.url), "utf8"));
const booking = {
  departureIata: "SOF",
  destinationIata: "ATH",
  departureDate: "2026-10-10",
  passengerStatus: "confirmed_public_or_loyalty",
  checkIn: "on_time",
} as const;
const delay = {
  kind: "delay",
  arrivalDelayMinutes: 180,
  airlineDefense: "not_established",
} as const;

function assess(disruption: FlightClaim["disruption"], changes: Partial<FlightClaim> = {}) {
  return assessEligibility({ ...booking, disruption, ...changes }, airports);
}

function assertEstimate(result: ReturnType<typeof assess>, base: number, estimated = base) {
  assert.equal(result.status, "potentially_eligible");
  assert.equal(result.baseAmountEur, base);
  assert.equal(result.estimatedAmountEur, estimated);
}

test("looks up airports and calculates great-circle distance with the supplied dataset", () => {
  const sofia = airports.get("SOF");
  const paris = airports.get("CDG");
  assert.ok(sofia && paris);
  assert.equal(sofia.countryCode, "BG");
  assert.equal(paris.countryCode, "FR");
  assert.ok(Math.abs(calculateGreatCircleDistance(sofia, paris) - 1756) < 10);
  assertEstimate(assess(delay, { departureIata: " sof ", destinationIata: "cdg" }), 400);

  const example = [
    'iata_code,name,latitude_deg,longitude_deg,iso_country',
    'ABC,"Airport, with ""quotes""\nand a line break",40,-3,ES',
    'XYZ,First airport,42,23,BG',
    'XYZ,Second airport,43,24,BG',
  ].join("\r\n");
  const parsed = parseAirportCsv(example);
  assert.deepEqual(parsed.get("ABC"), { latitude: 40, longitude: -3, countryCode: "ES" });
  assert.equal(parsed.get("XYZ"), null);
});

test("a short flight qualifies at three hours and is ineligible just before that", () => {
  assert.deepEqual(assess({ ...delay, arrivalDelayMinutes: 179 }), {
    status: "ineligible", reason: "arrival_delay_under_three_hours",
  });
  assertEstimate(assess(delay), 250);
});

test("a long flight within the EU remains in the 400 euro band", () => {
  const result = assess({ ...delay, arrivalDelayMinutes: 210 }, { destinationIata: "LPA" });
  assertEstimate(result, 400);
  assert.equal(result.status, "potentially_eligible");
  assert.ok(result.distanceKm > 3500);
});

test("a long flight outside Europe may be reduced to 300 euros below four hours", () => {
  const route = { departureIata: "CDG", destinationIata: "JFK" };
  assertEstimate(assess(delay, route), 600, 300);
  assertEstimate(assess({ ...delay, arrivalDelayMinutes: 239 }, route), 600, 300);
  assertEstimate(assess({ ...delay, arrivalDelayMinutes: 240 }, route), 600);
});

test("an inbound flight needs a covered operating carrier and no equivalent third-country package", () => {
  const route = { departureIata: "JFK", destinationIata: "CDG" };
  assert.deepEqual(assess(delay, route), { status: "needs_information", fields: ["operatingCarrier"] });
  assert.deepEqual(assess(delay, { ...route, operatingCarrier: "other" }), {
    status: "ineligible", reason: "route_not_covered",
  });
  const coveredRoute = { ...route, operatingCarrier: "eu_eea" } as const;
  assert.deepEqual(assess(delay, coveredRoute), {
    status: "needs_information", fields: ["equivalentThirdCountryPackage"],
  });
  assert.deepEqual(assess(delay, { ...coveredRoute, equivalentThirdCountryPackage: true }), {
    status: "ineligible", reason: "equivalent_third_country_package",
  });
  assertEstimate(assess(delay, { ...coveredRoute, equivalentThirdCountryPackage: false }), 600, 300);
});

test("cancellations use both notice windows and their strict arrival cutoffs", () => {
  const cancellation = { kind: "cancellation", airlineDefense: "not_established" } as const;
  const noCompensation = { status: "ineligible", reason: "cancellation_notice_or_rerouting" };
  assert.deepEqual(assess({ ...cancellation, noticeMinutes: 14 * 1440 }), noCompensation);

  const offer = { departureMinutesEarly: 120, offeredArrivalDelayMinutes: 239 };
  assert.deepEqual(assess({ ...cancellation, noticeMinutes: 7 * 1440, rerouting: offer }), noCompensation);
  assertEstimate(assess({ ...cancellation, noticeMinutes: 7 * 1440, rerouting: {
    ...offer, offeredArrivalDelayMinutes: 240, actualArrivalDelayMinutes: 240,
  } }), 250);

  const shortNotice = { ...cancellation, noticeMinutes: 6 * 1440 };
  const earlierDeparture = { departureMinutesEarly: 60, offeredArrivalDelayMinutes: 119 };
  assert.deepEqual(assess({ ...shortNotice, rerouting: earlierDeparture }), noCompensation);
  assertEstimate(assess({ ...shortNotice, rerouting: {
    ...earlierDeparture, offeredArrivalDelayMinutes: 120, actualArrivalDelayMinutes: 120,
  } }), 250, 125);
  assertEstimate(assess({ ...shortNotice, rerouting: null }), 250);

  const earlierFlight = {
    ...shortNotice, rerouting: {
      departureMinutesEarly: 90, offeredArrivalDelayMinutes: -90, actualArrivalDelayMinutes: -90,
    },
  };
  assert.deepEqual(assess(earlierFlight), { status: "needs_information", fields: ["flightBroughtForward"] });
  assertEstimate(assess({ ...earlierFlight, flightBroughtForward: true }), 250);
});

test("denied boarding distinguishes airline refusal, voluntary surrender and reasonable grounds", () => {
  const refusal = { kind: "denied_boarding", reason: "airline", rerouting: null } as const;
  assertEstimate(assess(refusal), 250);
  assert.deepEqual(assess({ ...refusal, reason: "volunteered" }), {
    status: "ineligible", reason: "voluntarily_gave_up_seat",
  });
  assert.deepEqual(assess({ ...refusal, reason: "reasonable_grounds" }), {
    status: "ineligible", reason: "reasonable_grounds_for_refusal",
  });
  assert.deepEqual(assess(refusal, { checkIn: "missed" }), {
    status: "needs_information", fields: ["announcedInAdvance"],
  });
  assert.deepEqual(assess({ ...refusal, announcedInAdvance: false }, { checkIn: "missed" }), {
    status: "ineligible", reason: "check_in_requirements_not_met",
  });
  assertEstimate(assess({ ...refusal, announcedInAdvance: true }, { checkIn: "missed" }), 250);
  assertEstimate(assess({ ...refusal, rerouting: { actualArrivalDelayMinutes: 120 } }), 250, 125);
});

test("a missed connection uses one reservation and the delay and distance at the final destination", () => {
  const connection = {
    ...delay, kind: "missed_connection", singleReservation: true, cause: "flight_disruption",
  } as const;
  const route = { destinationIata: "CDG" };
  assertEstimate(assess(connection, route), 400);
  assert.deepEqual(assess({ ...connection, singleReservation: false }, route), {
    status: "ineligible", reason: "connection_booked_separately",
  });
  assert.deepEqual(assess({ ...connection, cause: "passenger_or_security" }, route), {
    status: "ineligible", reason: "connection_missed_due_to_passenger_or_security",
  });
});

test("an extraordinary-circumstances defense is used only when established", () => {
  assert.deepEqual(assess({ ...delay, airlineDefense: undefined }), {
    status: "needs_information", fields: ["airlineDefense"],
  });
  assert.deepEqual(assess({ ...delay, airlineDefense: "disputed" }), {
    status: "needs_review", reason: "airline_defense_disputed",
  });
  assert.deepEqual(assess({ ...delay, airlineDefense: "established" }), {
    status: "ineligible", reason: "extraordinary_circumstances_established",
  });
  assertEstimate(assess(delay), 250);
});

test("asks for missing facts and flags flights outside the supported date or route rules", () => {
  assert.deepEqual(assess(delay, { departureDate: "2026-02-30" }), {
    status: "needs_information", fields: ["departureDate"],
  });
  assert.deepEqual(assess(delay, { destinationIata: "???" }), {
    status: "needs_information", fields: ["destinationIata"],
  });
  assert.deepEqual(assess({ ...delay, arrivalDelayMinutes: Number.NaN }), {
    status: "needs_information", fields: ["arrivalDelayMinutes"],
  });
  assert.deepEqual(assess(delay, { departureDate: "2027-10-23" }), {
    status: "needs_review", reason: "departure_date_outside_supported_period",
  });
  assert.deepEqual(assess(delay, { departureDate: "2020-12-31" }), {
    status: "needs_review", reason: "departure_date_outside_supported_period",
  });
  assert.deepEqual(assess(delay, { destinationIata: "GVA" }), {
    status: "needs_review", reason: "route_needs_manual_review",
  });
  assert.deepEqual(assess(delay, { passengerStatus: "non_public_fare" }), {
    status: "ineligible", reason: "non_public_fare",
  });
});
