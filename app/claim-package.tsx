import { renderClaimPackage, type ClaimPackageDetails } from "../lib/claim-package.mts";

export function ClaimPackagePreview({ details }: { details: ClaimPackageDetails }) {
  const downloadUrl = `data:text/html;charset=utf-8,${encodeURIComponent(renderClaimPackage(details))}`;
  const filename = details.example ? "flightclaim-example-package.html" : "flightclaim-claim-package.html";

  return <section className="grid gap-3 rounded-xl border border-sky-200 bg-sky-50 p-5" aria-labelledby="claim-package-title">
    <div>
      <h3 id="claim-package-title" className="font-semibold text-slate-950">Claim package preview</h3>
      <p className="mt-1 text-sm text-slate-700">The proposed price is €9 for one flight claim. You can try the package here without paying.</p>
    </div>
    <ul className="list-disc space-y-1 pl-5 text-sm text-slate-800">
      <li>A personalized claim letter and a follow-up letter</li>
      <li>An evidence checklist for your type of disruption</li>
      <li>Airline submission steps and space to record your case number</li>
    </ul>
    <div>
      <a href={downloadUrl} download={filename}
        className="inline-block rounded-lg bg-sky-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-800">
        Download claim package
      </a>
      <p className="mt-2 text-sm text-slate-600">Open the downloaded HTML file in your browser. Use Print to save it as a PDF.</p>
    </div>
  </section>;
}
