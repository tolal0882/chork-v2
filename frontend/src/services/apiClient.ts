import { CONFIG } from '../config';

export interface RainNowcastResponse {
  mm_per_hr: number;
  steps_mm_per_hr: number[];
  model_next_hour_mm_hr: number;
  source: string;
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

async function getJson<T>(path: string): Promise<T | null> {
  if (!CONFIG.apiBaseUrl) return null;
  try {
    const res = await fetch(`${CONFIG.apiBaseUrl}${path}`);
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
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) return null;
    return (await res.json()) as RemoteRouteOption[];
  } catch {
    return null;
  }
}
