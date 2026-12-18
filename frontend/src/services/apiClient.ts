import { CONFIG } from '../config';
import { readSession } from './session';

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra ?? {}) };
  const token = readSession()?.accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export interface RainNowcastResponse {
  mm_per_hr: number;
  steps_mm_per_hr: number[];
  model_next_hour_mm_hr: number;
  source: string;
  wind_speed_kmh?: number;
  wind_direction_deg?: number;
  cloud_cover_pct?: number;
  temp_c?: number;
  humidity_pct?: number;
  weather_code?: number;
  observed_at?: string;
}

export interface RemoteFloodSpot {
  id: number;
  name: string;
  name_km: string;
  lat: number;
  lng: number;
  depths_cm: number[];
  elevation_m: number;
  wetland_dist_m: number;
}

export interface RemoteFloodImpactZone {
  id: number;
  name: string;
  name_km: string;
  khan: string;
  lat: number;
  lng: number;
  elevation_m: number;
  local_dep_m: number;
  impact_prob: number;
  impact_pct: number;
  severity: 'Low' | 'Moderate' | 'High' | 'Critical' | string;
  predicted_depth_cm: number;
}

export interface RemoteTrafficSegment {
  name: string;
  highway: string;
  start: [number, number];
  end: [number, number];
  elevation_m: number;
  flood_cm: number;
  congestion: number;
  level: string;
  color: string;
  est_speed_kmh: number;
  moto_share: number;
  tuk_share: number;
  car_share: number;
}

export interface RemoteRouteOption {
  kind: 'dry' | 'fast' | 'alt';
  eta_min: number;
  distance_km: number;
  max_water_cm: number;
  flooded_segments: number;
  avg_congestion: number;
  coordinates: [number, number][];
  segment_congestion: number[];
}

export interface RemotePlace {
  id: number;
  name: string;
  name_km: string;
  category: string;
  subcategory: string;
  sub: string;
  address: string;
  lat: number;
  lng: number;
  elevation_m: number;
}

async function getJson<T>(path: string): Promise<T | null> {
  if (!CONFIG.apiBaseUrl) return null;
  try {
    const res = await fetch(`${CONFIG.apiBaseUrl}${path}`, { headers: authHeaders() });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export const fetchRainNowcast = () => getJson<RainNowcastResponse>('/flood/rain');
export const fetchFloodSpots = () => getJson<RemoteFloodSpot[]>('/flood/spots');
export const fetchFloodImpact = (step = 0) => getJson<RemoteFloodImpactZone[]>(`/flood/impact?step=${step}`);
export const fetchTrafficSegments = (step = 0) => getJson<RemoteTrafficSegment[]>(`/traffic/segments?step=${step}`);
export const searchLivePlaces = (query: string, limit = 25) =>
  getJson<RemotePlace[]>(`/places/search?q=${encodeURIComponent(query)}&limit=${limit}`);
export const fetchNearbyPlaces = (lat: number, lng: number, category?: string, limit = 25) =>
  getJson<RemotePlace[]>(
    `/places/nearby?lat=${lat}&lng=${lng}&limit=${limit}${category ? `&category=${encodeURIComponent(category)}` : ''}`,
  );

export async function planLiveRoute(body: {
  origin_lat: number;
  origin_lng: number;
  dest_lat: number;
  dest_lng: number;
  vehicle: string;
  step: number;
}): Promise<RemoteRouteOption[] | null> {
  if (!CONFIG.apiBaseUrl) return null;
  try {
    const res = await fetch(`${CONFIG.apiBaseUrl}/routes/plan`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as RemoteRouteOption[];
  } catch {
    return null;
  }
}

function getTelemetrySessionId(): string {
  try {
    const existing = sessionStorage.getItem('chrok-sid');
    if (existing) return existing;
    const id = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('chrok-sid', id);
    return id;
  } catch {
    return 's-anon';
  }
}

/** Non-blocking real user action tracking stored in PostgreSQL + Redis on Railway. */
export function trackUserAction(
  action: string,
  payload: Record<string, unknown> = {},
  coords?: [number, number] | null,
): void {
  if (!CONFIG.apiBaseUrl) return;
  try {
    void fetch(`${CONFIG.apiBaseUrl}/events/track`, {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      keepalive: true,
      body: JSON.stringify({
        session_id: getTelemetrySessionId(),
        action,
        lat: coords ? coords[0] : null,
        lng: coords ? coords[1] : null,
        payload,
      }),
    }).catch(() => {});
  } catch {
    /* Never block UI on telemetry errors. */
  }
}
