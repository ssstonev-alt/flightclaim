import type { EligibilityResult, FlightClaim } from "./eligibility.mts";
import { findAirlineClaimsPage } from "./airline-claims.mts";

export type ClaimContact = { passengerName?: string; flightNumber?: string; airline?: string };

export type ClaimLetter = { subject: string; body: string; attachments: string[]; followUp: string; claimsPage?: string };

const references = {
  delay: "Article 7 of Regulation (EC) No 261/2004, as interpreted in Sturgeon and Others (C-402/07 and C-432/07)",
  missed_connection: "Article 7 of Regulation (EC) No 261/2004, as interpreted in Folkerts (C-11/11)",
  cancellation: "Articles 5(1)(c) and 7 of Regulation (EC) No 261/2004",
  denied_boarding: "Articles 4(3) and 7 of Regulation (EC) No 261/2004",
};

function singleLine(value: string | undefined, maxLength: number): string | undefined {
  if (!value || /[\u0000-\u001f\u007f]/.test(value)) return;
  const text = value.trim();
  return text && text.length <= maxLength ? text : undefined;
}

export function createClaimLetter(
  claim: FlightClaim,
  assessment: EligibilityResult,
  contact: ClaimContact,
): { letter: ClaimLetter } | { missingFields: string[] } | null {
  if (assessment.status !== "potentially_eligible") return null;
  const passengerName = singleLine(contact.passengerName, 100);
  const flightNumber = singleLine(contact.flightNumber, 12)?.toUpperCase();
  const airline = singleLine(contact.airline, 100);
  const missingFields: string[] = [];
  if (!passengerName) missingFields.push("passengerName");
  if (!flightNumber || !/^(?:[A-Z0-9]{2}|[A-Z]{3})\s?\d{1,4}[A-Z]?$/.test(flightNumber)) {
    missingFields.push("flightNumber");
  }
  if (!airline) missingFields.push("airline");
  if (!claim.departureIata || !claim.destinationIata || !claim.departureDate) return null;
  if (!passengerName || !flightNumber || !airline || missingFields.length) return { missingFields };

  const { disruption } = claim;
  const route = `${claim.departureIata.trim().toUpperCase()} to ${claim.destinationIata.trim().toUpperCase()}`;
  const arrivals = disruption.kind === "delay" || disruption.kind === "missed_connection";
  const description = arrivals
    ? `I reached my final destination ${disruption.arrivalDelayMinutes} minutes after the scheduled arrival.`
    : disruption.kind === "cancellation"
      ? disruption.flightBroughtForward
        ? "The original departure was moved forward by more than one hour."
        : "The flight was cancelled."
      : "I was denied boarding involuntarily.";
  const subject = `Compensation request for flight ${flightNumber} on ${claim.departureDate}`;
  const paragraphs = [
    `Dear ${airline} Passenger Claims Team,`,
    `I am writing about flight ${flightNumber} on ${claim.departureDate}, for my journey from ${route}. I was a passenger on the booking. ${description}`,
    `Based on these circumstances, I request EUR ${assessment.estimatedAmountEur} in compensation under ${references[disruption.kind]}.`,
    disruption.kind === "denied_boarding"
      ? "If you decline this request, please explain the basis for the refusal and provide the relevant supporting details."
      : "If you rely on extraordinary circumstances under Article 5(3), please explain the cause, how it affected my flight, and the reasonable measures taken to avoid the disruption.",
    "Please confirm receipt and let me know how you intend to resolve this request.",
    `Yours faithfully,\n${passengerName}`,
  ];
  const followUp = [
    `Dear ${airline} Passenger Claims Team,`,
    `I am following up on my compensation request for flight ${flightNumber} on ${claim.departureDate}. My original request was submitted on [date] and my claim reference is [reference, if available].`,
    `Please confirm the status of my request for EUR ${assessment.estimatedAmountEur} and provide your response in writing. If you have proposed a voucher, I wish to receive payment by an available monetary method under Article 7(3) of Regulation (EC) No 261/2004. I do not agree to settle by voucher.`,
    `Yours faithfully,\n${passengerName}`,
  ].join("\n\n");

  return { letter: { subject, body: paragraphs.join("\n\n"), followUp, claimsPage: findAirlineClaimsPage(airline), attachments: [
    "Booking confirmation and boarding pass, if available",
    "Airline messages about the disruption or alternative flight",
    "Evidence of arrival time or denied boarding, if available",
  ] } };
}
