pub mod auth;
pub mod flood;
pub mod health;
pub mod places;
pub mod routes;
pub mod traffic;

use axum::{
    routing::{get, post},
    Router,
};

use crate::config::Config;

pub fn create_router(cfg: Config) -> Router {
    Router::new()
        .route("/health", get(health::health))
        .route("/auth/login", post(auth::login))
        .route("/auth/register", post(auth::register))
        .route("/auth/recover", post(auth::recover))
        .route("/flood/rain", get(flood::rain_nowcast))
        .route("/flood/spots", get(flood::spots))
        .route("/places/search", get(places::search))
        .route("/routes/plan", post(routes::plan))
        .route("/traffic/segments", get(traffic::segments))
        .with_state(cfg)
}
