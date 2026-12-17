use serde::{Deserialize, Serialize};
use std::{
    collections::{HashMap, VecDeque},
    sync::{
        atomic::{AtomicU64, Ordering},
        Arc,
    },
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};
use redis::aio::ConnectionManager as RedisConn;
use sqlx::{postgres::PgPoolOptions, PgPool};
use tokio::sync::RwLock;

use crate::{
    config::Config,
    models::flood::RainNowcast,
    services::mlp::MlpModel,
};

#[derive(Clone, Deserialize)]
pub struct RainfallModel {
    pub training_hours: usize,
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
    #[serde(default)]
    pub local_dep_m: f64,
    #[serde(default = "default_km")]
    pub waterway_dist_km: f64,
    #[serde(default = "default_km")]
    pub flood2013_dist_km: f64,
}

fn default_km() -> f64 {
    1.5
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
    #[serde(default)]
    pub dep_m: f64,
    #[serde(default = "default_cbd")]
    pub cbd_km: f64,
}

fn default_cbd() -> f64 {
    3.0
}

#[derive(Clone, Deserialize)]
pub struct RoadGraphRaw {
    pub nodes: Vec<[f64; 3]>,
    pub edges: Vec<RoadEdge>,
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

#[derive(Clone, Deserialize)]
pub struct ImpactZoneSeed {
    pub id: i64,
    pub name: String,
    pub name_km: String,
    pub khan: String,
    pub lat: f64,
    pub lng: f64,
    pub impervious: f64,
    pub elevation_m: f64,
    pub local_dep_m: f64,
    pub slope_deg: f64,
    pub waterway_dist_km: f64,
    pub wetland_dist_km: f64,
    pub flood2013_dist_km: f64,
}

#[derive(Clone)]
pub struct AppState {
    pub cfg: Config,
    pub rainfall_model: Arc<RainfallModel>,
    pub rainfall_mlp: Arc<MlpModel>,
    pub flood_mlp: Arc<MlpModel>,
    pub traffic_mlp: Arc<MlpModel>,
    pub impact_mlp: Arc<MlpModel>,
    pub route_cost_mlp: Arc<MlpModel>,
    pub impact_zones: Arc<Vec<ImpactZoneSeed>>,
    pub pp_data: Arc<PhnomPenhData>,
    pub nodes: Arc<Vec<[f64; 3]>>,
    pub adj: Arc<Vec<Vec<(usize, usize)>>>,
    pub main_component: Arc<Vec<bool>>,
    pub edges: Arc<Vec<RoadEdge>>,
    pub users: Arc<RwLock<HashMap<String, UserAccount>>>,
    pub rain_cache: Arc<RwLock<Option<CachedRain>>>,
    pub live_ticks: Arc<AtomicU64>,
    pub last_tick_unix_s: Arc<AtomicU64>,
    pub online_rain_bias: Arc<RwLock<f64>>,
    pub db: Option<PgPool>,
    pub redis: Option<RedisConn>,
}

impl AppState {
    pub async fn load(cfg: Config) -> Self {
        let rainfall_model: RainfallModel =
            serde_json::from_str(include_str!("../models/rainfall_model.json"))
                .expect("valid rainfall_model.json");
        let rainfall_mlp: MlpModel =
            serde_json::from_str(include_str!("../models/rainfall_mlp.json"))
                .expect("valid rainfall_mlp.json");
        let flood_mlp: MlpModel =
            serde_json::from_str(include_str!("../models/flood_mlp.json"))
                .expect("valid flood_mlp.json");
        let traffic_mlp: MlpModel =
            serde_json::from_str(include_str!("../models/traffic_mlp.json"))
                .expect("valid traffic_mlp.json");
        let impact_mlp: MlpModel =
            serde_json::from_str(include_str!("../models/impact_mlp.json"))
                .expect("valid impact_mlp.json");
        let route_cost_mlp: MlpModel =
            serde_json::from_str(include_str!("../models/route_cost_mlp.json"))
                .expect("valid route_cost_mlp.json");
        let impact_zones: Vec<ImpactZoneSeed> =
            serde_json::from_str(include_str!("../models/phnom_penh_impact_zones.json"))
                .expect("valid phnom_penh_impact_zones.json");
        let pp_data: PhnomPenhData =
            serde_json::from_str(include_str!("../models/phnom_penh_data.json"))
                .expect("valid phnom_penh_data.json");
        let graph: RoadGraphRaw =
            serde_json::from_str(include_str!("../models/phnom_penh_graph.json"))
                .expect("valid phnom_penh_graph.json");

        let n_nodes = graph.nodes.len();
        let mut adj = vec![Vec::new(); n_nodes];
        let mut rev_adj = vec![Vec::new(); n_nodes];
        for (idx, e) in graph.edges.iter().enumerate() {
            adj[e.u].push((e.v, idx));
            rev_adj[e.v].push((e.u, idx));
            if !e.oneway {
                adj[e.v].push((e.u, idx));
                rev_adj[e.u].push((e.v, idx));
            }
        }

        // Compute the drivable strongly connected component anchored at central Phnom Penh
        // so A* never snaps origin/destination onto a disconnected road fragment or one-way trap.
        let is_drivable = |hw: &str| !matches!(hw, "footway" | "pedestrian" | "path");
        let mut seed = 0usize;
        let mut best_d2 = f64::INFINITY;
        for (i, n) in graph.nodes.iter().enumerate() {
            if adj[i].len() < 2 {
                continue;
            }
            if !adj[i].iter().any(|&(_, eidx)| is_drivable(&graph.edges[eidx].hw)) {
                continue;
            }
            let d2 = (n[0] - 11.5564).powi(2) + (n[1] - 104.9282).powi(2);
            if d2 < best_d2 {
                best_d2 = d2;
                seed = i;
            }
        }
        let mut fwd = vec![false; n_nodes];
        let mut q = VecDeque::new();
        if n_nodes > 0 {
            fwd[seed] = true;
            q.push_back(seed);
            while let Some(u) = q.pop_front() {
                for &(v, eidx) in &adj[u] {
                    if !fwd[v] && is_drivable(&graph.edges[eidx].hw) {
                        fwd[v] = true;
                        q.push_back(v);
                    }
                }
            }
        }
        let mut rev = vec![false; n_nodes];
        if n_nodes > 0 {
            rev[seed] = true;
            q.push_back(seed);
            while let Some(u) = q.pop_front() {
                for &(v, eidx) in &rev_adj[u] {
                    if !rev[v] && is_drivable(&graph.edges[eidx].hw) {
                        rev[v] = true;
                        q.push_back(v);
                    }
                }
            }
        }
        let main_component: Vec<bool> = (0..n_nodes).map(|i| fwd[i] && rev[i]).collect();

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

        let mut db = None;
        if let Some(ref db_url) = cfg.database_url {
            match PgPoolOptions::new()
                .max_connections(5)
                .acquire_timeout(Duration::from_secs(6))
                .connect(db_url)
                .await
            {
                Ok(pool) => {
                    let _ = sqlx::query(
                        "CREATE TABLE IF NOT EXISTS users (
                            id SERIAL PRIMARY KEY,
                            full_name TEXT NOT NULL DEFAULT '',
                            username TEXT NOT NULL,
                            email TEXT UNIQUE NOT NULL,
                            phone TEXT NOT NULL DEFAULT '',
                            password TEXT NOT NULL,
                            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                        )",
                    )
                    .execute(&pool)
                    .await;
                    let _ = sqlx::query(
                        "CREATE TABLE IF NOT EXISTS rainfall_logs (
                            id SERIAL PRIMARY KEY,
                            recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            mm_per_hr DOUBLE PRECISION NOT NULL,
                            next_hour_mm_hr DOUBLE PRECISION NOT NULL,
                            bias_mm_hr DOUBLE PRECISION NOT NULL,
                            source TEXT NOT NULL
                        )",
                    )
                    .execute(&pool)
                    .await;
                    let _ = sqlx::query(
                        "CREATE TABLE IF NOT EXISTS user_events (
                            id SERIAL PRIMARY KEY,
                            occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                            session_id TEXT NOT NULL,
                            action TEXT NOT NULL,
                            lat DOUBLE PRECISION,
                            lng DOUBLE PRECISION,
                            payload TEXT NOT NULL DEFAULT '{}'
                        )",
                    )
                    .execute(&pool)
                    .await;
                    let _ = sqlx::query(
                        "INSERT INTO users (full_name, username, email, phone, password)
                         VALUES ('Demo Rider', 'demo', 'demo@chrok.app', '12345678', 'demo')
                         ON CONFLICT (email) DO NOTHING",
                    )
                    .execute(&pool)
                    .await;
                    tracing::info!("Connected to PostgreSQL and verified schema");
                    db = Some(pool);
                }
                Err(err) => tracing::warn!("PostgreSQL connection unavailable, using in-memory fallback: {err}"),
            }
        }

        let mut redis = None;
        if let Some(ref redis_url) = cfg.redis_url {
            match redis::Client::open(redis_url.as_str()) {
                Ok(client) => match RedisConn::new(client).await {
                    Ok(conn) => {
                        tracing::info!("Connected to Redis cache");
                        redis = Some(conn);
                    }
                    Err(err) => tracing::warn!("Redis connection failed, using in-memory fallback: {err}"),
                },
                Err(err) => tracing::warn!("Invalid REDIS_URL: {err}"),
            }
        }

        Self {
            cfg,
            rainfall_model: Arc::new(rainfall_model),
            rainfall_mlp: Arc::new(rainfall_mlp),
            flood_mlp: Arc::new(flood_mlp),
            traffic_mlp: Arc::new(traffic_mlp),
            impact_mlp: Arc::new(impact_mlp),
            route_cost_mlp: Arc::new(route_cost_mlp),
            impact_zones: Arc::new(impact_zones),
            pp_data: Arc::new(pp_data),
            nodes: Arc::new(graph.nodes),
            adj: Arc::new(adj),
            main_component: Arc::new(main_component),
            edges: Arc::new(graph.edges),
            users: Arc::new(RwLock::new(users)),
            rain_cache: Arc::new(RwLock::new(None)),
            live_ticks: Arc::new(AtomicU64::new(0)),
            last_tick_unix_s: Arc::new(AtomicU64::new(0)),
            online_rain_bias: Arc::new(RwLock::new(0.0)),
            db,
            redis,
        }
    }

    pub fn record_live_tick(&self) -> u64 {
        let now_s = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        self.last_tick_unix_s.store(now_s, Ordering::Relaxed);
        self.live_ticks.fetch_add(1, Ordering::Relaxed) + 1
    }

    /// Current Phnom Penh (UTC+7) fractional hour (0.0..24.0), month (1..12), and weekend flag.
    pub fn phnom_penh_time() -> (f64, u32, bool) {
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0)
            + 7 * 3600;
        let hour = ((secs % 86400) as f64) / 3600.0;
        let days = secs / 86400;
        let dow = (days + 4) % 7; // 0 = Sun, 6 = Sat
        let is_weekend = dow == 0 || dow == 6;
        let approx_month = (((days % 365) * 12) / 365 + 1) as u32;
        (hour, approx_month.clamp(1, 12), is_weekend)
    }

    pub fn phnom_penh_hour() -> u64 {
        Self::phnom_penh_time().0.floor() as u64
    }
}
