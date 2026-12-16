mod config;
mod models;
mod routes;
mod services;
mod state;

use std::{net::SocketAddr, time::Duration};
use tower_http::cors::{Any, CorsLayer};

use crate::{config::Config, state::AppState};

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt::init();
    let cfg = Config::from_env();
    let app_state = AppState::load(cfg.clone()).await;

    // Live 15-second background prediction & online calibration loop
    let bg_state = app_state.clone();
    tokio::spawn(async move {
        let mut ticker = tokio::time::interval(Duration::from_secs(15));
        loop {
            ticker.tick().await;
            let rain = services::weather::refresh_rain_nowcast(&bg_state).await;
            let tick = bg_state.record_live_tick();
            // Persist a rainfall snapshot to PostgreSQL every 5 minutes (20 ticks)
            if tick == 1 || tick % 20 == 0 {
                if let Some(ref pool) = bg_state.db {
                    let bias = *bg_state.online_rain_bias.read().await;
                    let _ = sqlx::query(
                        "INSERT INTO rainfall_logs (mm_per_hr, next_hour_mm_hr, bias_mm_hr, source) VALUES ($1, $2, $3, $4)",
                    )
                    .bind(rain.mm_per_hr)
                    .bind(rain.model_next_hour_mm_hr)
                    .bind(bias)
                    .bind(&rain.source)
                    .execute(pool)
                    .await;
                }
                tracing::info!(
                    "Live 15s ML tick #{tick}: rain={} mm/hr (source={})",
                    rain.mm_per_hr,
                    rain.source
                );
            }
        }
    });

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let edge_count = app_state.edges.len();
    let train_hours = app_state.rainfall_model.training_hours;
    let app = routes::create_router(app_state).layer(cors);
    let addr = SocketAddr::from(([0, 0, 0, 0], cfg.port));
    tracing::info!(
        "Chrok Rust backend listening on http://{addr} ({edge_count} road edges, {train_hours} training hours)"
    );

    let listener = tokio::net::TcpListener::bind(addr).await.expect("bind port");
    axum::serve(listener, app).await.expect("serve axum");
}
