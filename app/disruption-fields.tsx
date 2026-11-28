import { useId, useState, type ReactNode } from "react";

export const fieldClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-sky-700 focus:outline-2 focus:outline-sky-700";

type FieldControlProps = { id: string; "aria-describedby"?: string };

export function Field({ label, help, children }: {
  label: string;
  help?: ReactNode;
  children: (props: FieldControlProps) => ReactNode;
}) {
  const id = useId();
  const helpId = `${id}-help`;
  const [helpOpen, setHelpOpen] = useState(false);

  return <div className="grid content-start gap-1.5">
    <div className="flex items-center gap-1 text-sm font-medium text-slate-800">
      <label htmlFor={id}>{label}</label>
      {help && <button type="button" aria-label={`Help for ${label}`} aria-expanded={helpOpen} aria-controls={helpId}
        className="grid size-8 shrink-0 place-items-center rounded-full text-sky-900 hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-sky-800"
        onClick={() => setHelpOpen((open) => !open)}>
        <span aria-hidden="true" className="grid size-5 place-items-center rounded-full border border-sky-700 text-xs font-semibold">?</span>
      </button>}
    </div>
    {help && <p id={helpId} hidden={!helpOpen} className="rounded-md bg-sky-50 px-3 py-2 text-sm text-slate-800">{help}</p>}
    {children({ id, "aria-describedby": helpOpen ? helpId : undefined })}
  </div>;
}

type Answers = Record<string, string>;

export function readAnswers(values: Answers) {
  const text = (name: string) => values[name] || undefined;
  const yesNo = (name: string) => text(name) === undefined ? undefined : text(name) === "yes";
  const minutes = (name: string) => text(name) === undefined ? undefined : Number(text(name));
  const kind = text("kind") ?? "delay";
  const rerouting = values.rerouting === "no" ? null : values.rerouting === "yes" ? {
    departureMinutesEarly: minutes("departureMinutesEarly"),
    offeredArrivalDelayMinutes: minutes("offeredArrivalDelayMinutes"),
    actualArrivalDelayMinutes: values.alternativeTaken === "no" ? null : minutes("actualArrivalDelayMinutes"),
  } : undefined;
  const airlineDefense = text("airlineDefense");
  const common = { passengerStatus: text("passengerStatus"), checkIn: text("checkIn"),
    operatingCarrier: text("operatingCarrier"), equivalentThirdCountryPackage: yesNo("equivalentThirdCountryPackage") };
  switch (kind) {
    case "cancellation":
      return { ...common, disruption: { kind, airlineDefense, rerouting, noticeMinutes: minutes("noticeMinutes"),
        flightBroughtForward: yesNo("flightBroughtForward") } };
    case "denied_boarding":
      return { ...common, disruption: { kind, rerouting, reason: text("reason"), announcedInAdvance: yesNo("announcedInAdvance") } };
    case "missed_connection":
      return { ...common, disruption: { kind, airlineDefense, arrivalDelayMinutes: minutes("arrivalDelayMinutes"),
        singleReservation: yesNo("singleReservation"), cause: text("cause") } };
    default:
      return { ...common, disruption: { kind, airlineDefense, arrivalDelayMinutes: minutes("arrivalDelayMinutes") } };
  }
}

const yesNoOptions = [["yes", "Yes"], ["no", "No"]];

const disruptionHelp: Record<string, string> = {
  kind: "Choose what happened on this booking. If an earlier flight made you miss a connecting flight, choose Missed a connection.",
  passengerStatus: "Check your booking confirmation. A confirmed ticket paid for with miles or points counts under Confirmed ticket or loyalty redemption.",
  checkIn: "Check the check-in and gate deadlines on your booking or boarding pass. If the airline moved you to a different flight, choose that option.",
  arrivalDelayMinutes: "Compare the scheduled arrival on your booking with when the aircraft door opened and passengers could get off at your final airport. For example, 3 hours and 10 minutes is 190 minutes.",
  singleReservation: "Check whether the connecting flights were sold together on one reservation. Look for both flights on the same itinerary or under the same booking reference.",
  cause: "Think about what made you miss the next flight. Choose the earlier flight option if a delay or cancellation caused you to miss your connection.",
  noticeMinutes: "Compare the time on the airline’s first cancellation message with the original scheduled departure. One day is 1,440 minutes.",
  flightBroughtForward: "Compare the new departure time in the airline’s message with the original time on your booking. Choose Yes if it moved more than 60 minutes earlier.",
  reason: "Check the reason the airline gave at the airport or in writing. Choose the option that describes what happened, including whether you agreed to give up your seat.",
  announcedInAdvance: "Check when the airline first told you that you could not board. Use the time on its message if you received one.",
  rerouting: "Look in the airline’s email, text or app for an offer to get you to your destination on a replacement flight or another route.",
  departureMinutesEarly: "Compare the proposed departure with the original scheduled departure. Enter 30 for half an hour earlier or -30 for half an hour later.",
  offeredArrivalDelayMinutes: "Compare the proposed arrival at your final airport with the original scheduled arrival. Enter 30 for half an hour later or -30 for half an hour earlier.",
  alternativeTaken: "Choose Yes if you took the airline’s offered journey and reached your final airport on it.",
  actualArrivalDelayMinutes: "Compare when you could get off at your final airport with the original scheduled arrival. Enter 30 for half an hour later or -30 for half an hour earlier.",
  airlineDefense: "Check the airline’s message for what caused the disruption and what it did to try to avoid it. If the reason or its response is unclear, choose the option that says so.",
  operatingCarrier: "Look for Operated by on your booking. Check where that airline is licensed. Choose Mixed carriers or unclear if you cannot confirm it.",
  equivalentThirdCountryPackage: "Check what you already received for this same disruption in the country you departed from, such as payment or help with meals and accommodation.",
};

