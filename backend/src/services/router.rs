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
        _ => 12,
    }
}

fn nearest_node(nodes: &[[f64; 3]], lat: f64, lng: f64) -> usize {
    let mut best_idx = 0;
    let mut best_d2 = f64::INFINITY;
    for (i, n) in nodes.iter().enumerate() {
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
            let flood_cm = predict_depth_cm(state, edge.elev_m, edge.dep_m, 1500.0, 1.2, 1.8, rain_mm_hr, rain_3h, 1.0);
            let (_cong, speed_ratio) = predict_traffic(state, &edge.hw, edge.cbd_km, edge.moto_share, rain_mm_hr, flood_cm, step);
            let eff_speed_mps = (edge.speed_kmh * speed_ratio).max(5.5) / 3.6;
            let mut weight = edge.len_m / eff_speed_mps;

            if avoid_flood && flood_cm >= clearance {
                weight *= 30.0; // Avoid impassable roads for this vehicle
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
    let mut total_m = 0.0;
    let mut total_sec = 0.0;
    let mut max_water = 0;
    let mut flooded_segs = 0;
    let mut cur = goal;

    while let Some((p, edge_idx)) = prev[cur] {
        let edge = &state.edges[edge_idx];
        let flood_cm = predict_depth_cm(state, edge.elev_m, edge.dep_m, 1500.0, 1.2, 1.8, rain_mm_hr, rain_3h, 1.0);
        let (_cong, speed_ratio) = predict_traffic(state, &edge.hw, edge.cbd_km, edge.moto_share, rain_mm_hr, flood_cm, step);
        let eff_speed_mps = (edge.speed_kmh * speed_ratio).max(5.5) / 3.6;
        total_m += edge.len_m;
        total_sec += edge.len_m / eff_speed_mps;
        if flood_cm > max_water {
            max_water = flood_cm;
        }
        if flood_cm >= clearance {
            flooded_segs += 1;
        }
        path_nodes.push(p);
        cur = p;
    }
    path_nodes.reverse();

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
        coordinates,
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
    let start = nearest_node(&state.nodes, origin_lat, origin_lng);
    let goal = nearest_node(&state.nodes, dest_lat, dest_lng);
    let mut out = Vec::new();
    if let Some(dry) = run_dijkstra(state, start, goal, rain_mm_hr, rain_3h, vehicle, step, true) {
        out.push(dry);
    }
    if let Some(fast) = run_dijkstra(state, start, goal, rain_mm_hr, rain_3h, vehicle, step, false) {
        out.push(fast);
    }
    out
}
