"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { bookingFields, extractBookingLocally, maxBookingLength, type BookingDetails, type BookingExtraction } from "../lib/booking.mts";
import type { CircumstanceAssessment } from "../lib/circumstances.mts";
import type { ClaimApiResponse } from "../lib/claim-api.mts";
import { createClaimLetter } from "../lib/claim-letter.mts";
import { AirportField } from "./airport-field";
import { ClaimPackagePreview } from "./claim-package";
import { DisruptionFields, Field, fieldClass, readAnswers } from "./disruption-fields";

type Booking = Record<keyof BookingDetails, string>;
type Assessment = Extract<ClaimApiResponse, { stage: "assessment" }>;

const blankBooking: Booking = { departureIata: "", destinationIata: "", departureDate: "", flightNumber: "", airline: "", passengerName: "" };
const airportLookup = <a href="https://www.iata.org/codes/index" target="_blank" rel="noreferrer"
  className="font-medium text-sky-800 underline underline-offset-2">Look up an airport code</a>;
const bookingHelp: Record<keyof Booking, ReactNode> = {
  departureIata: <>Search for the city or airport you flew from, or enter its three-letter code, such as SOF for Sofia. You can find the code beside From on your booking or boarding pass. Use the first departure for a connection booked together. {airportLookup}</>,
  destinationIata: <>Search for the city or airport where the journey was scheduled to end, or enter its three-letter code, such as ATH for Athens. Look beside To on your booking. For a connection booked together, use the last airport. {airportLookup}</>,
  departureDate: "Use the original date listed for departure in your booking, even if the flight left on a different day.",
  flightNumber: "Look for Flight on your booking or boarding pass. Use the airline letters or digits followed by the flight number, such as FB412.",
  airline: "Look for Operated by on your booking or boarding pass. Use the airline shown there if another airline sold you the ticket.",
  passengerName: "Enter the passenger’s full name as it appears on the booking. The name stays in this tab when you check compensation.",
};
const fieldNames: Record<string, string> = {
  departureIata: "departure airport", destinationIata: "final airport", departureDate: "flight date",
  flightNumber: "flight number", airline: "operating airline", passengerName: "passenger name", passengerStatus: "reservation type",
  checkIn: "check-in status", operatingCarrier: "where the airline is licensed", equivalentThirdCountryPackage: "previous compensation and assistance",
  noticeMinutes: "advance notice in minutes", rerouting: "whether an alternative was offered", airlineDefense: "what the airline has shown about the cause",
  "rerouting.departureMinutesEarly": "the offered departure time difference", "rerouting.offeredArrivalDelayMinutes": "the offered arrival time difference",
  "rerouting.actualArrivalDelayMinutes": "the actual arrival time difference", flightBroughtForward: "whether the original flight moved earlier",
  arrivalDelayMinutes: "minutes late at the final destination", singleReservation: "whether the connection was on one reservation",
  cause: "why you missed the connection", reason: "the reason for the boarding refusal", announcedInAdvance: "whether the airline notified you before check-in",
};

const explanations: Record<string, string> = {
  arrival_delay_under_three_hours: "The reported arrival delay is below three hours. This check covers fixed compensation under EC 261.",
  route_not_covered: "This route and operating airline fall outside the EC 261 rules covered here. Other rules may apply.",
  equivalent_third_country_package: "You reported already receiving equivalent compensation or benefits and assistance under other rules.",
  cancellation_notice_or_rerouting: "The notice and alternative journey you reported meet a cancellation exception.",
  voluntarily_gave_up_seat: "You reported volunteering to give up your seat. Any offer you accepted is separate from this check.",
  reasonable_grounds_for_refusal: "You reported a reason that can justify a refusal, such as missing travel documents.",
  check_in_requirements_not_met: "The details you entered indicate that check-in or boarding requirements were missed.",
  connection_booked_separately: "Separate bookings don’t qualify as one connecting journey. You can check the disrupted flight on its own.",
  connection_missed_due_to_passenger_or_security: "Your answers indicate that the connection was missed for reasons outside the preceding flight disruption.",
  extraordinary_circumstances_established: "You indicated that the airline showed an extraordinary cause and why reasonable measures could not avoid the disruption.",
  no_reservation: "A confirmed booking is normally required for this compensation check.",
  non_public_fare: "Staff fares and other fares unavailable to the public fall outside this compensation check.",
  departure_date_outside_supported_period: "The flight date falls outside the rules covered by this checker.",
  route_needs_manual_review: "This route involves a jurisdiction that needs a separate check.",
  operating_carrier_needs_manual_review: "The airline arrangement needs a separate check.",
  ambiguous_airport_code: "The airport dataset lists more than one airport with the same code. Confirm the exact airport before making a claim.",
  alternative_not_taken: "The alternative journey was not taken. Its effect on compensation needs a separate check.",
  airline_defense_disputed: "The cause or the airline’s response is unclear. Ask the airline for its evidence before deciding whether the exception applies.",
};

