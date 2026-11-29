import BaggageGuide from "./baggage-guide";
import FlightChecker from "./flight-checker";

export default function Home() {
  if (process.env.GITHUB_PAGES_BASE_PATH !== undefined) {
    return <main className="grid min-h-screen place-items-center bg-slate-50 px-6 text-slate-900">
      <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">FlightClaim</h1>
    </main>;
  }

  return <main className="min-h-screen bg-slate-50 px-4 py-10 text-slate-950 sm:px-8 sm:py-16">
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <header>
        <h1 className="mb-2 text-4xl font-semibold tracking-tight sm:text-5xl">FlightClaim</h1>
        <p className="max-w-prose text-base text-slate-700 sm:text-lg">Check whether a past flight disruption may qualify for compensation under EU passenger rights rules. If it may qualify, get a draft letter you can send to your airline.</p>
      </header>
      <FlightChecker aiAvailable={process.env.FLIGHTCLAIM_ENABLE_AI === "true"}
        packagePreview={process.env.VERCEL_ENV === "preview" || process.env.NODE_ENV === "development"} />
      <BaggageGuide />
      <p className="text-sm text-slate-600">FlightClaim estimates compensation from the details you enter. FlightClaim is a document generator and does not provide legal representation.</p>
    </div>
  </main>;
}
