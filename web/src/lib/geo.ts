import * as echarts from 'echarts';

/**
 * World country boundaries (Natural Earth 1:110m via world-atlas), bundled with the plugin and
 * loaded on first use; no external map service is contacted.
 */
let loading: Promise<void> | null = null;
let usLoading: Promise<void> | null = null;
const names: Record<string, string[]> = { world: [], 'us-states': [] };
/** Region names in a registered map (empty until it has been loaded). */
export const getMapNames = (map: 'world' | 'us-states' = 'world') => names[map];

/** US states (US Atlas 1:10m, lon/lat), bundled and loaded on first use. */
export function ensureUsStatesMap(): Promise<void> {
  if (!usLoading) {
    usLoading = (async () => {
      const [{ feature }, topo] = await Promise.all([import('topojson-client'), import('us-atlas/states-10m.json')]);
      const t = (topo as { default?: unknown }).default ?? topo;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fc = feature(t as any, (t as any).objects.states) as unknown as GeoCollection;
      fc.features = fc.features.map(unwrapFeature);
      echarts.registerMap('us-states', fc as unknown as Parameters<typeof echarts.registerMap>[1]);
      names['us-states'] = fc.features.map((f) => f.properties.name);
    })();
  }
  return usLoading;
}

export function ensureWorldMap(): Promise<void> {
  if (!loading) {
    loading = (async () => {
      const [{ feature }, topo] = await Promise.all([import('topojson-client'), import('world-atlas/countries-110m.json')]);
      const t = (topo as { default?: unknown }).default ?? topo;
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const fc = feature(t as any, (t as any).objects.countries) as unknown as GeoCollection;
      // Flat (planar) maps draw antimeridian-crossing rings as lines across the world: unwrap them,
      // and leave out Antarctica, which only adds a band along the bottom.
      fc.features = fc.features.filter((f) => f.properties.name !== 'Antarctica').map(unwrapFeature);
      const geo = fc as unknown as Parameters<typeof echarts.registerMap>[1];
      echarts.registerMap('world', geo);
      names.world = ((geo as unknown as { features: { properties: { name: string } }[] }).features ?? []).map((f) => f.properties.name);
    })();
  }
  return loading;
}

/** Common business spellings -> Natural Earth names. */
const ALIASES: Record<string, string> = {
  usa: 'United States of America',
  us: 'United States of America',
  'united states': 'United States of America',
  uk: 'United Kingdom',
  'great britain': 'United Kingdom',
  england: 'United Kingdom',
  russia: 'Russia',
  'russian federation': 'Russia',
  'south korea': 'South Korea',
  korea: 'South Korea',
  'czech republic': 'Czechia',
  'the netherlands': 'Netherlands',
  holland: 'Netherlands',
  uae: 'United Arab Emirates',
  'ivory coast': "Côte d'Ivoire",
  congo: 'Congo',
  drc: 'Dem. Rep. Congo',
};

export function toMapName(caption: string): string {
  return ALIASES[caption.trim().toLowerCase()] ?? caption.trim();
}

type Ring = [number, number][];
interface GeoFeature {
  type: string;
  properties: { name: string };
  geometry: { type: 'Polygon'; coordinates: Ring[] } | { type: 'MultiPolygon'; coordinates: Ring[][] };
}
interface GeoCollection {
  type: string;
  features: GeoFeature[];
}

/** Shifts western longitudes of a ring that straddles ±180° by +360 so it draws as one shape. */
function unwrapRing(ring: Ring): Ring {
  const crosses = ring.some(([x]) => x > 160) && ring.some(([x]) => x < -160);
  return crosses ? ring.map(([x, y]) => [x < 0 ? x + 360 : x, y] as [number, number]) : ring;
}

function unwrapFeature(f: GeoFeature): GeoFeature {
  const g = f.geometry;
  if (!g) return f;
  if (g.type === 'Polygon') return { ...f, geometry: { ...g, coordinates: g.coordinates.map(unwrapRing) } };
  return { ...f, geometry: { ...g, coordinates: g.coordinates.map((poly) => poly.map(unwrapRing)) } };
}

const US: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut',
  DE: 'Delaware', DC: 'District of Columbia', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
  IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland',
  MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
  NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York',
  NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania',
  RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
  VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', PR: 'Puerto Rico',
};
/** "CA" or "california" -> "California"; anything else is returned trimmed (and will be reported as not on the map). */
export function toUsStateName(caption: string): string {
  const c = caption.trim();
  if (US[c.toUpperCase()]) return US[c.toUpperCase()];
  const hit = Object.values(US).find((n) => n.toLowerCase() === c.toLowerCase());
  return hit ?? c;
}
