import { maxAirportQueryLength, searchAirports, type AirportIndex, type AirportSuggestion } from "./airports.mts";
import { maxBookingLength, parseBookingEmail, type BookingExtraction } from "./booking.mts";
import { assessCircumstances, maxExplanationLength, type CircumstanceAssessment } from "./circumstances.mts";
import { createClaimLetter, type ClaimLetter } from "./claim-letter.mts";
import { assessEligibility, type EligibilityResult, type FlightClaim } from "./eligibility.mts";
import { isRecord, type GenerateStructured } from "./model.mts";

export type ClaimApiResponse =
  | { stage: "airport_search"; airports: AirportSuggestion[] }
  | { stage: "booking"; result: BookingExtraction }
  | { stage: "circumstances"; result: CircumstanceAssessment }
  | { stage: "assessment"; result: EligibilityResult; claim?: FlightClaim; letter?: ClaimLetter; missingLetterFields?: string[] }
  | { stage: "error"; message: string };

type Services = { generate?: GenerateStructured; airports: () => AirportIndex };
type Result = { status: number; body: ClaimApiResponse };

class InvalidInput extends Error {}

function stringField(input: Record<string, unknown>, key: string, maxLength: number) {
  const value = input[key];
  if (value === undefined) return;
  if (typeof value !== "string" || value.length > maxLength) throw new InvalidInput();
  return value.trim() || undefined;
}

function enumField<T extends string>(input: Record<string, unknown>, key: string, values: readonly T[]) {
  const value = input[key];
  if (value === undefined) return;
  const match = values.find((option) => option === value);
  if (match === undefined) throw new InvalidInput();
  return match;
}

function numberField(input: Record<string, unknown>, key: string) {
  const value = input[key];
  if (value === undefined) return;
  if (typeof value !== "number" || !Number.isFinite(value)) throw new InvalidInput();
  return value;
}

function booleanField(input: Record<string, unknown>, key: string) {
  const value = input[key];
  if (value === undefined) return;
  if (typeof value !== "boolean") throw new InvalidInput();
  return value;
}

function readRerouting(input: unknown) {
  if (input === null || input === undefined) return input;
  if (!isRecord(input)) throw new InvalidInput();
  return {
    departureMinutesEarly: numberField(input, "departureMinutesEarly"),
    offeredArrivalDelayMinutes: numberField(input, "offeredArrivalDelayMinutes"),
    actualArrivalDelayMinutes: input.actualArrivalDelayMinutes === null
      ? null : numberField(input, "actualArrivalDelayMinutes"),
  };
}

function readDisruption(input: unknown): FlightClaim["disruption"] {
  if (!isRecord(input)) throw new InvalidInput();
  if (input.kind === "denied_boarding") {
    return { kind: input.kind, reason: enumField(input, "reason", ["airline", "volunteered", "reasonable_grounds"]),
      announcedInAdvance: booleanField(input, "announcedInAdvance"), rerouting: readRerouting(input.rerouting) };
  }

  const airlineDefense = enumField(input, "airlineDefense", ["not_established", "established", "disputed"]);
  if (input.kind === "cancellation") {
    return { kind: input.kind, noticeMinutes: numberField(input, "noticeMinutes"),
      flightBroughtForward: booleanField(input, "flightBroughtForward"),
      rerouting: readRerouting(input.rerouting), airlineDefense };
  }

  const arrivalDelayMinutes = numberField(input, "arrivalDelayMinutes");
  if (input.kind === "delay") return { kind: input.kind, arrivalDelayMinutes, airlineDefense };
  if (input.kind === "missed_connection") {
    return { kind: input.kind, arrivalDelayMinutes, airlineDefense,
      singleReservation: booleanField(input, "singleReservation"),
      cause: enumField(input, "cause", ["flight_disruption", "passenger_or_security"]) };
  }
  throw new InvalidInput();
}

function readClaim(input: unknown): FlightClaim {
  if (!isRecord(input)) throw new InvalidInput();
  return {
    departureIata: stringField(input, "departureIata", 3),
    destinationIata: stringField(input, "destinationIata", 3),
    departureDate: stringField(input, "departureDate", 10),
    passengerStatus: enumField(input, "passengerStatus", ["confirmed_public_or_loyalty", "no_reservation", "non_public_fare"]),
    checkIn: enumField(input, "checkIn", ["on_time", "missed", "transferred"]),
    operatingCarrier: enumField(input, "operatingCarrier", ["eu_eea", "swiss", "other", "mixed"]),
    equivalentThirdCountryPackage: booleanField(input, "equivalentThirdCountryPackage"),
    disruption: readDisruption(input.disruption),
  };
}

function fail(status: number, message: string): Result {
  return { status, body: { stage: "error", message } };
}

export async function handleClaimRequest(input: unknown, services: Services): Promise<Result> {
  if (!isRecord(input)) return fail(400, "Submit the flight details and try again.");
  try {
    if (input.action === "search_airports") {
      const query = stringField(input, "query", maxAirportQueryLength);
      if (!query) throw new InvalidInput();
      return { status: 200, body: { stage: "airport_search", airports: searchAirports(services.airports(), query) } };
    }
    if (input.action === "booking" || input.action === "circumstances") {
      const booking = input.action === "booking";
      const text = stringField(input, "text", booking ? maxBookingLength : maxExplanationLength);
      if (!text) throw new InvalidInput();
      if (!services.generate) return fail(503, "AI assistance is unavailable. You can enter the flight details manually.");
      if (booking) {
        return { status: 200, body: { stage: "booking", result: await parseBookingEmail(text, services.generate) } };
      }
      return { status: 200, body: { stage: "circumstances", result: await assessCircumstances(text, services.generate) } };
    }

    if (input.action === "assess") {
      const claim = readClaim(input.claim);
      const contact = input.contact;
      if (contact !== undefined && !isRecord(contact)) throw new InvalidInput();
      const result = assessEligibility(claim, services.airports());
      if (contact === undefined) return { status: 200, body: { stage: "assessment", result, claim } };
      const draft = createClaimLetter(claim, result, {
        passengerName: stringField(contact, "passengerName", 100),
        flightNumber: stringField(contact, "flightNumber", 12),
        airline: stringField(contact, "airline", 100),
      });
      return { status: 200, body: { stage: "assessment", result,
        letter: draft && "letter" in draft ? draft.letter : undefined,
        missingLetterFields: draft && "missingFields" in draft ? draft.missingFields : undefined } };
    }
    throw new InvalidInput();
  } catch (error) {
    if (error instanceof InvalidInput) return fail(400, "Check the submitted details and try again.");
    if (input.action === "booking" || input.action === "circumstances") {
      return fail(502, "AI assistance could not complete this request. You can continue manually.");
    }
    return fail(500, "The flight check is temporarily unavailable. Try again shortly.");
  }
}
