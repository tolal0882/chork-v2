use axum::{extract::State, http::StatusCode, Json};

use crate::{
    config::Config,
    models::flood::{FloodSpot, RainNowcast},
    services::weather::fetch_rain_nowcast,
};

pub async fn rain_nowcast(State(cfg): State<Config>) -> Result<Json<RainNowcast>, StatusCode> {
    fetch_rain_nowcast(cfg.phnom_penh_lat, cfg.phnom_penh_lng)
        .await
        .map(Json)
        .map_err(|_| StatusCode::BAD_GATEWAY)
}

pub async fn spots() -> Json<Vec<FloodSpot>> {
    // TODO: Query PostGIS flood spots and predict depth using ONNX / flood_model.
    Json(vec![])
}
