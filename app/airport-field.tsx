import { useEffect, useRef, useState, type ReactNode } from "react";
import { maxAirportQueryLength, type AirportSuggestion } from "../lib/airports.mts";
import type { ClaimApiResponse } from "../lib/claim-api.mts";
import { Field, fieldClass } from "./disruption-fields";

type AirportFieldProps = {
  label: string;
  name: string;
  value: string;
  help: ReactNode;
  onChange: (value: string) => void;
};

type SearchResult = { query: string; airports: AirportSuggestion[] | null };

export function AirportField({ label, name, value, help, onChange }: AirportFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const [lookup, setLookup] = useState<SearchResult>();
  const input = useRef<HTMLInputElement>(null);
  const query = typed === value ? value.trim() : "";

  useEffect(() => {
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch("/api/flightclaim", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "search_airports", query }), signal: controller.signal,
        });
        const result = await response.json() as ClaimApiResponse;
        if (!response.ok || result.stage !== "airport_search") throw new Error("Airport search unavailable.");
        if (!controller.signal.aborted) setLookup({ query, airports: result.airports });
      } catch {
        if (!controller.signal.aborted) setLookup({ query, airports: null });
      }
    }, 200);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const activeResult = query.length >= 2 && lookup?.query === query ? lookup : undefined;
  const airports = activeResult?.airports;

  return <Field label={label} help={help}>
    {(controlProps) => <div className="grid gap-1.5"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setTyped(null);
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && query) {
          setTyped(null);
          input.current?.focus();
        }
      }}>
      <input {...controlProps} ref={input} className={fieldClass} name={name} value={value}
        placeholder="City, airport or code" autoComplete="off" spellCheck={false}
        required pattern="[A-Za-z]{3}" maxLength={maxAirportQueryLength}
        title="Choose an airport from the results or enter its three-letter code."
        onChange={(event) => {
          setTyped(event.target.value);
          onChange(event.target.value);
        }} />
      {query.length >= 2 && <p role="status" className="text-sm text-slate-600">
        {!activeResult ? "Searching airports…" : airports === null ? "Search unavailable. You can still enter a three-letter code."
          : airports?.length ? "Choose an airport below." : "No matches. Try a different name or a three-letter code."}
      </p>}
      {airports && airports.length > 0 && <ul aria-label={`${label} matches`} className="divide-y divide-slate-200 rounded-lg border border-slate-300">
        {airports.map((airport) => <li key={airport.code}>
          <button type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-sky-50 focus-visible:bg-sky-50 focus-visible:outline-2 focus-visible:outline-sky-700"
            onClick={() => {
              onChange(airport.code);
              setTyped(null);
              input.current?.focus();
            }}>
            <span className="block font-medium text-slate-900">{airport.name} ({airport.code})</span>
            <span className="text-slate-600">{[airport.city, airport.countryCode].filter(Boolean).join(", ")}</span>
          </button>
        </li>)}
      </ul>}
    </div>}
  </Field>;
}
