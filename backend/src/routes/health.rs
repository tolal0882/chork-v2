use axum::{extract::State, Json};
use serde_json::{json, Value};

use crate::state::AppState;

pub async fn health(State(state): State<AppState>) -> Json<Value> {
    Json(json!({
        "status": "ok",
        "engine": "rust-axum",
        "training_hours": state.rainfall_model.training_hours,
        "road_nodes": state.nodes.len(),
        "road_edges": state.edges.len(),
    }))
}
