use axum::Json;
use serde_json::Value;

pub async fn search() -> Json<Vec<Value>> {
    // TODO: Query PostGIS places & shelters.
    Json(vec![])
}
