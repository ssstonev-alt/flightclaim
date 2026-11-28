import { calculateGreatCircleDistance, type AirportIndex } from "./airports.mts";
import { isCalendarDate } from "./dates.mts";

type AirlineDefense = "not_established" | "established" | "disputed";

type ArrivalDelay = {
  // The passenger's actual arrival minus the original scheduled arrival at the final destination.
  arrivalDelayMinutes?: number;
  // Established means the airline has shown both an extraordinary cause and reasonable measures.
  airlineDefense?: AirlineDefense;
};

type Rerouting = {
  departureMinutesEarly?: number;
  offeredArrivalDelayMinutes?: number;
  // Null means the passenger did not arrive on the offered alternative.
  actualArrivalDelayMinutes?: number | null;
};

type Disruption =
  | ({ kind: "delay" } & ArrivalDelay)
  | ({
    kind: "missed_connection";
    singleReservation?: boolean;
    cause?: "flight_disruption" | "passenger_or_security";
  } & ArrivalDelay)
  | {
    kind: "cancellation";
    // Use zero when there was no advance notice. Null rerouting means no alternative was offered.
    noticeMinutes?: number;
    rerouting?: Rerouting | null;
    // True when the airline moved the original flight more than one hour earlier.
    flightBroughtForward?: boolean;
    airlineDefense?: AirlineDefense;
  }
  | {
    kind: "denied_boarding";
    reason?: "airline" | "volunteered" | "reasonable_grounds";
    announcedInAdvance?: boolean;
    rerouting?: Rerouting | null;
  };

export type FlightClaim = {
  // For a qualifying connection, use the first airport and the final destination.
  departureIata?: string;
  destinationIata?: string;
  departureDate?: string;
  passengerStatus?: "confirmed_public_or_loyalty" | "no_reservation" | "non_public_fare";
  checkIn?: "on_time" | "missed" | "transferred";
  // Use the operating carrier's licence, not the carrier shown on a codeshare ticket.
  operatingCarrier?: "eu_eea" | "swiss" | "other" | "mixed";
  // For inbound flights, whether the passenger received both equivalent benefits or compensation and assistance.
  equivalentThirdCountryPackage?: boolean;
  disruption: Disruption;
};

type Decision =
  | { status: "ineligible"; reason: string }
  | { status: "needs_information"; fields: string[] }
  | { status: "needs_review"; reason: string };

export type EligibilityResult = Decision | {
  status: "potentially_eligible";
  distanceKm: number;
  baseAmountEur: number;
  estimatedAmountEur: number;
};

// Article 3 and the EEA extension, including EU outermost regions with their own ISO codes.
// https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32004R0261
const coveredCountries = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE",
  "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE",
  "IS", "LI", "NO", "AX", "GF", "GP", "MF", "MQ", "RE", "YT",
]);

const crossBorderAirports = new Set(["BSL", "MLH", "EAP"]);
const reviewCountryCodes = new Set(["CH", "XK", "ZZ"]);
const minutesPerDay = 1440;

function ineligible(reason: string): Decision {
  return { status: "ineligible", reason };
}

function needsInformation(...fields: string[]): Decision {
  return { status: "needs_information", fields };
}

