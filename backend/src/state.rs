use serde::{Deserialize, Serialize};
use std::{
    collections::HashMap,
    sync::Arc,
    time::{Instant, SystemTime, UNIX_EPOCH},
};
use tokio::sync::RwLock;

use crate::{
    config::Config,
    models::flood::RainNowcast,
};

#[derive(Clone, Deserialize)]
pub struct RainfallModel {
    pub training_hours: usize,
    pub next_hour_weights: Vec<f64>,
    pub monthly_mean_mm_hr: HashMap<String, f64>,
    pub hourly_mean_mm_hr: HashMap<String, f64>,
}

#[derive(Clone, Deserialize)]
pub struct SpotSeed {
    pub id: i64,
    pub name: String,
    pub name_km: String,
    pub lat: f64,
    pub lng: f64,
    pub basin_factor: f64,
    pub elevation_m: f64,
    pub wetland_dist_m: f64,
}

#[derive(Clone, Deserialize, Serialize)]
pub struct PlaceSeed {
    pub kind: String,
    pub id: i64,
    pub name: String,
    pub name_km: String,
    pub sub: Option<String>,
    pub ty: Option<String>,
    pub lat: f64,
    pub lng: f64,
    pub elevation_m: f64,
}

#[derive(Clone, Deserialize)]
pub struct PhnomPenhData {
    pub spots: Vec<SpotSeed>,
    pub places: Vec<PlaceSeed>,
    pub shelters: Vec<PlaceSeed>,
}

#[derive(Clone, Deserialize)]
pub struct RoadEdge {
    pub u: usize,
    pub v: usize,
    pub oneway: bool,
    pub len_m: f64,
    pub hw: String,
    pub name: String,
    pub elev_m: f64,
    pub speed_kmh: f64,
    pub moto_share: f64,
}

#[derive(Clone, Deserialize)]
pub struct RoadGraphRaw {
    pub nodes: Vec<[f64; 3]>,
    pub edges: Vec<RoadEdge>,
}

#[derive(Clone, Deserialize)]
pub struct TrafficModel {
    pub rush_hours_utc7: HashMap<String, f64>,
    pub rain_congestion_per_mm_hr: f64,
    pub flood_congestion_per_cm: f64,
}

#[derive(Clone)]
pub struct UserAccount {
    pub full_name: String,
    pub username: String,
    pub email: String,
    pub phone: String,
    pub password: String,
}

#[derive(Clone)]
pub struct CachedRain {
    pub fetched_at: Instant,
    pub nowcast: RainNowcast,
}

#[derive(Clone)]
pub struct AppState {
    pub cfg: Config,
    pub rainfall_model: Arc<RainfallModel>,
    pub traffic_model: Arc<TrafficModel>,
    pub pp_data: Arc<PhnomPenhData>,
    pub nodes: Arc<Vec<[f64; 3]>>,
    pub adj: Arc<Vec<Vec<(usize, usize)>>>, // node -> [(neighbor_node, edge_index)]
    pub edges: Arc<Vec<RoadEdge>>,
    pub users: Arc<RwLock<HashMap<String, UserAccount>>>,
    pub rain_cache: Arc<RwLock<Option<CachedRain>>>,
}

impl AppState {
    pub fn load(cfg: Config) -> Self {
        let rainfall_model: RainfallModel =
            serde_json::from_str(include_str!("../models/rainfall_model.json"))
                .expect("valid rainfall_model.json");
        let traffic_model: TrafficModel =
            serde_json::from_str(include_str!("../models/traffic_model.json"))
                .expect("valid traffic_model.json");
        let pp_data: PhnomPenhData =
            serde_json::from_str(include_str!("../models/phnom_penh_data.json"))
                .expect("valid phnom_penh_data.json");
        let graph: RoadGraphRaw =
            serde_json::from_str(include_str!("../models/phnom_penh_graph.json"))
                .expect("valid phnom_penh_graph.json");

        let mut adj = vec![Vec::new(); graph.nodes.len()];
        for (idx, e) in graph.edges.iter().enumerate() {
            adj[e.u].push((e.v, idx));
            if !e.oneway {
                adj[e.v].push((e.u, idx));
            }
        }

        let mut users = HashMap::new();
        users.insert(
            "demo@chrok.app".to_string(),
            UserAccount {
                full_name: "Demo Rider".to_string(),
                username: "demo".to_string(),
                email: "demo@chrok.app".to_string(),
                phone: "12345678".to_string(),
                password: "demo".to_string(),
            },
        );

        Self {
            cfg,
            rainfall_model: Arc::new(rainfall_model),
            traffic_model: Arc::new(traffic_model),
            pp_data: Arc::new(pp_data),
            nodes: Arc::new(graph.nodes),
            adj: Arc::new(adj),
            edges: Arc::new(graph.edges),
            users: Arc::new(RwLock::new(users)),
            rain_cache: Arc::new(RwLock::new(None)),
        }
    }

    pub fn phnom_penh_hour() -> u64 {
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        ((secs + 7 * 3600) / 3600) % 24
    }
}
