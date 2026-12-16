use std::f64::consts::PI;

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
    pub level: String,
    pub color: String,
    pub est_speed_kmh: f64,
    pub moto_share: f64,
    pub tuk_share: f64,
    pub car_share: f64,
}

pub fn hw_rank(highway: &str) -> f64 {
    match highway {
        "motorway" => 1.0,
        "trunk" => 0.90,
        "primary" => 0.75,
        "secondary" => 0.55,
        _ => 0.35,
    }
}

pub fn traffic_color(congestion: f64) -> (&'static str, &'static str) {
    if congestion >= 0.78 {
        ("severe", "#DC2626")
    } else if congestion >= 0.62 {
        ("heavy", "#F97316")
    } else if congestion >= 0.44 {
        ("moderate", "#F59E0B")
    } else {
        ("smooth", "#22C55E")
    }
}

/// Predict live congestion (0..1) and speed ratio (0.14..1.0) using our trained Traffic MLP.
pub fn predict_traffic(
    state: &AppState,
    highway: &str,
    cbd_km: f64,
    moto_share: f64,
    rain_mm_hr: f64,
    flood_cm: i32,
    step: usize,
) -> (f64, f64) {
    let (base_hour, _, is_weekend) = AppState::phnom_penh_time();
    let step_hours = match step {
        1 => 0.25,
        2 => 0.50,
        3 => 0.75,
        4 => 1.00,
        _ => 0.0,
    };
    let hour = (base_hour + step_hours) % 24.0;
    let step_norm = ((step as f64) / 4.0).min(1.0);

    let out = state.traffic_mlp.predict(&[
        (2.0 * PI * hour / 24.0).sin(),
        (2.0 * PI * hour / 24.0).cos(),
        if is_weekend { 1.0 } else { 0.0 },
        hw_rank(highway),
        cbd_km,
        moto_share,
        rain_mm_hr,
        flood_cm as f64,
        step_norm,
    ]);

    let congestion = ((out.first().copied().unwrap_or(0.35).clamp(0.06, 0.99)) * 100.0).round() / 100.0;
    let speed_ratio = ((out.get(1).copied().unwrap_or(0.65).clamp(0.14, 1.0)) * 100.0).round() / 100.0;
    (congestion, speed_ratio)
}
