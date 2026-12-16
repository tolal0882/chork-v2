use std::{cmp::Ordering, collections::BinaryHeap};

use crate::{
    models::route::RouteOption,
    services::{flood_model::predict_depth_cm, traffic_model::predict_traffic},
    state::AppState,
};

#[derive(Copy, Clone, PartialEq)]
struct StateNode {
    cost: f64,
    node: usize,
}

impl Eq for StateNode {}
impl Ord for StateNode {
    fn cmp(&self, other: &Self) -> Ordering {
        other.cost.partial_cmp(&self.cost).unwrap_or(Ordering::Equal)
    }
}
impl PartialOrd for StateNode {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

pub fn vehicle_clearance_cm(vehicle: &str) -> i32 {
    match vehicle {
        "walk" => 15,
        "moto" => 12,
        "tuk" => 18,
        "car" => 25,
        "truck" => 38,
        _ => 12,
    }
}

/// Returns None if the vehicle cannot legally/physically use this road class,
/// or Some(penalty_multiplier) reflecting road width & suitability.
fn vehicle_road_factor(vehicle: &str, hw: &str) -> Option<f64> {
    match vehicle {
        "walk" => match hw {
            "motorway" => None,
            "footway" | "pedestrian" | "path" | "living_street" => Some(0.92),
            "residential" | "service" => Some(0.98),
            _ => Some(1.05),
        },
        "moto" => match hw {
            "footway" | "pedestrian" | "path" => None,
            "residential" | "living_street" | "unclassified" => Some(0.88),
            "service" | "track" => Some(1.05),
            _ => Some(1.0),
        },
        "tuk" => match hw {
            "footway" | "pedestrian" | "path" => None,
            "service" | "track" | "living_street" => Some(1.8),
            "residential" | "unclassified" => Some(1.15),
            _ => Some(1.0),
        },
        "car" => match hw {
            "footway" | "pedestrian" | "path" => None,
            "track" | "living_street" => Some(18.0),
            "service" => Some(12.0),
            "residential" | "unclassified" => Some(1.85),
            "tertiary" => Some(1.1),
            _ => Some(1.0), // motorway, trunk, primary, secondary
        },
        "truck" => match hw {
            "footway" | "pedestrian" | "path" | "living_street" | "track" => None,
            "service" => Some(35.0),
            "residential" | "unclassified" => Some(4.5),
            "tertiary" => Some(1.35),
            _ => Some(1.0),
        },
        _ => vehicle_road_factor("moto", hw),
    }
}

fn nearest_accessible_node(state: &AppState, lat: f64, lng: f64, vehicle: &str) -> usize {
    let mut best_idx = 0;
    let mut best_d2 = f64::INFINITY;
    for (i, n) in state.nodes.iter().enumerate() {
        // Avoid snapping onto disconnected dead-end footpaths or isolated 1-edge islands
        if state.adj[i].len() < 2 {
            continue;
        }
        let ok = state.adj[i].iter().any(|&(_, eidx)| {
            let hw = state.edges[eidx].hw.as_str();
            if vehicle == "walk" && (hw == "footway" || hw == "path" || hw == "pedestrian") {
                return false;
            }
            vehicle_road_factor(vehicle, hw).is_some()
        });
        if !ok {
            continue;
        }
        let d2 = (n[0] - lat).powi(2) + (n[1] - lng).powi(2);
        if d2 < best_d2 {
            best_d2 = d2;
            best_idx = i;
        }
    }
    best_idx
}

fn run_dijkstra(
    state: &AppState,
    start: usize,
    goal: usize,
    rain_mm_hr: f64,
    rain_3h: f64,
    vehicle: &str,
    step: usize,
    avoid_flood: bool,
) -> Option<RouteOption> {
    let n = state.nodes.len();
    let mut dist = vec![f64::INFINITY; n];
    let mut prev: Vec<Option<(usize, usize)>> = vec![None; n];
    let mut heap = BinaryHeap::new();
    let clearance = vehicle_clearance_cm(vehicle);

    dist[start] = 0.0;
    heap.push(StateNode { cost: 0.0, node: start });

    while let Some(StateNode { cost, node }) = heap.pop() {
        if node == goal {
            break;
        }
        if cost > dist[node] {
            continue;
        }
        for &(next, edge_idx) in &state.adj[node] {
            let edge = &state.edges[edge_idx];
            let Some(road_factor) = vehicle_road_factor(vehicle, &edge.hw) else {
                continue;
            };
            let flood_cm = predict_depth_cm(state, edge.elev_m, edge.dep_m, 1500.0, 1.2, 1.8, rain_mm_hr, rain_3h, 1.0);
            let (_cong, speed_ratio) =
                predict_traffic(state, &edge.hw, edge.cbd_km, edge.moto_share, rain_mm_hr, flood_cm, step);

            let base_kmh = if vehicle == "walk" {
                5.0
            } else if vehicle == "truck" {
                edge.speed_kmh.min(40.0)
            } else {
                edge.speed_kmh
            };
            let eff_speed_mps = (base_kmh * speed_ratio).max(4.5) / 3.6;
            let mut weight = (edge.len_m / eff_speed_mps) * road_factor;

            if avoid_flood && flood_cm >= clearance {
                weight *= 30.0;
            } else if avoid_flood && flood_cm > 0 {
                weight *= 1.0 + (flood_cm as f64) * 0.25;
            }

            let next_cost = cost + weight;
            if next_cost < dist[next] {
                dist[next] = next_cost;
                prev[next] = Some((node, edge_idx));
                heap.push(StateNode { cost: next_cost, node: next });
            }
        }
    }

    if !dist[goal].is_finite() {
        return None;
    }

    let mut path_nodes = vec![goal];
    let mut seg_congestions = Vec::new();
    let mut total_m = 0.0;
    let mut total_sec = 0.0;
    let mut max_water = 0;
    let mut flooded_segs = 0;
    let mut cur = goal;

    while let Some((p, edge_idx)) = prev[cur] {
        let edge = &state.edges[edge_idx];
        let flood_cm = predict_depth_cm(state, edge.elev_m, edge.dep_m, 1500.0, 1.2, 1.8, rain_mm_hr, rain_3h, 1.0);
        let (cong, speed_ratio) =
            predict_traffic(state, &edge.hw, edge.cbd_km, edge.moto_share, rain_mm_hr, flood_cm, step);
        let base_kmh = if vehicle == "walk" { 5.0 } else { edge.speed_kmh };
        let eff_speed_mps = (base_kmh * speed_ratio).max(4.5) / 3.6;
        total_m += edge.len_m;
        total_sec += edge.len_m / eff_speed_mps;
        if flood_cm > max_water {
            max_water = flood_cm;
        }
        if flood_cm >= clearance {
            flooded_segs += 1;
        }
        seg_congestions.push(cong);
        path_nodes.push(p);
        cur = p;
    }
    path_nodes.reverse();
    seg_congestions.reverse();

    let avg_congestion = if seg_congestions.is_empty() {
        0.0
    } else {
        ((seg_congestions.iter().sum::<f64>() / seg_congestions.len() as f64) * 100.0).round() / 100.0
    };

    let coordinates: Vec<[f64; 2]> = path_nodes
        .into_iter()
        .map(|idx| {
            let pt = state.nodes[idx];
            [pt[1], pt[0]]
        })
        .collect();

    Some(RouteOption {
        kind: if avoid_flood { "dry" } else { "fast" }.to_string(),
        eta_min: ((total_sec / 60.0).ceil() as u32).max(1),
        distance_km: ((total_m / 1000.0) * 100.0).round() / 100.0,
        max_water_cm: max_water,
        flooded_segments: flooded_segs,
        avg_congestion,
        coordinates,
        segment_congestion: seg_congestions,
    })
}

pub fn plan_routes(
    state: &AppState,
    origin_lat: f64,
    origin_lng: f64,
    dest_lat: f64,
    dest_lng: f64,
    vehicle: &str,
    step: usize,
    rain_mm_hr: f64,
    rain_3h: f64,
) -> Vec<RouteOption> {
    let start = nearest_accessible_node(state, origin_lat, origin_lng, vehicle);
    let goal = nearest_accessible_node(state, dest_lat, dest_lng, vehicle);
    let mut out = Vec::new();
    if let Some(dry) = run_dijkstra(state, start, goal, rain_mm_hr, rain_3h, vehicle, step, true) {
        out.push(dry);
    }
    if let Some(fast) = run_dijkstra(state, start, goal, rain_mm_hr, rain_3h, vehicle, step, false) {
        out.push(fast);
    }
    out
}
