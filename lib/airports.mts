type Coordinates = { latitude: number; longitude: number };

export type Airport = Coordinates & { countryCode: string };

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

export function parseAirportCsv(csv: string): AirportIndex {
  const rows = csvRows(csv.replace(/^\uFEFF/, ""));
  const header = rows.next().value ?? [];
  const [iataColumn, countryColumn, latitudeColumn, longitudeColumn] = [
    "iata_code", "iso_country", "latitude_deg", "longitude_deg",
  ].map((column) => header.indexOf(column));
  if ([iataColumn, countryColumn, latitudeColumn, longitudeColumn].includes(-1)) {
    throw new Error("The airport CSV is missing a required column.");
  }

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

    airports.set(iata, airports.has(iata) ? null : { countryCode, latitude, longitude });
  }

  return airports;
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
