/// Estimate flood depth (cm) from terrain elevation and rainfall rate.
/// Swap this baseline with ONNX Runtime (`ort`) loading `models/flood_depth_model.onnx`.
pub fn predict_depth_cm(elevation_m: f64, rain_mm_hr: f64, basin_factor: f64) -> i32 {
    let lowland_penalty = (12.0 - elevation_m).max(0.0);
    let depth = (rain_mm_hr * 0.45 + lowland_penalty * 1.8) * basin_factor;
    depth.round().max(0.0) as i32
}
