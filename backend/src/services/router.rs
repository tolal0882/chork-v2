use std::{
    cmp::Ordering,
    collections::{BinaryHeap, HashSet},
};

use crate::{
    models::route::RouteOption,
    services::{flood_model::predict_depth_cm, traffic_model::predict_traffic},
    state::AppState,
};

#[derive(Copy, Clone, PartialEq)]
struct AStarNode {
    f_score: f64, // g + h
    g_score: f64,
    node: usize,
}

impl Eq for AStarNode {}
impl Ord for AStarNode {
    fn cmp(&self, other: &Self) -> Ordering {
        other.f_score.partial_cmp(&self.f_score).unwrap_or(Ordering::Equal)
    }
}
impl PartialOrd for AStarNode {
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

fn max_vehicle_speed_mps(vehicle: &str) -> f64 {
    match vehicle {
        "walk" => 6.0 / 3.6,
        "truck" => 45.0 / 3.6,
        _ => 60.0 / 3.6,
    }
}

/// Fast equirectangular distance (meters) for A* admissible heuristic at Phnom Penh latitude (~11.55°N).
fn approx_dist_m(lat1: f64, lng1: f64, lat2: f64, lng2: f64) -> f64 {
    let dy = (lat2 - lat1) * 111_132.0;
    let dx = (lng2 - lng1) * 108_880.0;
    (dx * dx + dy * dy).sqrt()
}

/// Bearing in degrees (-180..180) from point a -> point b.
fn bearing_deg(lat1: f64, lng1: f64, lat2: f64, lng2: f64) -> f64 {
    let dy = (lat2 - lat1) * 111_132.0;
    let dx = (lng2 - lng1) * 108_880.0;
    dx.atan2(dy).to_degrees()
}

/// Turn penalty in seconds (Cambodia right-hand traffic: left turns cross oncoming lanes).
fn turn_penalty_sec(prev_bearing: f64, next_bearing: f64, vehicle: &str) -> f64 {
    let mut delta = next_bearing - prev_bearing;
    while delta > 180.0 {
        delta -= 360.0;
    }
    while delta < -180.0 {
        delta += 360.0;
    }
    let abs_d = delta.abs();
    if abs_d < 25.0 {
        return 0.0; // straight
    }
    if abs_d >= 150.0 {
        // U-turn penalty
        return match vehicle {
            "walk" => 1.0,
            "moto" => 25.0,
            "tuk" => 45.0,
            _ => 90.0,
        };
    }
    if delta < 0.0 {
        // Left turn across oncoming traffic
        match vehicle {
            "walk" => 1.0,
            "moto" => 5.0,
            "tuk" => 8.0,
            "car" => 12.0,
            _ => 16.0,
        }
    } else {
        // Right turn
        match vehicle {
            "walk" => 0.5,
            "moto" => 2.5,
            "tuk" => 4.0,
            _ => 5.0,
        }
    }
}

fn hw_features(hw: &str) -> (f64, f64) {
    match hw {
        "motorway" => (1.00, 0.0),
        "trunk" => (0.92, 0.0),
        "primary" => (0.82, 0.0),
        "secondary" => (0.68, 0.0),
        "tertiary" => (0.55, 0.15),
        "unclassified" => (0.42, 0.50),
        "residential" => (0.38, 0.55),
        "living_street" => (0.28, 0.85),
        "service" => (0.25, 0.90),
        "track" => (0.20, 0.95),
        "footway" | "pedestrian" => (0.15, 1.00),
        "path" => (0.12, 1.00),
        _ => (0.38, 0.50),
    }
}

fn vehicle_size(vehicle: &str) -> f64 {
    match vehicle {
        "walk" => 0.00,
        "moto" => 0.25,
        "tuk" => 0.50,
        "car" => 0.75,
        "truck" => 1.00,
        _ => 0.25,
    }
}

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
            "residential" | "living_street" | "unclassified" => Some(0.90),
            "service" | "track" => Some(1.10),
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
            _ => Some(1.0),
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
        if !state.main_component[i] || state.adj[i].len() < 2 {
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

fn run_astar(
    state: &AppState,
    start: usize,
    goal: usize,
    rain_mm_hr: f64,
    rain_3h: f64,
    vehicle: &str,
    step: usize,
    avoid_flood: bool,
    kind_label: &str,
    penalized_edges: Option<&HashSet<usize>>,
    penalty_mult: f64,
) -> Option<(RouteOption, Vec<usize>)> {
    let n = state.nodes.len();
    let goal_pt = state.nodes[goal];
    let max_spd = max_vehicle_speed_mps(vehicle);
    let clearance = vehicle_clearance_cm(vehicle);

    let mut g_best = vec![f64::INFINITY; n];
    let mut prev: Vec<Option<(usize, usize)>> = vec![None; n];
    let mut heap = BinaryHeap::new();

    g_best[start] = 0.0;
    let h0 = approx_dist_m(state.nodes[start][0], state.nodes[start][1], goal_pt[0], goal_pt[1]) / max_spd;
    heap.push(AStarNode { f_score: h0, g_score: 0.0, node: start });

    while let Some(AStarNode { g_score, node, .. }) = heap.pop() {
        if node == goal {
            break;
        }
        if g_score > g_best[node] {
            continue;
        }
        let cur_pt = state.nodes[node];
        let incoming = prev[node].map(|(p, eidx)| {
            let p_pt = state.nodes[p];
            (bearing_deg(p_pt[0], p_pt[1], cur_pt[0], cur_pt[1]), state.edges[eidx].hw.as_str())
        });

        for &(next, edge_idx) in &state.adj[node] {
            let edge = &state.edges[edge_idx];
            if vehicle_road_factor(vehicle, &edge.hw).is_none() {
                continue;
            }
            let flood_cm = predict_depth_cm(state, edge.elev_m, edge.dep_m, 1500.0, 1.2, 1.8, rain_mm_hr, rain_3h, 1.0);
            let (cong, _speed_ratio) =
                predict_traffic(state, &edge.hw, edge.cbd_km, edge.moto_share, rain_mm_hr, flood_cm, step);

            // Model 5 (route_cost_mlp_v1): learned per-edge traversal cost across all 56,490 Phnom Penh roads
            let (hw_rank, is_narrow) = hw_features(&edge.hw);
            let pred_log = state
                .route_cost_mlp
                .predict(&[
                    hw_rank,
                    is_narrow,
                    edge.elev_m,
                    edge.dep_m,
                    edge.cbd_km,
                    edge.speed_kmh,
                    cong,
                    flood_cm as f64,
                    vehicle_size(vehicle),
                    if avoid_flood { 1.0 } else { 0.0 },
                ])
                .first()
                .copied()
                .unwrap_or(2.8);
            let sec_per_100m = pred_log.exp_m1().clamp(4.0, 600.0);
            let mut weight = (edge.len_m / 100.0) * sec_per_100m;

            // Turn & road-hierarchy switch penalties
            if let Some((prev_b, prev_hw)) = incoming {
                let next_pt = state.nodes[next];
                let next_b = bearing_deg(cur_pt[0], cur_pt[1], next_pt[0], next_pt[1]);
                weight += turn_penalty_sec(prev_b, next_b, vehicle);
                if (vehicle == "car" || vehicle == "truck")
                    && matches!(prev_hw, "trunk" | "primary" | "secondary")
                    && matches!(edge.hw.as_str(), "residential" | "service" | "living_street")
                {
                    weight += 8.0;
                }
            }

            if avoid_flood && flood_cm >= clearance {
                weight *= 4.0;
            }

            // Penalty-based alternative route diversification
            if let Some(pen) = penalized_edges {
                if pen.contains(&edge_idx) {
                    weight *= penalty_mult;
                }
            }

            let next_g = g_score + weight;
            if next_g < g_best[next] {
                g_best[next] = next_g;
                prev[next] = Some((node, edge_idx));
                let next_pt = state.nodes[next];
                let h = approx_dist_m(next_pt[0], next_pt[1], goal_pt[0], goal_pt[1]) / max_spd;
                heap.push(AStarNode {
                    f_score: next_g + h,
                    g_score: next_g,
                    node: next,
                });
            }
        }
    }

    if !g_best[goal].is_finite() {
        return None;
    }

    let mut path_nodes = vec![goal];
    let mut used_edges = Vec::new();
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
        used_edges.push(edge_idx);
        seg_congestions.push(cong);
        path_nodes.push(p);
        cur = p;
    }
    path_nodes.reverse();
    used_edges.reverse();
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

    Some((
        RouteOption {
            kind: kind_label.to_string(),
            eta_min: ((total_sec / 60.0).ceil() as u32).max(1),
            distance_km: ((total_m / 1000.0) * 100.0).round() / 100.0,
            max_water_cm: max_water,
            flooded_segments: flooded_segs,
            avg_congestion,
            coordinates,
            segment_congestion: seg_congestions,
        },
        used_edges,
    ))
}

/// Fraction of candidate edges that already appear in an existing route (0.0 = completely distinct, 1.0 = identical).
fn edge_overlap_ratio(candidate: &[usize], existing: &HashSet<usize>) -> f64 {
    if candidate.is_empty() {
        return 1.0;
    }
    let shared = candidate.iter().filter(|e| existing.contains(e)).count();
    (shared as f64) / (candidate.len() as f64)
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
    let mut penalty_set = HashSet::new();
    let mut route_edge_sets: Vec<HashSet<usize>> = Vec::new();
    let mut base_dist_km = 0.0_f64;

    // Route 1: Best / Driest neural route across all vehicle-accessible roads
    if let Some((dry, used)) = run_astar(
        state,
        start,
        goal,
        rain_mm_hr,
        rain_3h,
        vehicle,
        step,
        true,
        "dry",
        None,
        1.0,
    ) {
        base_dist_km = dry.distance_km.max(0.15);
        let set1: HashSet<usize> = used.iter().copied().collect();
        if used.len() > 6 {
            for &e in &used[2..used.len() - 2] {
                penalty_set.insert(e);
            }
        }
        route_edge_sets.push(set1);
        out.push(dry);
    }

    // Route 2: Fastest distinct corridor — only include if genuinely distinct (<72% overlap) & reasonable detour
    let pen1 = if penalty_set.is_empty() { None } else { Some(&penalty_set) };
    if let Some((fast, used2)) = run_astar(
        state,
        start,
        goal,
        rain_mm_hr,
        rain_3h,
        vehicle,
        step,
        false,
        "fast",
        pen1,
        1.52,
    ) {
        let max_overlap = route_edge_sets
            .iter()
            .map(|s| edge_overlap_ratio(&used2, s))
            .fold(0.0_f64, f64::max);
        let detour_ok = fast.distance_km <= base_dist_km * 1.48 + 0.4;
        if max_overlap < 0.72 && detour_ok {
            let set2: HashSet<usize> = used2.iter().copied().collect();
            if used2.len() > 6 {
                for &e in &used2[2..used2.len() - 2] {
                    penalty_set.insert(e);
                }
            }
            route_edge_sets.push(set2);
            out.push(fast);
        }
    }

    // Route 3: Balanced 3rd corridor — only include if genuinely distinct from BOTH Route 1 & Route 2
    if out.len() >= 2 {
        let pen2 = if penalty_set.is_empty() { None } else { Some(&penalty_set) };
        if let Some((alt, used3)) = run_astar(
            state,
            start,
            goal,
            rain_mm_hr,
            rain_3h,
            vehicle,
            step,
            true,
            "alt",
            pen2,
            1.72,
        ) {
            let max_overlap = route_edge_sets
                .iter()
                .map(|s| edge_overlap_ratio(&used3, s))
                .fold(0.0_f64, f64::max);
            let detour_ok = alt.distance_km <= base_dist_km * 1.55 + 0.5;
            if max_overlap < 0.72 && detour_ok {
                out.push(alt);
            }
        }
    }

    out
}
