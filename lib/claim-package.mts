import type { ClaimLetter } from "./claim-letter.mts";
import type { FlightClaim } from "./eligibility.mts";

export type ClaimPackageDetails = {
  claim: FlightClaim;
  letter: ClaimLetter;
  estimatedAmountEur: number;
  example: boolean;
};

const extraEvidence: Record<FlightClaim["disruption"]["kind"], string> = {
  delay: "A record showing when passengers could leave the aircraft at the final airport.",
  missed_connection: "An itinerary showing both flights on one reservation and any record of when you could leave the aircraft at the final airport.",
  cancellation: "The original itinerary, the timestamped cancellation or schedule-change notice and any replacement itinerary.",
  denied_boarding: "Any written reason for the refusal and records showing when you checked in or reached the gate.",
};

const htmlEntities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => htmlEntities[character]);
}

function letterParagraphs(body: string) {
  return body.split("\n\n").map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`).join("\n");
}

export function renderClaimPackage({ claim, letter, estimatedAmountEur, example }: ClaimPackageDetails) {
  const route = [claim.departureIata, claim.destinationIata].map((code) => code?.trim().toUpperCase()).join(" → ");
  const amount = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(estimatedAmountEur);
  const airlinePage = letter.claimsPage?.startsWith("https://") ? letter.claimsPage : undefined;
  const submitInstructions = airlinePage
    ? `Open <a href="${escapeHtml(airlinePage)}" rel="noreferrer">the airline’s official claims page</a>. Choose the flight disruption or compensation form and follow its instructions.`
    : "Find the passenger claims section on the operating airline’s official website. Choose the flight disruption or compensation form and follow its instructions.";
  const evidence = [...letter.attachments, extraEvidence[claim.disruption.kind]];

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>FlightClaim claim package</title>
<style>
  @page { size: A4; margin: 17mm; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #edf4f8; color: #142437; font: 1rem/1.55 system-ui, sans-serif; }
  main { max-width: 54rem; margin: 0 auto; padding: 2rem 1.25rem; }
  section { background: white; border: 1px solid #d0dce6; border-radius: 1rem; margin: 0 0 1.5rem; padding: clamp(1.25rem, 4vw, 2.5rem); }
  h1, h2 { margin: 0 0 .65rem; color: #123d5d; line-height: 1.2; }
  h1 { font-size: clamp(1.9rem, 5vw, 2.75rem); }
  .guide-heading { margin-top: 1.35rem; font-size: 1.2rem; }
  p { margin: .55rem 0; }
  li { margin: .4rem 0; }
  ul, ol { padding-inline-start: 1.45rem; }
  a { color: #075785; text-underline-offset: .15em; }
  .facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(8rem, 1fr)); gap: .7rem; padding: .9rem; background: #eaf4fa; border-radius: .55rem; }
  .facts dt { color: #405669; font-size: .85rem; }
  .facts dd { margin: 0; font-weight: 650; }
  .brand { color: #075785; font-weight: 700; }
  .letter p { white-space: pre-wrap; overflow-wrap: anywhere; margin: .85rem 0; }
  .record div { display: grid; grid-template-columns: minmax(7.5rem, 11rem) 1fr; gap: .5rem; margin: .75rem 0; }
  .record dd { margin: 0; border-bottom: 1px solid #667b8a; }
  .example { border-left: .25rem solid #a15c03; padding-left: .75rem; }
  @media print {
    body { background: white; color: #111; font-size: 10.5pt; }
    main { max-width: none; padding: 0; }
    section { padding: 0; margin: 0; border: 0; }
    .page { break-before: page; }
    h2 { break-after: avoid; }
    .screen-only { display: none; }
  }
</style>
</head>
<body>
<main>
  <section aria-labelledby="package-title">
    <p class="brand">FlightClaim</p>
    <h1 id="package-title">Claim package</h1>
    ${example ? '<p class="example">Fictional example for practice. Use your own flight details to prepare a claim.</p>' : ""}
    <p>Use this checklist to prepare and submit your claim. The two draft letters follow on separate pages when printed.</p>
    <p class="screen-only">To print or save as PDF, open your browser’s Print menu.</p>
    <dl class="facts">
      <div><dt>Journey</dt><dd>${escapeHtml(route)}</dd></div>
      <div><dt>Departure date</dt><dd>${escapeHtml(claim.departureDate ?? "")}</dd></div>
      <div><dt>Estimated compensation</dt><dd>${escapeHtml(amount)}</dd></div>
    </dl>
    <p>The estimate uses the details you provided. The airline decides whether to pay the claim.</p>
    <h2 class="guide-heading">Evidence to gather</h2>
    <ul>${evidence.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>
    <h2 class="guide-heading">How to submit</h2>
    <ol>
      <li>Review the claim letter against your booking and the airline’s messages.</li>
      <li>${submitInstructions}</li>
      <li>Paste the claim letter into the form or attach it if the form allows it. Provide any requested booking reference and evidence through the airline’s channel.</li>
      <li>Save the submission confirmation and any case number. If you need to follow up, fill in the submission date and case number in the follow-up draft.</li>
    </ol>
    <h2 class="guide-heading">Keep a submission record</h2>
    <dl class="record">
      <div><dt>Date submitted</dt><dd></dd></div>
      <div><dt>Airline case number</dt><dd></dd></div>
      <div><dt>Follow-up date</dt><dd></dd></div>
    </dl>
  </section>
  <section class="page letter" aria-labelledby="claim-letter">
    <h2 id="claim-letter">Claim letter</h2>
    <p><strong>Subject</strong> ${escapeHtml(letter.subject)}</p>
    ${letterParagraphs(letter.body)}
  </section>
  <section class="page letter" aria-labelledby="follow-up-letter">
    <h2 id="follow-up-letter">Follow-up letter</h2>
    ${letterParagraphs(letter.followUp)}
  </section>
</main>
</body>
</html>`;
}
