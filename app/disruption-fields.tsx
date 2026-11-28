import type { ReactNode } from "react";

export const fieldClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-950 focus:border-sky-700 focus:outline-2 focus:outline-sky-700";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="grid gap-1.5 text-sm font-medium text-slate-800">{label}{children}</label>;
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

export function DisruptionFields({ values, setValue }: { values: Answers; setValue: (name: string, value: string) => void }) {
  const kind = values.kind ?? "delay";
  const hasRerouting = kind === "cancellation" || kind === "denied_boarding";
  const select = (name: string, label: string, options: string[][], initial = "") => (
    <Field label={label}>
      <select name={name} className={fieldClass} value={values[name] ?? initial}
        onChange={(event) => setValue(name, event.target.value)}>
        {!initial && <option value="">Choose an answer</option>}
        {options.map(([value, description]) => <option key={value} value={value}>{description}</option>)}
      </select>
    </Field>
  );
  const number = (name: string, label: string, min?: number) => (
    <Field label={label}>
      <input name={name} type="number" step="any" min={min} className={fieldClass} value={values[name] ?? ""}
        onChange={(event) => setValue(name, event.target.value)} />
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
