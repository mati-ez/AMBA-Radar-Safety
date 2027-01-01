export type OsmStopKind = 'bus' | 'train' | 'subte';

export interface OsmLineBadge {
  ref: string;
  name: string;
  mode: OsmStopKind;
  destination?: string;
  lastEditedAt?: string;
}

export interface OsmStop {
  id: string;
  name: string;
  kind: OsmStopKind;
  lat: number;
  lng: number;
  distanceMeters: number;
  walkMinutes: number;
  lines: OsmLineBadge[];
  lastEditedAt?: string;
  wheelchair?: boolean;
  shelter?: boolean;
  osmUrl: string;
}

export interface OsmNearbyResult {
  stops: OsmStop[];
  fetchedAt: string;
  osmBaseTimestamp?: string;
  newestEditAt?: string;
  sourceMirror: string;
}

export interface QuickZone {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

export const AMBA_QUICK_ZONES: QuickZone[] = [
  {id: 'obelisco', label: 'Obelisco / Centro', lat: -34.6037, lng: -58.3816},
  {id: 'once', label: 'Once', lat: -34.6097, lng: -58.4063},
  {id: 'constitucion', label: 'Constitución', lat: -34.6277, lng: -58.3806},
  {id: 'retiro', label: 'Retiro', lat: -34.5916, lng: -58.3747},
  {id: 'moron', label: 'Morón', lat: -34.6494, lng: -58.6209},
  {id: 'sanjusto', label: 'San Justo', lat: -34.6772, lng: -58.5608},
  {id: 'lomas', label: 'Lomas de Zamora', lat: -34.7611, lng: -58.3976},
];

const OVERPASS_MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

const CACHE_TTL_MS = 10 * 60 * 1000;
const memoryCache = new Map<string, {expiresAt: number; result: OsmNearbyResult}>();

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  timestamp?: string;
  tags?: Record<string, string>;
  members?: Array<{type: string; ref: number; role: string}>;
}

interface OverpassResponse {
  osm3s?: {timestamp_osm_base?: string};
  elements?: OverpassElement[];
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function compareLineRef(a: string, b: string): number {
  const na = Number.parseInt(a, 10);
  const nb = Number.parseInt(b, 10);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b, 'es-AR');
}

function detectStopKind(tags: Record<string, string>): OsmStopKind {
  if (tags.station === 'subway' || tags.subway === 'yes' || tags.light_rail === 'yes') {
    return 'subte';
  }
  if (
    tags.railway === 'station' ||
    tags.railway === 'halt' ||
    tags.train === 'yes' ||
    tags.railway === 'tram_stop'
  ) {
    return 'train';
  }
  return 'bus';
}

function detectRelationMode(tags: Record<string, string>): OsmStopKind {
  if (tags.route === 'subway' || tags.route === 'light_rail') return 'subte';
  if (tags.route === 'train' || tags.route === 'railway' || tags.route === 'tram') return 'train';
  return 'bus';
}

function parseRouteRefsTag(value?: string): string[] {
  if (!value) return [];
  return value
    .split(/[;,]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.length <= 16);
}

function pickNewestIso(a?: string, b?: string): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return new Date(b).getTime() > new Date(a).getTime() ? b : a;
}

export function formatFreshnessDate(iso?: string): string {
  if (!iso) return 'sin fecha';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'sin fecha';
  const diffDays = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return 'hoy';
  if (diffDays === 1) return 'hace 1 día';
  if (diffDays < 30) return `hace ${diffDays} días`;
  return d.toLocaleDateString('es-AR', {day: 'numeric', month: 'short', year: 'numeric'});
}

function buildOverpassQuery(lat: number, lng: number, radiusMeters: number): string {
  const safeLat = lat.toFixed(6);
  const safeLng = lng.toFixed(6);
  const safeRadius = Math.max(200, Math.min(1200, Math.round(radiusMeters)));
  return `
[out:json][timeout:15];
(
  node["highway"="bus_stop"](around:${safeRadius},${safeLat},${safeLng});
  node["public_transport"="platform"]["bus"="yes"](around:${safeRadius},${safeLat},${safeLng});
  node["railway"~"^(station|halt)$"](around:${safeRadius},${safeLat},${safeLng});
  node["station"="subway"](around:${safeRadius},${safeLat},${safeLng});
)->.stops;
rel(bn.stops)["type"="route"]["route"~"^(bus|train|subway|light_rail|tram)$"]->.routes;
.stops out meta;
.routes out meta;
`.trim();
}

