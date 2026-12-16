/// Estimate flood depth (cm) from SRTM 30m terrain elevation, wetland proximity, and rainfall rate.
pub fn predict_depth_cm(elevation_m: f64, wetland_dist_m: f64, rain_mm_hr: f64, basin_factor: f64) -> i32 {
    if rain_mm_hr < 0.5 {
        return 0;
    }
    let lowland_penalty = (13.0 - elevation_m).max(0.0);
    let wetland_drain = if wetland_dist_m < 1200.0 { 0.85 } else { 1.0 };
    let depth = (rain_mm_hr * 0.85 + lowland_penalty * 1.45 * (rain_mm_hr / 10.0).min(1.5))
        * basin_factor
        * wetland_drain;
    depth.round().max(0.0) as i32
}
