use serde::{Deserialize, Serialize};

#[derive(Clone, Serialize, Deserialize)]
pub struct RainNowcast {
    pub mm_per_hr: f64,
    pub steps_mm_per_hr: Vec<f64>,
    pub model_next_hour_mm_hr: f64,
    pub source: String,
}

#[derive(Serialize)]
pub struct FloodSpot {
    pub id: i64,
    pub name: String,
    pub name_km: String,
    pub lat: f64,
    pub lng: f64,
    pub depths_cm: Vec<i32>,
    pub elevation_m: f64,
    pub wetland_dist_m: f64,
}
