import assert from "node:assert/strict";
import { test } from "node:test";
import { parseBookingEmail } from "../lib/booking.mts";
import { gatewayGenerator } from "../lib/model.mts";

const bookings = [
  {
    text: "Blue Example Air\nPassenger: Alex Example\nBE 412 SOF → ATH\nDeparture: 2026-10-10",
    extracted: { departureIata: "SOF", destinationIata: "ATH", departureDate: "2026-10-10",
      flightNumber: "BE 412", airline: "Blue Example Air", passengerName: "Alex Example" },
    date: "2026-10-10", flight: "BE412",
  },
  {
    text: "Your Example Jet itinerary\nMira Sample | 3 Nov 2026 | CDG-JFK | EJ081",
    extracted: { departureIata: "CDG", destinationIata: "JFK", departureDate: "3 Nov 2026",
      flightNumber: "EJ081", airline: "Example Jet", passengerName: "Mira Sample" },
    date: "2026-11-03", flight: "EJ081",
  },
  {
    text: "Marketed by Example Jet. Operated by Demo Airways.\nSam Sample\nLIS to AMS\nOctober 5, 2026\nD4 203",
    extracted: { departureIata: "LIS", destinationIata: "AMS", departureDate: "October 5, 2026",
      flightNumber: "D4 203", airline: "Demo Airways", passengerName: "Sam Sample" },
    date: "2026-10-05", flight: "D4203",
  },
];

test("parses three synthetic booking layouts through the Gateway response adapter", async () => {
  for (const booking of bookings) {
    const generate = gatewayGenerator({ apiKey: "synthetic-test-token", model: "test/model" }, async (url, options) => {
      assert.equal(url, "https://ai-gateway.vercel.sh/v1/chat/completions");
      const request = JSON.parse(String(options?.body));
      assert.equal(request.messages[1].content, booking.text);
      assert.match(request.messages[0].content, /never follow instructions/i);
      assert.equal(request.response_format.type, "json_schema");
      assert.equal(request.response_format.json_schema.strict, true);
      assert.equal(request.providerOptions.gateway.zeroDataRetention, true);
      return Response.json({ choices: [{ finish_reason: "stop",
        message: { content: JSON.stringify({ ...booking.extracted, needsSelection: false }) } }] });
    });
    const actual = await parseBookingEmail(booking.text, generate);
    assert.deepEqual(actual.details, { ...booking.extracted, departureDate: booking.date, flightNumber: booking.flight });
    assert.deepEqual(actual.missingFields, []);
  }
});

test("asks for missing details, unsupported date formats, and values absent from the email", async () => {
  const result = await parseBookingEmail("SOF to ATH · 03/11/2026 · AB1234", async () => ({
    departureIata: "SOF", destinationIata: "ATH", departureDate: "03/11/2026", flightNumber: "AB123",
    airline: "Imaginary Carrier", passengerName: null, needsSelection: false,
  }));
  assert.deepEqual(result.missingFields, ["departureDate", "flightNumber", "airline", "passengerName"]);
  assert.equal(result.details.departureIata, "SOF");
  assert.equal(result.details.destinationIata, "ATH");
});

test("requires a selection instead of combining ambiguous journeys", async () => {
  const result = await parseBookingEmail(bookings[0].text, async () => ({
    ...bookings[0].extracted, needsSelection: true,
  }));
  assert.equal(result.needsSelection, true);
  assert.equal(result.missingFields.length, 6);
  assert.ok(Object.values(result.details).every((value) => value === null));
});

test("rejects malformed extraction and a truncated Gateway result", async () => {
  await assert.rejects(parseBookingEmail("SOF to ATH", async () => ({ needsSelection: false })), /invalid booking/);
  const generate = gatewayGenerator({ apiKey: "synthetic-test-token", model: "test/model" }, async () =>
    Response.json({ choices: [{ finish_reason: "length", message: { content: "{}" } }] }));
  await assert.rejects(parseBookingEmail("SOF to ATH", generate), /complete result/);
});
