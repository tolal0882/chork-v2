pub mod auth;
pub mod events;
pub mod flood;
pub mod health;
pub mod places;
pub mod routes;
pub mod traffic;

use axum::{
    routing::{get, post},
    Router,
};

use crate::state::AppState;

pub fn create_router(state: AppState) -> Router {
    Router::new()
        .route("/health", get(health::health))
        .route("/auth/login", post(auth::login))
        .route("/auth/register", post(auth::register))
        .route("/auth/recover", post(auth::recover))
        .route("/auth/verify", post(auth::verify))
        .route("/auth/reset", post(auth::reset))
        .route("/events/track", post(events::track))
        .route("/events/recent", get(events::recent))
        .route("/flood/rain", get(flood::rain_nowcast))
        .route("/flood/spots", get(flood::spots))
        .route("/flood/impact", get(flood::impact))
        .route("/places/all", get(places::all))
        .route("/places/search", get(places::search))
        .route("/routes/plan", post(routes::plan))
        .route("/traffic/segments", get(traffic::segments))
        .with_state(state)
}
