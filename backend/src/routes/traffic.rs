use axum::{
    extract::{Query, State},
    Json,
};
use serde::Deserialize;

use crate::{
    services::{
        flood_model::predict_depth_cm,
        traffic_model::{predict_traffic, traffic_color, TrafficSegmentOut},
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
    let rain_3h = rain_mm * (1.2 + 0.35 * (step as f64));

    let out = state
        .edges
        .iter()
        .enumerate()
        .filter(|(idx, e)| {
            (e.hw == "trunk" || e.hw == "primary" || (e.hw == "secondary" && idx % 2 == 0)) && e.len_m >= 35.0
        })
        .take(550)
        .map(|(_, e)| {
            let p1 = state.nodes[e.u];
            let p2 = state.nodes[e.v];
            let flood_cm = predict_depth_cm(&state, e.elev_m, e.dep_m, 1500.0, 1.2, 1.8, rain_mm, rain_3h, 1.0);
            let (congestion, speed_ratio) =
                predict_traffic(&state, &e.hw, e.cbd_km, e.moto_share, rain_mm, flood_cm, step);
            let (level, color) = traffic_color(congestion);
            let est_speed_kmh = ((e.speed_kmh * speed_ratio).max(5.5) * 10.0).round() / 10.0;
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
                level: level.to_string(),
                color: color.to_string(),
                est_speed_kmh,
                moto_share: e.moto_share,
                tuk_share,
                car_share,
            }
        })
        .collect();

    Json(out)
}
