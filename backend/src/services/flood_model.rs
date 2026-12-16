use crate::state::{AppState, ImpactZoneSeed};

/// Predict flood water depth (cm) using the trained 3-layer ReLU Flood Depth MLP.
pub fn predict_depth_cm(
    state: &AppState,
    elevation_m: f64,
    local_dep_m: f64,
    wetland_dist_m: f64,
    waterway_dist_km: f64,
    flood2013_dist_km: f64,
    rain_now: f64,
    rain_3h: f64,
    basin_factor: f64,
) -> i32 {
    if rain_now < 0.4 && rain_3h < 2.0 {
        return 0;
    }
    let out = state.flood_mlp.predict(&[
        elevation_m,
        local_dep_m,
        wetland_dist_m / 1000.0,
        waterway_dist_km,
        flood2013_dist_km,
        rain_now,
        rain_3h,
        basin_factor,
    ]);
    out.first().copied().unwrap_or(0.0).round().clamp(0.0, 90.0) as i32
}

/// Predict probability (0..1) and severity label that a Phnom Penh zone will be impacted by rainfall.
pub fn predict_impact_risk(
    state: &AppState,
    zone: &ImpactZoneSeed,
    rain_now: f64,
    rain_3h: f64,
) -> (f64, &'static str) {
    let out = state.impact_mlp.predict(&[
        zone.elevation_m,
        zone.local_dep_m,
        zone.slope_deg,
        zone.waterway_dist_km,
        zone.wetland_dist_km,
        zone.flood2013_dist_km,
        zone.impervious,
        rain_now,
        rain_3h,
    ]);
    let prob = ((out.first().copied().unwrap_or(0.05).clamp(0.01, 0.99)) * 100.0).round() / 100.0;
    let severity = if prob >= 0.75 {
        "Critical"
    } else if prob >= 0.50 {
        "High"
    } else if prob >= 0.25 {
        "Moderate"
    } else {
        "Low"
    };
    (prob, severity)
}
