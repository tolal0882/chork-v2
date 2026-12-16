use serde::Serialize;

#[derive(Serialize)]
pub struct TrafficEstimate {
    pub congestion: f64,
    pub moto_share: f64,
    pub car_share: f64,
}

/// Estimate road congestion (0..1) and vehicle split from highway class, rain, and flood depth.
pub fn estimate_congestion(highway: &str, rain_mm_hr: f64, flood_cm: i32, moto_share: f64) -> TrafficEstimate {
    let base = match highway {
        "trunk" => 0.65,
        "primary" => 0.58,
        "secondary" => 0.45,
        "tertiary" => 0.35,
        _ => 0.25,
    };
    let rain_penalty = (rain_mm_hr * 0.006).min(0.25);
    let flood_penalty = (flood_cm as f64 * 0.015).min(0.35);
    let congestion = ((base + rain_penalty + flood_penalty) * 100.0).round() / 100.0;
    TrafficEstimate {
        congestion: congestion.min(1.0),
        moto_share,
        car_share: ((1.0 - moto_share) * 100.0).round() / 100.0,
    }
}
