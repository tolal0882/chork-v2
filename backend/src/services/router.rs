pub fn vehicle_clearance_cm(vehicle: &str) -> i32 {
    match vehicle {
        "walk" => 15,
        "moto" => 12,
        "tuk" => 18,
        "car" => 25,
        _ => 12,
    }
}

pub fn is_passable(water_depth_cm: i32, vehicle: &str) -> bool {
    water_depth_cm < vehicle_clearance_cm(vehicle)
}
