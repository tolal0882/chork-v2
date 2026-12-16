use std::sync::atomic::Ordering;

use axum::{extract::State, Json};
use serde_json::{json, Value};

use crate::state::AppState;

pub async fn health(State(state): State<AppState>) -> Json<Value> {
    let (hour, month, is_weekend) = AppState::phnom_penh_time();
    let live_ticks = state.live_ticks.load(Ordering::Relaxed);
    let last_tick_unix_s = state.last_tick_unix_s.load(Ordering::Relaxed);
    let rain_bias = *state.online_rain_bias.read().await;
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
        "auto_refresh_sec": 15,
        "live_ticks": live_ticks,
        "last_tick_unix_s": last_tick_unix_s,
        "online_rain_bias_mm_hr": rain_bias,
        "postgres_connected": state.db.is_some(),
        "redis_connected": state.redis.is_some(),
        "impact_zones": state.impact_zones.len(),
        "training_hours": state.rainfall_model.training_hours,
        "road_nodes": state.nodes.len(),
        "road_edges": state.edges.len(),
        "phnom_penh_hour_utc7": (hour * 10.0).round() / 10.0,
        "month": month,
        "is_weekend": is_weekend,
    }))
}
