use axum::{
    extract::{Query, State},
    Json,
};
use serde::{Deserialize, Serialize};

use crate::{
    models::flood::{FloodSpot, RainNowcast},
    services::{
        flood_model::{predict_depth_cm, predict_impact_risk},
        weather::get_rain_nowcast,
    },
    state::AppState,
};

#[derive(Deserialize)]
pub struct ImpactParams {
    pub step: Option<usize>,
    pub rain_mm: Option<f64>,
}

#[derive(Serialize)]
pub struct FloodImpactZoneOut {
    pub id: i64,
    pub name: String,
    pub name_km: String,
    pub khan: String,
    pub lat: f64,
    pub lng: f64,
    pub elevation_m: f64,
    pub local_dep_m: f64,
    pub impact_prob: f64,
    pub impact_pct: u32,
    pub severity: String,
    pub predicted_depth_cm: i32,
}

pub async fn rain_nowcast(State(state): State<AppState>) -> Json<RainNowcast> {
    Json(get_rain_nowcast(&state).await)
}

pub async fn spots(State(state): State<AppState>) -> Json<Vec<FloodSpot>> {
    let rain = get_rain_nowcast(&state).await;
    let rain_steps = [
        rain.steps_mm_per_hr.first().copied().unwrap_or(0.0),
        rain.steps_mm_per_hr.get(1).copied().unwrap_or(0.0),
        rain.steps_mm_per_hr.get(2).copied().unwrap_or(0.0),
        rain.steps_mm_per_hr.get(3).copied().unwrap_or(0.0),
        rain.steps_mm_per_hr.get(4).copied().unwrap_or(rain.model_next_hour_mm_hr),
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

/// Predict and rank which Phnom Penh locations will be most impacted by rainfall.
pub async fn impact(State(state): State<AppState>, Query(params): Query<ImpactParams>) -> Json<Vec<FloodImpactZoneOut>> {
    let step = params.step.unwrap_or(0).min(4);
    let rain = get_rain_nowcast(&state).await;
    let rain_now = params
        .rain_mm
        .unwrap_or_else(|| rain.steps_mm_per_hr.get(step).copied().unwrap_or(rain.mm_per_hr));
    let rain_3h = rain_now * (1.2 + 0.35 * (step as f64));

    let mut zones: Vec<FloodImpactZoneOut> = state
        .impact_zones
        .iter()
        .map(|z| {
            let (prob, sev) = predict_impact_risk(&state, z, rain_now, rain_3h);
            let depth = predict_depth_cm(
                &state,
                z.elevation_m,
                z.local_dep_m,
                z.wetland_dist_km * 1000.0,
                z.waterway_dist_km,
                z.flood2013_dist_km,
                rain_now,
                rain_3h,
                1.0 + z.local_dep_m * 0.08,
            );
            FloodImpactZoneOut {
                id: z.id,
                name: z.name.clone(),
                name_km: z.name_km.clone(),
                khan: z.khan.clone(),
                lat: z.lat,
                lng: z.lng,
                elevation_m: z.elevation_m,
                local_dep_m: z.local_dep_m,
                impact_prob: prob,
                impact_pct: (prob * 100.0).round() as u32,
                severity: sev.to_string(),
                predicted_depth_cm: depth,
            }
        })
        .collect();

    zones.sort_by(|a, b| b.impact_prob.partial_cmp(&a.impact_prob).unwrap_or(std::cmp::Ordering::Equal));
    Json(zones)
}
