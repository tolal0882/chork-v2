use axum::{extract::State, Json};

use crate::{
    models::flood::{FloodSpot, RainNowcast},
    services::{flood_model::predict_depth_cm, weather::get_rain_nowcast},
    state::AppState,
};

pub async fn rain_nowcast(State(state): State<AppState>) -> Json<RainNowcast> {
    Json(get_rain_nowcast(&state).await)
}

pub async fn spots(State(state): State<AppState>) -> Json<Vec<FloodSpot>> {
    let rain = get_rain_nowcast(&state).await;
    let rain_steps = [
        rain.steps_mm_per_hr.first().copied().unwrap_or(0.0),
        rain.steps_mm_per_hr.get(1).copied().unwrap_or(0.0),
        rain.steps_mm_per_hr.get(2).copied().unwrap_or(0.0),
        rain.steps_mm_per_hr.get(3).copied().unwrap_or(rain.model_next_hour_mm_hr),
    ];

    let out = state
        .pp_data
        .spots
        .iter()
        .map(|s| FloodSpot {
            id: s.id,
            name: s.name.clone(),
            name_km: s.name_km.clone(),
            lat: s.lat,
            lng: s.lng,
            depths_cm: rain_steps
                .iter()
                .enumerate()
                .map(|(idx, &r)| {
                    let rain_3h = r * (1.2 + 0.35 * (idx as f64));
                    predict_depth_cm(
                        &state,
                        s.elevation_m,
                        s.local_dep_m,
                        s.wetland_dist_m,
                        s.waterway_dist_km,
                        s.flood2013_dist_km,
                        r,
                        rain_3h,
                        s.basin_factor,
                    )
                })
                .collect(),
            elevation_m: s.elevation_m,
            wetland_dist_m: s.wetland_dist_m,
        })
        .collect();

    Json(out)
}
