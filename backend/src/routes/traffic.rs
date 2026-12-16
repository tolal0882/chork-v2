use axum::Json;
use serde_json::Value;

pub async fn segments() -> Json<Vec<Value>> {
    // TODO: Return predicted road congestion and moto/car share per segment.
    Json(vec![])
}
