export const baggageGuidance = {
  delayed: {
    title: "Delayed baggage",
    deadline: "Complain in writing within 21 days after the airline makes the bag available to you.",
    evidence: "Keep the baggage report, bag tag, delivery confirmation and receipts for necessary purchases.",
  },
  damaged: {
    title: "Damaged baggage",
    deadline: "Report damage as soon as you discover it and complain in writing within 7 days after receiving checked baggage.",
    evidence: "Keep the baggage report, bag tag, photos, and receipts or a repair estimate. Keep the damaged bag while the claim is reviewed.",
  },
  lost: {
    title: "Lost baggage",
    deadline: "Report the missing bag promptly. You can pursue a loss claim if the airline admits it is lost or it is still missing 21 days after it should have arrived.",
    evidence: "Keep the baggage report, bag tag, a list of missing items, and evidence of their value.",
  },
} as const;

// Article 22(2), reviewed under Article 24 of the Montreal Convention.
export const baggageLimit = { amountSdr: 1519, effectiveDate: "28 December 2024" } as const;