function needsReview(reason: string): Decision {
  return { status: "needs_review", reason };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function checkAirlineDefense(defense: AirlineDefense | undefined): Decision | undefined {
  if (defense === undefined) return needsInformation("airlineDefense");
  if (defense === "disputed") return needsReview("airline_defense_disputed");
  if (defense === "established") return ineligible("extraordinary_circumstances_established");
}

// Article 7 and Bossen (C-559/16). Distance thresholds use the unrounded result.
// https://eur-lex.europa.eu/legal-content/EN/SUM/?uri=CELEX:62016CJ0559_SUM
function compensationBand(distanceKm: number, withinCoveredArea: boolean) {
  if (distanceKm <= 1500) return { amount: 250, rerouteLimit: 120 };
  if (withinCoveredArea || distanceKm <= 3500) return { amount: 400, rerouteLimit: 180 };
  return { amount: 600, rerouteLimit: 240 };
}

function reroutedCompensation(rerouting: Rerouting | null | undefined, amount: number, limit: number) {
  if (rerouting === undefined) return needsInformation("rerouting");
  if (rerouting === null) return amount;
  if (rerouting.actualArrivalDelayMinutes === null) return needsReview("alternative_not_taken");
  if (!isFiniteNumber(rerouting.actualArrivalDelayMinutes)) {
    return needsInformation("rerouting.actualArrivalDelayMinutes");
  }
  return rerouting.actualArrivalDelayMinutes <= limit ? amount / 2 : amount;
}

// Article 5(1)(c). The permitted departure advance is inclusive and the arrival delay is strict.
function checkCancellationNotice(disruption: Extract<Disruption, { kind: "cancellation" }>) {
  const { noticeMinutes, rerouting } = disruption;
  if (!isFiniteNumber(noticeMinutes) || noticeMinutes < 0) return needsInformation("noticeMinutes");
  if (noticeMinutes >= 14 * minutesPerDay) return ineligible("cancellation_notice_or_rerouting");
  if (rerouting === undefined) return needsInformation("rerouting");
  if (rerouting === null) return;

  const { departureMinutesEarly, offeredArrivalDelayMinutes } = rerouting;
  const atLeastSevenDays = noticeMinutes >= 7 * minutesPerDay;
  const maxDepartureAdvance = atLeastSevenDays ? 120 : 60;
  const arrivalCutoff = atLeastSevenDays ? 240 : 120;
  if (isFiniteNumber(departureMinutesEarly) && departureMinutesEarly > maxDepartureAdvance) return;
  if (isFiniteNumber(offeredArrivalDelayMinutes) && offeredArrivalDelayMinutes >= arrivalCutoff) return;
  if (!isFiniteNumber(departureMinutesEarly)) return needsInformation("rerouting.departureMinutesEarly");
  if (!isFiniteNumber(offeredArrivalDelayMinutes)) return needsInformation("rerouting.offeredArrivalDelayMinutes");
  return ineligible("cancellation_notice_or_rerouting");
}

function assessDisruption(disruption: Disruption, band: ReturnType<typeof compensationBand>): Decision | number {
  if (disruption.kind === "cancellation") {
    const decision = checkCancellationNotice(disruption) ?? checkAirlineDefense(disruption.airlineDefense);
    if (decision) return decision;

    // Azurair (C-146/20 and joined cases) precludes a reduction for an eligible flight brought forward.
    // https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=CELEX:62020CJ0146
    if (disruption.flightBroughtForward) return band.amount;
    const amount = reroutedCompensation(disruption.rerouting, band.amount, band.rerouteLimit);
    const departureAdvance = disruption.rerouting?.departureMinutesEarly;
    if (amount === band.amount / 2 && isFiniteNumber(departureAdvance) && departureAdvance > 60
      && disruption.flightBroughtForward === undefined) {
      return needsInformation("flightBroughtForward");
    }
    return amount;
  }

  if (disruption.kind === "denied_boarding") {
    if (disruption.reason === undefined) return needsInformation("reason");
    if (disruption.reason === "volunteered") return ineligible("voluntarily_gave_up_seat");
    if (disruption.reason === "reasonable_grounds") return ineligible("reasonable_grounds_for_refusal");
    return reroutedCompensation(disruption.rerouting, band.amount, band.rerouteLimit);
  }

  if (disruption.kind === "missed_connection") {
    if (disruption.singleReservation === undefined) return needsInformation("singleReservation");
    if (!disruption.singleReservation) return ineligible("connection_booked_separately");
    if (disruption.cause === undefined) return needsInformation("cause");
    if (disruption.cause === "passenger_or_security") {
      return ineligible("connection_missed_due_to_passenger_or_security");
    }
  }

  // Folkerts (C-11/11) and the Commission guidelines, sections 4.4.5–4.4.6.
  // https://eur-lex.europa.eu/eli/C/2024/5687/oj/eng
  const delay = disruption.arrivalDelayMinutes;
  if (!isFiniteNumber(delay)) return needsInformation("arrivalDelayMinutes");
  if (delay < 180) return ineligible("arrival_delay_under_three_hours");

  return checkAirlineDefense(disruption.airlineDefense)
    ?? (band.amount === 600 && delay < 240 ? 300 : band.amount);
}

// This evaluates flat-rate compensation using reported facts. Time limits for filing vary by country.
export function assessEligibility(claim: FlightClaim, airports: AirportIndex): EligibilityResult {
  const { departureDate, disruption, passengerStatus } = claim;
  const departureCode = claim.departureIata?.trim().toUpperCase() ?? "";
  const destinationCode = claim.destinationIata?.trim().toUpperCase() ?? "";

  if (!isCalendarDate(departureDate)) return needsInformation("departureDate");
  // Avoid applying present jurisdiction to UK transition-era cases or applying these rules after the amendment.
  // https://eur-lex.europa.eu/eli/reg/2026/2202/oj/eng (Article 3)
  if (departureDate < "2021-01-01" || departureDate >= "2027-10-23") {
    return needsReview("departure_date_outside_supported_period");
  }

  if (crossBorderAirports.has(departureCode) || crossBorderAirports.has(destinationCode)) {
    return needsReview("route_needs_manual_review");
  }
  const departure = airports.get(departureCode);
  const destination = airports.get(destinationCode);
  if (departure === null || destination === null) return needsReview("ambiguous_airport_code");
  if (!departure) return needsInformation("departureIata");
  if (!destination || departureCode === destinationCode) return needsInformation("destinationIata");
  // Swiss enforcement does not automatically follow later EU judgments on delays.
  // https://www.bazl.admin.ch/en/questions-and-answers-pax-en
  if (reviewCountryCodes.has(departure.countryCode) || reviewCountryCodes.has(destination.countryCode)) {
    return needsReview("route_needs_manual_review");
  }

  const departureCovered = coveredCountries.has(departure.countryCode);
  const destinationCovered = coveredCountries.has(destination.countryCode);
  if (!departureCovered) {
    if (!destinationCovered || claim.operatingCarrier === "other") return ineligible("route_not_covered");
    if (!claim.operatingCarrier) return needsInformation("operatingCarrier");
    if (claim.operatingCarrier !== "eu_eea") return needsReview("operating_carrier_needs_manual_review");
    if (claim.equivalentThirdCountryPackage === undefined) return needsInformation("equivalentThirdCountryPackage");
    if (claim.equivalentThirdCountryPackage) return ineligible("equivalent_third_country_package");
  }

  if (!passengerStatus) return needsInformation("passengerStatus");
  if (passengerStatus !== "confirmed_public_or_loyalty") return ineligible(passengerStatus);
  // C-238/22 exempts preannounced involuntary denial from the usual appearance requirement.
  // https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:62022CJ0238
  const advanceRefusal = disruption.kind === "denied_boarding" && disruption.announcedInAdvance === true;
  if (disruption.kind !== "cancellation" && !advanceRefusal) {
    if (!claim.checkIn) return needsInformation("checkIn");
    if (claim.checkIn === "missed") {
      if (disruption.kind === "denied_boarding" && disruption.announcedInAdvance === undefined) {
        return needsInformation("announcedInAdvance");
      }
      return ineligible("check_in_requirements_not_met");
    }
  }

  const distanceKm = calculateGreatCircleDistance(departure, destination);
  const band = compensationBand(distanceKm, departureCovered && destinationCovered);
  const result = assessDisruption(disruption, band);
  if (typeof result !== "number") return result;

  return { status: "potentially_eligible", distanceKm, baseAmountEur: band.amount, estimatedAmountEur: result };
}
