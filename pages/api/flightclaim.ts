import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextApiRequest, NextApiResponse } from "next";
import { parseAirportCsv, type AirportIndex } from "../../lib/airports.mts";
import { handleClaimRequest, type ClaimApiResponse } from "../../lib/claim-api.mts";
import { configuredGenerator } from "../../lib/model.mts";

let airports: AirportIndex | undefined;

function getAirports() {
  airports ??= parseAirportCsv(readFileSync(join(process.cwd(), "data", "airports.csv"), "utf8"), { includeSearchDetails: true });
  return airports;
}

export const config = { api: { bodyParser: { sizeLimit: "64kb" } } };

export default async function flightclaim(req: NextApiRequest, res: NextApiResponse<ClaimApiResponse>) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ stage: "error", message: "Use POST to submit flight details." });
  }
  if (req.headers["content-type"]?.split(";")[0].trim() !== "application/json") {
    return res.status(415).json({ stage: "error", message: "Submit the request as JSON." });
  }
  const result = await handleClaimRequest(req.body, { airports: getAirports, generate: configuredGenerator() });
  return res.status(result.status).json(result.body);
}
