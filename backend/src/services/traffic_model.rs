use serde::Serialize;

use crate::state::AppState;

#[derive(Serialize)]
pub struct TrafficSegmentOut {
    pub name: String,
    pub highway: String,
    pub start: [f64; 2],
    pub end: [f64; 2],
    pub elevation_m: f64,
    pub flood_cm: i32,
    pub congestion: f64,
    pub est_speed_kmh: f64,
    pub moto_share: f64,
    pub tuk_share: f64,
    pub car_share: f64,
}

pub fn estimate_congestion(state: &AppState, highway: &str, rain_mm_hr: f64, flood_cm: i32) -> f64 {
    let hour = AppState::phnom_penh_hour();
    let rush = *state
        .traffic_model
        .rush_hours_utc7
        .get(&hour.to_string())
        .unwrap_or(&0.5);

    let hw_weight = match highway {
        "motorway" | "trunk" => 0.48,
        "primary" => 0.42,
        "secondary" => 0.32,
        "tertiary" => 0.24,
        _ => 0.18,
    };

    let raw = hw_weight * (0.45 + 0.55 * rush)
        + rain_mm_hr * state.traffic_model.rain_congestion_per_mm_hr
        + (flood_cm as f64) * state.traffic_model.flood_congestion_per_cm;

    ((raw.clamp(0.05, 0.99)) * 100.0).round() / 100.0
}
