use crate::state::AppState;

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
