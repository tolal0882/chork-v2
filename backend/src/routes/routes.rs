use axum::{extract::State, Json};

use crate::{
    models::route::{RouteOption, RouteRequest},
    services::{router::plan_routes, weather::get_rain_nowcast},
    state::AppState,
};

pub async fn plan(State(state): State<AppState>, Json(payload): Json<RouteRequest>) -> Json<Vec<RouteOption>> {
    let step = payload.step.min(3);
    let rain = get_rain_nowcast(&state).await;
    let rain_mm = rain.steps_mm_per_hr.get(step).copied().unwrap_or(rain.mm_per_hr);
    let rain_3h = rain_mm * (1.2 + 0.35 * (step as f64));

    let routes = plan_routes(
        &state,
        payload.origin_lat,
        payload.origin_lng,
        payload.dest_lat,
        payload.dest_lng,
        &payload.vehicle,
        step,
        rain_mm,
        rain_3h,
    );
    Json(routes)
}
