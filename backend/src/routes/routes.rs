use axum::{extract::State, Json};

use crate::{
    models::route::{RouteOption, RouteRequest},
    services::{router::plan_routes, weather::get_rain_nowcast},
    state::AppState,
};

pub async fn plan(State(state): State<AppState>, Json(payload): Json<RouteRequest>) -> Json<Vec<RouteOption>> {
    let rain = get_rain_nowcast(&state).await;
    let rain_mm = rain
        .steps_mm_per_hr
        .get(payload.step.min(3))
        .copied()
        .unwrap_or(rain.mm_per_hr);

    let routes = plan_routes(
        &state,
        payload.origin_lat,
        payload.origin_lng,
        payload.dest_lat,
        payload.dest_lng,
        &payload.vehicle,
        rain_mm,
    );
    Json(routes)
}
