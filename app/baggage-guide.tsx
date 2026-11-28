import { baggageGuidance, baggageLimit } from "../lib/baggage.mts";

export default function BaggageGuide() {
  return <details className="rounded-xl border border-slate-200 bg-white px-5 py-4 sm:px-8">
    <summary className="cursor-pointer font-semibold text-slate-900">Lost, damaged or delayed baggage</summary>
    <div className="mt-4 grid gap-4 text-sm text-slate-700">
      <p>For checked baggage covered by the Montreal Convention, the standard liability limit has been {baggageLimit.amountSdr.toLocaleString("en-GB")} Special Drawing Rights per passenger since {baggageLimit.effectiveDate}. This is a ceiling. The amount depends on your evidence, and a special baggage declaration can change the limit.</p>
      <ul className="grid gap-3">
        {Object.values(baggageGuidance).map(({ title, deadline, evidence }) => <li key={title} className="border-l-2 border-slate-200 pl-3">
          <p className="font-semibold text-slate-900">{title}</p>
          <p className="mt-1">{deadline} {evidence}</p>
        </li>)}
      </ul>
      <p>For carry-on baggage, the airline is liable when its fault is established. Other rules may apply depending on the journey.</p>
      <a className="w-fit font-medium text-sky-800 underline underline-offset-2" href="https://europa.eu/youreurope/citizens/travel/passenger-rights/air/">Read the EU guide to baggage claims</a>
    </div>
  </details>;
}
