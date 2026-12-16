use axum::{extract::State, Json};
use serde_json::{json, Value};

use crate::state::AppState;

pub async fn health(State(state): State<AppState>) -> Json<Value> {
    let (hour, month, is_weekend) = AppState::phnom_penh_time();
    Json(json!({
        "status": "ok",
        "engine": "rust-axum-mlp",
        "router": "neural-astar-turn-penalties-alt-routes",
        "models": [
            "rainfall_mlp_v1",
            "flood_depth_mlp_v1",
            "traffic_mlp_v1",
            "impact_mlp_v1",
            "route_cost_mlp_v1"
        ],
        "impact_zones": state.impact_zones.len(),
        "training_hours": state.rainfall_model.training_hours,
        "road_nodes": state.nodes.len(),
        "road_edges": state.edges.len(),
        "phnom_penh_hour_utc7": (hour * 10.0).round() / 10.0,
        "month": month,
        "is_weekend": is_weekend,
    }))
}