function parseOverpassResponse(
  data: OverpassResponse,
  originLat: number,
  originLng: number,
  sourceMirror: string
): OsmNearbyResult {
  const elements = data.elements ?? [];
  const stopNodes: OverpassElement[] = [];
  const nodeLines = new Map<number, OsmLineBadge[]>();
  let newestEditAt: string | undefined;

  for (const el of elements) {
    newestEditAt = pickNewestIso(newestEditAt, el.timestamp);
    if (el.type === 'node' && typeof el.lat === 'number' && typeof el.lon === 'number') {
      stopNodes.push(el);
    } else if (el.type === 'relation' && el.tags && el.members) {
      const mode = detectRelationMode(el.tags);
      const ref = (el.tags.ref || el.tags.name || '').trim();
      if (!ref) continue;
      const badge: OsmLineBadge = {
        ref: ref.length > 20 ? `${ref.slice(0, 19)}…` : ref,
        name: el.tags.name?.trim() ?? ref,
        mode,
        destination: el.tags.to?.trim() || undefined,
        lastEditedAt: el.timestamp,
      };
      for (const member of el.members) {
        if (member.type !== 'node') continue;
        const list = nodeLines.get(member.ref) ?? [];
        if (!list.some((b) => b.ref === badge.ref && b.mode === badge.mode)) {
          list.push(badge);
          nodeLines.set(member.ref, list);
        }
      }
    }
  }

  const rawStops: OsmStop[] = stopNodes.map((node) => {
    const tags = node.tags ?? {};
    const lat = node.lat!;
    const lng = node.lon!;
    const distanceMeters = Math.round(haversineMeters(originLat, originLng, lat, lng));
    const kind = detectStopKind(tags);
    const defaultName =
      kind === 'subte'
        ? 'Estación de Subte'
        : kind === 'train'
          ? 'Estación de Tren'
          : 'Parada de colectivo';
    const name = tags.name?.trim() || tags['name:es']?.trim() || defaultName;

    const linesMap = new Map<string, OsmLineBadge>();
    for (const relLine of nodeLines.get(node.id) ?? []) {
      linesMap.set(`${relLine.mode}:${relLine.ref}`, relLine);
    }
    for (const ref of parseRouteRefsTag(tags.route_ref || tags.ref)) {
      const key = `${kind}:${ref}`;
      if (!linesMap.has(key)) {
        linesMap.set(key, {ref, name: ref, mode: kind, lastEditedAt: node.timestamp});
      }
    }

    const lines = Array.from(linesMap.values()).sort((a, b) => compareLineRef(a.ref, b.ref));
    let stopEdit = node.timestamp;
    for (const l of lines) {
      stopEdit = pickNewestIso(stopEdit, l.lastEditedAt);
    }

    return {
      id: `osm-node-${node.id}`,
      name,
      kind,
      lat,
      lng,
      distanceMeters,
      walkMinutes: Math.max(1, Math.round(distanceMeters / 80)),
      lines,
      lastEditedAt: stopEdit,
      wheelchair: tags.wheelchair === 'yes' ? true : undefined,
      shelter: tags.shelter === 'yes' ? true : undefined,
      osmUrl: `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=18/${lat}/${lng}`,
    };
  });

  // Sort by distance first, then merge duplicate nodes with identical name & kind within 28m
  rawStops.sort((a, b) => a.distanceMeters - b.distanceMeters);
  const merged: OsmStop[] = [];

  for (const stop of rawStops) {
    const existing = merged.find(
      (m) =>
        m.kind === stop.kind &&
        m.name.toLowerCase() === stop.name.toLowerCase() &&
        haversineMeters(m.lat, m.lng, stop.lat, stop.lng) < 28
    );
    if (!existing) {
      merged.push(stop);
      continue;
    }
    const existingKeys = new Set(existing.lines.map((l) => `${l.mode}:${l.ref}`));
    for (const line of stop.lines) {
      const key = `${line.mode}:${line.ref}`;
      if (!existingKeys.has(key)) {
        existing.lines.push(line);
        existingKeys.add(key);
      }
    }
    existing.lines.sort((a, b) => compareLineRef(a.ref, b.ref));
    existing.lastEditedAt = pickNewestIso(existing.lastEditedAt, stop.lastEditedAt);
  }

  return {
    stops: merged.slice(0, 40),
    fetchedAt: new Date().toISOString(),
    osmBaseTimestamp: data.osm3s?.timestamp_osm_base,
    newestEditAt,
    sourceMirror,
  };
}

export async function fetchNearbyOsmStops(
  lat: number,
  lng: number,
  radiusMeters = 500,
  forceRefresh = false
): Promise<OsmNearbyResult> {
  const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)},${radiusMeters}`;
  if (!forceRefresh) {
    const hit = memoryCache.get(cacheKey);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.result;
    }
  }

  const query = buildOverpassQuery(lat, lng, radiusMeters);
  let lastError: unknown;

  for (const mirror of OVERPASS_MIRRORS) {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 16000);
    try {
      const res = await fetch(mirror, {
        method: 'POST',
        headers: {'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8'},
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Overpass HTTP ${res.status}`);
      }
      const json = (await res.json()) as OverpassResponse;
      const result = parseOverpassResponse(json, lat, lng, new URL(mirror).hostname);
      memoryCache.set(cacheKey, {expiresAt: Date.now() + CACHE_TTL_MS, result});
      return result;
    } catch (err) {
      lastError = err;
    } finally {
      window.clearTimeout(timer);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error('No se pudo consultar OpenStreetMap en este momento.');
}
