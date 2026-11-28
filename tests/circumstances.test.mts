import assert from "node:assert/strict";
import { test } from "node:test";
import { assessCircumstances } from "../lib/circumstances.mts";

test("distinguishes a possible external event from a routine technical fault", async () => {
  const lightning = await assessCircumstances("A lightning strike required a safety inspection.", async () => ({
    category: "weather", confidence: "high", contested: false, evidence: "lightning strike",
  }));
  const coffeeMachine = await assessCircumstances("Departure was delayed by a broken coffee machine.", async () => ({
    category: "routine_technical_fault", confidence: "high", contested: false, evidence: "broken coffee machine",
  }));
  assert.equal(lightning.finding, "possible_exception");
  assert.match(lightning.explanation, /reasonable measures/);
  assert.equal(coffeeMachine.finding, "unlikely_exception");
});

test("marks mixed or unsubstantiated reasons as unclear", async () => {
  const contested = await assessCircumstances("They first said weather, then a crew problem.", async () => ({
    category: "weather", confidence: "medium", contested: true, evidence: "weather",
  }));
  const unsupported = await assessCircumstances("Operational issues.", async () => ({
    category: "weather", confidence: "high", contested: false, evidence: "lightning",
  }));
  assert.equal(contested.finding, "unclear");
  assert.equal(contested.contested, true);
  assert.equal(unsupported.finding, "unclear");
  assert.equal(unsupported.confidence, "low");
});
