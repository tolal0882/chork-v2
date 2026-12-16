mod config;
mod models;
mod routes;
mod services;

use std::net::SocketAddr;
use tower_http::cors::{Any, CorsLayer};

use crate::config::Config;

#[tokio::main]
async fn main() {
    tracing_subscriber::fmt::init();
    let cfg = Config::from_env();

    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    let app = routes::create_router(cfg.clone()).layer(cors);
    let addr = SocketAddr::from(([0, 0, 0, 0], cfg.port));
    tracing::info!("Chrok Rust backend listening on http://{addr}");

    let listener = tokio::net::TcpListener::bind(addr).await.expect("bind port");
    axum::serve(listener, app).await.expect("serve axum");
}