export function DisruptionFields({ values, setValue }: { values: Answers; setValue: (name: string, value: string) => void }) {
  const kind = values.kind ?? "delay";
  const hasRerouting = kind === "cancellation" || kind === "denied_boarding";
  const select = (name: string, label: string, options: string[][], initial = "") => (
    <Field label={label} help={disruptionHelp[name]}>
      {(controlProps) => <select {...controlProps} name={name} className={fieldClass} value={values[name] ?? initial}
        onChange={(event) => setValue(name, event.target.value)}>
        {!initial && <option value="">Choose an answer</option>}
        {options.map(([value, description]) => <option key={value} value={value}>{description}</option>)}
      </select>}
    </Field>
  );
  const number = (name: string, label: string, min?: number) => (
    <Field label={label} help={disruptionHelp[name]}>
      {(controlProps) => <input {...controlProps} name={name} type="number" step="any" min={min} className={fieldClass} value={values[name] ?? ""}
        onChange={(event) => setValue(name, event.target.value)} />}
    </Field>
  );

  return <div className="grid gap-4">
    {select("kind", "What happened?", [["delay", "Flight arrived late"], ["cancellation", "Flight was cancelled or moved earlier"],
      ["denied_boarding", "Denied boarding"], ["missed_connection", "Missed a connection"]], "delay")}
    {select("passengerStatus", "What kind of reservation did you have?", [
      ["confirmed_public_or_loyalty", "Confirmed ticket or loyalty redemption"], ["no_reservation", "No confirmed reservation"],
      ["non_public_fare", "Staff or other fare unavailable to the public"],
    ])}
    {kind !== "cancellation" && (kind !== "denied_boarding" || values.announcedInAdvance !== "yes")
      && select("checkIn", "Did you meet check-in and boarding requirements?", [["on_time", "Yes, I was on time"],
        ["transferred", "The airline or tour operator moved me to another flight"], ["missed", "No, I missed the deadline"]])}
    {!hasRerouting && number("arrivalDelayMinutes", "Minutes you arrived late at your final destination", 0)}
    {kind === "missed_connection" && <>
      {select("singleReservation", "Were the connecting flights on one reservation?", yesNoOptions)}
      {select("cause", "Why did you miss the connection?", [["flight_disruption", "An earlier flight was disrupted"],
        ["passenger_or_security", "Security queues or I missed boarding"]])}
    </>}
    {kind === "cancellation" && <>
      {number("noticeMinutes", "Minutes of advance notice (0 if you received none)", 0)}
      {select("flightBroughtForward", "Was the original flight moved more than an hour earlier?", yesNoOptions)}
    </>}
    {kind === "denied_boarding" && <>
      {select("reason", "What led to the boarding refusal?", [["airline", "The airline refused me involuntarily"],
        ["volunteered", "I volunteered to give up my seat"], ["reasonable_grounds", "Health, safety, security or travel documents"]])}
      {select("announcedInAdvance", "Did the airline tell you before check-in that you could not board?", yesNoOptions)}
    </>}
    {hasRerouting && select("rerouting", "Did the airline offer an alternative journey?", yesNoOptions)}
    {hasRerouting && values.rerouting === "yes" && <>
      {kind === "cancellation" && <>
        {number("departureMinutesEarly", "Offered departure minutes earlier (negative if later)")}
        {number("offeredArrivalDelayMinutes", "Offered arrival minutes later (negative if earlier)")}
      </>}
      {select("alternativeTaken", "Did you arrive on the offered alternative?", yesNoOptions)}
      {values.alternativeTaken !== "no" && number("actualArrivalDelayMinutes", "Actual arrival minutes later (negative if earlier)")}
    </>}
    {kind !== "denied_boarding" && select("airlineDefense", "What has the airline shown about the cause?", [
      ["not_established", "It hasn’t shown an unavoidable extraordinary event"],
      ["disputed", "The reason or the steps it took are disputed or unclear"],
      ["established", "It showed an extraordinary event and why reasonable steps could not avoid it"],
    ])}
    <details className="rounded-lg border border-slate-200 px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium">Arriving in the EU or EEA from outside it?</summary>
      <div className="mt-3 grid gap-4">
        {select("operatingCarrier", "Where is the operating airline licensed?", [["eu_eea", "EU or EEA"],
          ["swiss", "Switzerland"], ["other", "Elsewhere"], ["mixed", "Mixed carriers or unclear"]])}
        {select("equivalentThirdCountryPackage", "Did you already receive equivalent benefits or compensation and assistance there?", yesNoOptions)}
      </div>
    </details>
  </div>;
}
