use std::env;

#[derive(Clone, Debug)]
pub struct Config {
    pub port: u16,
    pub jwt_secret: String,
    pub database_url: Option<String>,
    pub redis_url: Option<String>,
    pub phnom_penh_lat: f64,
    pub phnom_penh_lng: f64,
}

impl Config {
    pub fn from_env() -> Self {
        Self {
            port: env::var("PORT")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(8000),
            jwt_secret: env::var("JWT_SECRET")
                .unwrap_or_else(|_| "change-me-in-production".to_string()),
            database_url: env::var("DATABASE_URL").ok().filter(|s| !s.trim().is_empty()),
            redis_url: env::var("REDIS_URL").ok().filter(|s| !s.trim().is_empty()),
            phnom_penh_lat: 11.5564,
            phnom_penh_lng: 104.9282,
        }
    }
}
