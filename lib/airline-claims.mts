// Airline-operated pages for submitting or finding the correct passenger claim form.
const claimPages = [
  [["aegean", "aegean airlines"], "https://en.aegeanair.com/contact/"],
  [["air baltic", "airbaltic"], "https://www.airbaltic.com/en/frequently-asked-questions/passenger-claims-faqs"],
  [["air france"], "https://wwws.airfrance.fr/en/information/legal/reclamation"],
  [["austrian", "austrian airlines"], "https://www.austrian.com/at/en/fast-compensation"],
  [["british airways"], "https://www.britishairways.com/content/en/information/delayed-or-cancelled-flights"],
  [["brussels airlines"], "https://www.brusselsairlines.com/fr/en/contact/feedback/general/delays-and-cancellation"],
  [["bulgaria air", "българия ер", "българия еър"], "https://air.bg/en/complaints"],
  [["condor"], "https://www.condor.com/eu/help-contact/contact/complaint-form-eu261.jsp"],
  [["easyjet", "easyjet europe", "easyjet uk", "easyjet switzerland"], "https://www.easyjet.com/claim/en/eu261"],
  [["eurowings"], "https://www.eurowings.com/en/faq/flight-disruptions/claims-and-compensation.html"],
  [["finnair"], "https://www.finnair.com/en/customer-care-and-contact-information/contact-and-request-forms/feedback-and-compensation"],
  [["iberia"], "https://www.iberia.com/es/claims-receipts/"],
  [["ita airways"], "https://www.ita-airways.com/xx/en/support/flight-disruptions"],
  [["jet2", "jet2.com"], "https://www.jet2.com/en/delays-and-cancellations"],
  [["klm", "klm royal dutch airlines"], "https://www.klm.com/information/refund-compensation/compensation"],
  [["lot", "lot polish airlines"], "https://www.lot.com/gb/en/help-center/contact/forms/form-claim-after-departure"],
  [["lufthansa", "deutsche lufthansa"], "https://www.lufthansa.com/de/en/flight-disruptions"],
  [["norwegian", "norwegian air shuttle"], "https://www.norwegian.com/en/help-contact/"],
  [["ryanair"], "https://help.ryanair.com/hc/en-ie/articles/12891665589009-Applying-for-Compensation"],
  [["sas", "scandinavian airlines"], "https://www.flysas.com/en/support-information/claims"],
  [["swiss", "swiss international air lines"], "https://www.swiss.com/ch/en/customer-support/contact-us"],
  [["tap", "tap air portugal"], "https://www.flytap.com/en-nl/help/requests-complaints"],
  [["transavia", "transavia france"], "https://www.transavia.com/help/en-eu/contact-complaints/delayed-flight/compensation"],
  [["vueling", "vueling airlines"], "https://help.vueling.com/hc/en-gb/articles/19798807271441-Claim-and-refunds"],
  [["wizz air", "wizz air hungary", "wizz air malta", "wizz air uk"], "https://ssr-weu2.wizzair.com/en-gb/help-centre/my-wizz-account/claims-and-compensation/claim-submission"],
] as const;

const byName = new Map<string, string>(claimPages.flatMap(([names, url]) => names.map((name) => [name, url] as const)));

export function findAirlineClaimsPage(operatingAirline: string): string | undefined {
  return byName.get(operatingAirline.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase());
}
