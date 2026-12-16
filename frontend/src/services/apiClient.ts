import { CONFIG } from '../config';

export interface RainNowcastResponse {
  mm_per_hr: number;
  steps_mm_per_hr: number[];
}

export async function fetchRainNowcast(): Promise<RainNowcastResponse | null> {
  if (!CONFIG.apiBaseUrl) return null;
  const res = await fetch(`${CONFIG.apiBaseUrl}/flood/rain`);
  if (!res.ok) return null;
  return (await res.json()) as RainNowcastResponse;
}
