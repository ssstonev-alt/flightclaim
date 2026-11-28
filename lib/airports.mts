type Coordinates = { latitude: number; longitude: number };

export type Airport = Coordinates & { countryCode: string; name?: string; city?: string; scheduled?: boolean };
export type AirportSuggestion = { code: string; name: string; city: string; countryCode: string };
export const maxAirportQueryLength = 100;

// A null entry means more than one airport shares the code in the source data.
export type AirportIndex = ReadonlyMap<string, Airport | null>;

function* csvRows(csv: string): Generator<string[]> {
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\n|\r|$)/gy;
  let row: string[] = [];

  while (field.lastIndex < csv.length) {
    const match = field.exec(csv);
    if (!match) throw new Error("The airport CSV contains an invalid field.");

    const [, quoted, plain, separator] = match;
    row.push(quoted?.replaceAll('""', '"') ?? plain);
    if (separator !== ",") {
      yield row;
      row = [];
    }
  }

  if (row.length) yield [...row, ""];
}

export function parseAirportCsv(csv: string, { includeSearchDetails = false } = {}): AirportIndex {
  const rows = csvRows(csv.replace(/^\uFEFF/, ""));
  const header = rows.next().value ?? [];
  const [iataColumn, countryColumn, latitudeColumn, longitudeColumn] = [
    "iata_code", "iso_country", "latitude_deg", "longitude_deg",
  ].map((column) => header.indexOf(column));
  if ([iataColumn, countryColumn, latitudeColumn, longitudeColumn].includes(-1)) {
    throw new Error("The airport CSV is missing a required column.");
  }
  const [nameColumn, cityColumn, scheduledColumn] = ["name", "municipality", "scheduled_service"]
    .map((column) => header.indexOf(column));

  const airports = new Map<string, Airport | null>();
  for (const row of rows) {
    const iata = row[iataColumn]?.trim().toUpperCase();
    const countryCode = row[countryColumn]?.trim().toUpperCase();
    if (!iata || !/^[A-Z]{3}$/.test(iata) || !countryCode || !/^[A-Z]{2}$/.test(countryCode)) continue;

    const latitudeText = row[latitudeColumn]?.trim();
    const longitudeText = row[longitudeColumn]?.trim();
    if (!latitudeText || !longitudeText) continue;
    const latitude = Number(latitudeText);
    const longitude = Number(longitudeText);
    if (!Number.isFinite(latitude) || Math.abs(latitude) > 90) continue;
    if (!Number.isFinite(longitude) || Math.abs(longitude) > 180) continue;

    const name = includeSearchDetails ? row[nameColumn]?.trim() : undefined;
    const details = name ? { name, city: row[cityColumn]?.trim() ?? "", scheduled: row[scheduledColumn] === "yes" } : {};
    airports.set(iata, airports.has(iata) ? null : { countryCode, latitude, longitude, ...details });
  }

  return airports;
}

function airportSearchText(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function airportMatchRank(query: string, words: string[], code: string, city: string, name: string) {
  if (code === query) return 0;
  if (city === query || name === query) return 1;
  if (city.startsWith(query) || name.startsWith(query) || code.startsWith(query)) return 2;
  const description = `${name} ${city} ${code}`;
  if (words.every((word) => description.includes(word))) return 3;
  return Infinity;
}

export function searchAirports(airports: AirportIndex, text: string): AirportSuggestion[] {
  const query = airportSearchText(text);
  if (query.length < 2) return [];
  const words = query.split(" ");
  const matches = [];

  for (const [code, airport] of airports) {
    if (!airport?.name) continue;
    const city = airport.city ?? "";
    const rank = airportMatchRank(query, words, code.toLowerCase(), airportSearchText(city), airportSearchText(airport.name));
    if (rank === Infinity) continue;
    matches.push({ rank, scheduled: Number(airport.scheduled ?? false),
      airport: { code, name: airport.name, city, countryCode: airport.countryCode } });
  }

  return matches.sort((a, b) => a.rank - b.rank || b.scheduled - a.scheduled || a.airport.code.localeCompare(b.airport.code))
    .slice(0, 7).map((match) => match.airport);
}

export function calculateGreatCircleDistance(from: Coordinates, to: Coordinates): number {
  const radians = Math.PI / 180;
  const latitudeDifference = (to.latitude - from.latitude) * radians;
  const longitudeDifference = (to.longitude - from.longitude) * radians;
  const haversine = Math.sin(latitudeDifference / 2) ** 2
    + Math.cos(from.latitude * radians) * Math.cos(to.latitude * radians)
    * Math.sin(longitudeDifference / 2) ** 2;

  return 2 * 6371.0088 * Math.asin(Math.sqrt(Math.min(1, haversine)));
}
