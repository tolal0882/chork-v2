use axum::Json;

use crate::models::route::{RouteOption, RouteRequest};

pub async fn plan(Json(_payload): Json<RouteRequest>) -> Json<Vec<RouteOption>> {
    // TODO: Run A* / Dijkstra over Phnom Penh road graph weighted by vehicle_clearance_cm.
    Json(vec![])
}
