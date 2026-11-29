# FlightClaim

FlightClaim estimates whether a past flight disruption may qualify for compensation under EU passenger rights rules. It can use a booking excerpt to fill in flight details and draft a letter the passenger can send to the airline.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [the local development site](http://localhost:3000). Use fictional bookings while testing.

## Check a change

```sh
npm test
npm run typecheck
npm run build
```

Test changes on a development preview before merging to `main`. Use **Try a sample** to check the estimate and letter. For changes to the booking form, test airport search, autofill and editing the populated fields.

## Data in the free flow

- **Fill flight details** reads the pasted excerpt in the browser tab.
- Airport search sends the text typed into the airport field. The compensation check sends the route, departure date and answers about the disruption and booking status.
- The browser makes the draft letter from the result and the passenger name, operating airline and flight number. **Check another flight** clears the previous form and result.
- Optional AI assistance has a separate action and sends the submitted excerpt or explanation to the configured provider when enabled.

## Launch checklist

- [x] Publish the [personal demo](https://flightclaim-seven.vercel.app/) and confirm the form, airport search and sample letter work while signed out.
- [ ] Choose a host for the commercial service and run the same checks on its URL. [Netlify Free](https://docs.netlify.com/manage/accounts-and-billing/billing/billing-for-credit-based-plans/credit-based-pricing-plans/) is an option for a small launch with a default subdomain and a monthly usage cap.
- [ ] Confirm the operator and support contact. Publish clear privacy information and customer terms before inviting passengers to use real booking details or pay for a claim package.
- [ ] Complete the Stripe sandbox flow for the proposed €9 package. Test success, cancellation, retry and server-side payment verification. The eligibility check stays free.
- [ ] Verify checkout and claim package delivery on the selected host in test mode. Enable live payments only after the project owner approves.
- [ ] Review live AI separately if it is still wanted. The existing browser autofill works without an AI provider.

## Claim package preview

On a Vercel preview or in local development, choose **Try a sample**, then **Check compensation** and **Download claim package**. Open the HTML file in a browser to view it offline. Its print layout separates the evidence and submission guide from the personalized claim and follow-up letters. Choose **Save as PDF** from the browser’s print menu to keep a PDF copy.

The preview exercises the document generation without payments. The paid flow still needs to authorize package delivery after confirming that the payment matches the claim.