const primary = "rounded-lg bg-sky-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-800 disabled:opacity-50";
const secondary = "rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-800 disabled:opacity-50";

function labels(fields: string[]) {
  return fields.map((name) => fieldNames[name] ?? name).join(", ");
}

async function send(body: object): Promise<ClaimApiResponse> {
  const response = await fetch("/api/flightclaim", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  return await response.json() as ClaimApiResponse;
}

export default function FlightChecker({ aiAvailable, packagePreview }: { aiAvailable: boolean; packagePreview: boolean }) {
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [booking, setBooking] = useState<Booking>(blankBooking);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [email, setEmail] = useState("");
  const [explanation, setExplanation] = useState("");
  const [circumstances, setCircumstances] = useState<CircumstanceAssessment>();
  const [assessment, setAssessment] = useState<Assessment>();
  const [message, setMessage] = useState("");
  const [sampleMode, setSampleMode] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const initial = useRef(true);

  useEffect(() => {
    if (!initial.current) heading.current?.focus();
    initial.current = false;
  }, [step]);

  function goTo(next: number) {
    setMessage("");
    setStep(next);
  }

  function applyBookingDetails({ details, missingFields, needsSelection }: BookingExtraction, keepManualFields = false) {
    if (needsSelection) {
      setMessage("Enter the details for one journey and one passenger below, or paste a shorter excerpt.");
      return;
    }
    if (missingFields.length === bookingFields.length) {
      setMessage("We couldn’t find flight details in this excerpt. You can enter them below.");
      return;
    }
    setBooking((previous) => {
      const updated = { ...(keepManualFields ? previous : blankBooking) };
      for (const field of bookingFields) {
        const extracted = details[field];
        if (extracted !== null) updated[field] = extracted;
      }
      return updated;
    });
    setEmail("");
    setMessage(missingFields.length ? `Review the filled details and enter or confirm the ${labels(missingFields)} below.`
      : "Review the extracted details before continuing.");
  }

  async function sendAction(body: object) {
    setBusy(true);
    setMessage("");
    try {
      const response = await send(body);
      if (response.stage === "error") {
        setMessage(response.message);
        return;
      }
      if (response.stage === "booking") {
        applyBookingDetails(response.result);
      } else if (response.stage === "circumstances") {
        setCircumstances(response.result);
      } else if (response.stage === "assessment") {
        setAssessment(response);
        goTo(3);
      }
    } catch {
      setMessage("The request could not be completed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step === 1) {
      goTo(2);
      return;
    }
    const { departureIata, destinationIata, departureDate } = booking;
    void sendAction({ action: "assess",
      claim: { departureIata, destinationIata, departureDate, ...readAnswers(answers) } });
  }

  function checkAnother() {
    setBooking(blankBooking);
    setSampleMode(false);
    setAnswers({});
    setAssessment(undefined);
    setCircumstances(undefined);
    setExplanation("");
    setEmail("");
    goTo(1);
  }

  function loadSample() {
    setSampleMode(true);
    setEmail("");
    setExplanation("");
    setCircumstances(undefined);
    setBooking({ departureIata: "SOF", destinationIata: "ATH", departureDate: "2026-10-10",
      flightNumber: "EA412", airline: "Example Air", passengerName: "Alex Example" });
    setAnswers({ kind: "delay", passengerStatus: "confirmed_public_or_loyalty", checkIn: "on_time",
      arrivalDelayMinutes: "190", airlineDefense: "not_established" });
    goTo(2);
  }

  function field(name: keyof Booking, label: string, attributes: { type?: string; required?: boolean; maxLength?: number } = {}) {
    return <Field label={label} help={bookingHelp[name]}>
      {(controlProps) => <input {...controlProps} className={fieldClass} name={name} value={booking[name]} {...attributes}
        onChange={(event) => setBooking((previous) => ({ ...previous, [name]: event.target.value }))} />}
    </Field>;
  }

  const result = assessment?.result;
  const draft = step === 3 && assessment?.claim ? createClaimLetter(assessment.claim, assessment.result, booking) : null;
  const letter = draft && "letter" in draft ? draft.letter : undefined;
  const missingLetterFields = draft && "missingFields" in draft ? draft.missingFields : undefined;

  return <section aria-labelledby="current-step" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
    <ol aria-label="Progress" className="mb-7 flex flex-wrap gap-x-4 gap-y-2 border-b border-slate-200 pb-4 text-sm">
      {["Booking", "Disruption", "Estimate"].map((label, index) => <li key={label}
        aria-current={step === index + 1 ? "step" : undefined}
        className={step === index + 1 ? "font-semibold text-sky-800" : "text-slate-600"}>{label}</li>)}
    </ol>
    <h2 id="current-step" ref={heading} tabIndex={-1} className="mb-4 text-xl font-semibold tracking-tight outline-none">
      {step === 1 ? "Flight details" : step === 2 ? "What happened on your trip?" : "Your compensation estimate"}
    </h2>
    {sampleMode && <p className="mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">You’re viewing an example with fictional flight details.</p>}
    {step < 3 && <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid gap-5">
        {step === 1 && <>
          <details className="rounded-lg border border-slate-200 px-4 py-3">
            <summary className="cursor-pointer font-medium">Fill from a booking email</summary>
            <div className="mt-3 grid gap-3">
              <p className="text-sm text-slate-600">Paste the section for one journey and one passenger. When you choose Fill flight details, the excerpt stays in this tab. Review the filled details before continuing.</p>
              <Field label="Booking excerpt">
                {(controlProps) => <textarea {...controlProps} className={fieldClass} rows={5} maxLength={maxBookingLength}
                  value={email} onChange={(event) => setEmail(event.target.value)} />}
              </Field>
              <button type="button" className={`${secondary} justify-self-start`} disabled={!email.trim()}
                onClick={() => applyBookingDetails(extractBookingLocally(email), true)}>Fill flight details</button>
              {aiAvailable && <div className="grid gap-2 border-t border-slate-200 pt-3">
                <p className="text-sm text-slate-600">The AI option sends the excerpt to the AI provider. Remove booking references, payment details, and contact information before using it.</p>
                <button type="button" className={`${secondary} justify-self-start`} disabled={!email.trim()}
                  onClick={() => void sendAction({ action: "booking", text: email })}>Extract with AI</button>
              </div>}
            </div>
          </details>
          <p className="text-sm text-slate-600">For a connection booked together, enter the first departure and your final destination.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <AirportField name="departureIata" label="Departure airport" value={booking.departureIata} help={bookingHelp.departureIata}
              onChange={(departureIata) => setBooking((previous) => ({ ...previous, departureIata }))} />
            <AirportField name="destinationIata" label="Final airport" value={booking.destinationIata} help={bookingHelp.destinationIata}
              onChange={(destinationIata) => setBooking((previous) => ({ ...previous, destinationIata }))} />
            {field("departureDate", "Scheduled departure date", { type: "date", required: true })}
            {field("flightNumber", "Flight number (for the letter)", { maxLength: 12 })}
            {field("airline", "Operating airline (for the letter)", { maxLength: 100 })}
            {field("passengerName", "Passenger name (for the letter)", { maxLength: 100 })}
          </div>
          <p className="text-sm text-slate-600">For older flights, check the court filing deadline that applies to your case. Deadlines vary by country.</p>
        </>}
        {step === 2 && <>
          <DisruptionFields values={answers} setValue={(name, value) => setAnswers((current) => ({ ...current, [name]: value }))} />
          <p className="text-sm text-slate-600">The compensation check sends your route, departure date and disruption answers to calculate an estimate. The details used only for the letter stay in this tab.</p>
          {aiAvailable && answers.kind !== "denied_boarding" && <details className="rounded-lg border border-slate-200 px-4 py-3">
            <summary className="cursor-pointer font-medium">Get help interpreting the airline’s explanation</summary>
            <div className="mt-3 grid gap-3">
              <p className="text-sm text-slate-600">Share only the reason, without passenger names or booking references. The AI provider will receive the text.</p>
              <Field label="Airline’s explanation">
                {(controlProps) => <textarea {...controlProps} className={fieldClass} rows={3} maxLength={2000} value={explanation}
                  onChange={(event) => { setExplanation(event.target.value); setCircumstances(undefined); }} />}
              </Field>
              <button type="button" className={`${secondary} justify-self-start`} disabled={!explanation.trim()}
                onClick={() => void sendAction({ action: "circumstances", text: explanation })}>Review explanation</button>
              {circumstances && <p role="status" className="text-sm text-slate-700">{circumstances.explanation} Classification confidence: {circumstances.confidence}.</p>}
            </div>
          </details>}
        </>}
        <div className="flex flex-wrap gap-3">
          {step === 2 && <button type="button" className={secondary} onClick={() => goTo(1)}>Back to flight details</button>}
          <button type="submit" className={primary}>{busy ? "Working…" : step === 1 ? "Continue" : "Check compensation"}</button>
          {step === 1 && <button type="button" className={secondary} onClick={loadSample}>Try a sample</button>}
        </div>
      </fieldset>
    </form>}
    {step === 3 && result && <div className="grid gap-5">
      {result.status === "potentially_eligible" ? <>
        <div className="rounded-xl border border-sky-200 bg-sky-50 p-5">
          <p className="text-sm font-medium text-sky-900">Estimated compensation</p>
          <p className="mt-1 text-4xl font-semibold tracking-tight text-slate-950">€{result.estimatedAmountEur}</p>
          <p className="mt-2 text-sm text-slate-700">The facts you entered may qualify. The route is about {Math.round(result.distanceKm).toLocaleString("en-GB")} km.
            {result.baseAmountEur !== result.estimatedAmountEur && ` The airline may reduce the €${result.baseAmountEur} amount based on arrival time.`}</p>
        </div>
        {missingLetterFields && <p className="text-sm text-slate-700">Add the {labels(missingLetterFields)} to create a letter.</p>}
        {packagePreview && letter && assessment?.claim && <ClaimPackagePreview details={{
          claim: assessment.claim, letter, estimatedAmountEur: result.estimatedAmountEur, example: sampleMode,
        }} />}
      </> : result.status === "needs_information" ? <p className="text-slate-700">Please provide the {labels(result.fields)} to complete the check.</p>
        : <div className="rounded-xl bg-slate-100 p-5">
          <p className="font-semibold">{result.status === "ineligible" ? "Unlikely to qualify under the rules checked" : "This case needs a closer look"}</p>
          <p className="mt-2 text-sm text-slate-700">{explanations[result.reason] ?? "Review the details with the airline or the relevant passenger rights authority."}</p>
        </div>}
      {letter && <details className="rounded-lg border border-slate-200 px-4 py-3">
        <summary className="cursor-pointer font-medium">Draft claim letter</summary>
        <div className="mt-3 grid gap-3">
          <p className="text-sm text-slate-600">Review the details and attach any supporting documents before sending the letter to your airline.</p>
          <Field label="Letter text">
            {(controlProps) => <textarea {...controlProps} readOnly className={`${fieldClass} min-h-52`} rows={8}
              value={`Subject: ${letter.subject}\n\n${letter.body}`} />}
          </Field>
          <button type="button" className={`${secondary} justify-self-start`}
            onClick={() => void navigator.clipboard.writeText(`Subject: ${letter.subject}\n\n${letter.body}`)
              .then(() => setMessage("Letter copied.")).catch(() => setMessage("Select the letter text to copy it."))}>Copy letter</button>
          <p className="text-sm font-medium">Documents to attach</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{letter.attachments.map((item) => <li key={item}>{item}</li>)}</ul>
          {letter.claimsPage
            ? <a href={letter.claimsPage} target="_blank" rel="noreferrer" className="w-fit text-sm font-medium text-sky-800 underline underline-offset-2">Open the airline’s official claims page</a>
            : <p className="text-sm text-slate-600">Submit the letter through the operating airline’s official passenger claims channel.</p>}
          <details>
            <summary className="cursor-pointer text-sm font-medium">Follow-up letter</summary>
            <div className="mt-3 grid gap-2">
              <p className="text-sm text-slate-600">Fill in the date and any claim reference before sending.</p>
              <Field label="Follow-up text">
                {(controlProps) => <textarea {...controlProps} readOnly className={fieldClass} rows={6} value={letter.followUp} />}
              </Field>
            </div>
          </details>
        </div>
      </details>}
      <div className="flex flex-wrap gap-3">
        <button type="button" className={secondary} onClick={() => goTo(2)}>Edit disruption</button>
        <button type="button" className={secondary} onClick={() => goTo(1)}>Edit flight details</button>
        <button type="button" className={primary} onClick={checkAnother}>Check another flight</button>
      </div>
    </div>}
    <p role="status" className={message ? "mt-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-800" : "sr-only"}>{message}</p>
  </section>;
}
