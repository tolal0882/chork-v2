use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct RouteRequest {
    pub origin_lat: f64,
    pub origin_lng: f64,
    pub dest_lat: f64,
    pub dest_lng: f64,
    pub vehicle: String,
    pub step: usize,
}

#[derive(Serialize)]
pub struct RouteOption {
    pub kind: String,
    pub eta_min: u32,
    pub distance_km: f64,
    pub max_water_cm: i32,
    pub flooded_segments: u32,
    pub avg_congestion: f64,
    pub coordinates: Vec<[f64; 2]>,
    pub segment_congestion: Vec<f64>,
}
