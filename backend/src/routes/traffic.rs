use axum::{
    extract::{Query, State},
    Json,
};
use serde::Deserialize;

use crate::{
    services::{
        flood_model::predict_depth_cm,
        traffic_model::{estimate_congestion, TrafficSegmentOut},
        weather::get_rain_nowcast,
    },
    state::AppState,
};

#[derive(Deserialize)]
pub struct TrafficParams {
    pub step: Option<usize>,
}

pub async fn segments(State(state): State<AppState>, Query(params): Query<TrafficParams>) -> Json<Vec<TrafficSegmentOut>> {
    let step = params.step.unwrap_or(0).min(3);
    let rain = get_rain_nowcast(&state).await;
    let rain_mm = rain.steps_mm_per_hr.get(step).copied().unwrap_or(rain.mm_per_hr);

    let out = state
        .edges
        .iter()
        .filter(|e| e.hw == "trunk" || e.hw == "primary")
        .take(120)
        .map(|e| {
            let p1 = state.nodes[e.u];
            let p2 = state.nodes[e.v];
            let flood_cm = predict_depth_cm(e.elev_m, 1500.0, rain_mm, 1.0);
            let congestion = estimate_congestion(&state, &e.hw, rain_mm, flood_cm);
            let est_speed_kmh = ((e.speed_kmh * (1.0 - 0.55 * congestion)).max(6.0) * 10.0).round() / 10.0;
            let tuk_share = 0.11;
            let car_share = ((1.0 - e.moto_share - tuk_share).max(0.05) * 100.0).round() / 100.0;

            TrafficSegmentOut {
                name: e.name.clone(),
                highway: e.hw.clone(),
                start: [p1[1], p1[0]],
                end: [p2[1], p2[0]],
                elevation_m: e.elev_m,
                flood_cm,
                congestion,
                est_speed_kmh,
                moto_share: e.moto_share,
                tuk_share,
                car_share,
            }
        })
        .collect();

    Json(out)
}
