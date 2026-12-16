use axum::{extract::State, Json};
use redis::AsyncCommands;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sqlx::Row;

use crate::state::AppState;

#[derive(Deserialize)]
pub struct TrackEventRequest {
    pub session_id: String,
    pub action: String,
    pub lat: Option<f64>,
    pub lng: Option<f64>,
    #[serde(default)]
    pub payload: Value,
}

#[derive(Serialize)]
pub struct TrackEventResponse {
    pub ok: bool,
    pub stored_postgres: bool,
    pub stored_redis: bool,
}

pub async fn track(
    State(state): State<AppState>,
    Json(req): Json<TrackEventRequest>,
) -> Json<TrackEventResponse> {
    let action = req.action.trim().to_string();
    let session_id = req.session_id.trim().to_string();
    let payload_str = serde_json::to_string(&req.payload).unwrap_or_else(|_| "{}".to_string());

    let mut stored_postgres = false;
    if let Some(ref pool) = state.db {
        if sqlx::query(
            "INSERT INTO user_events (session_id, action, lat, lng, payload) VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(&session_id)
        .bind(&action)
        .bind(req.lat)
        .bind(req.lng)
        .bind(&payload_str)
        .execute(pool)
        .await
        .is_ok()
        {
            stored_postgres = true;
        }
    }

    let mut stored_redis = false;
    if let Some(mut conn) = state.redis.clone() {
        let entry = json!({
            "session_id": session_id,
            "action": action,
            "lat": req.lat,
            "lng": req.lng,
            "payload": req.payload,
        })
        .to_string();
        let r1: Result<i64, _> = conn.lpush("chrok:events:recent", entry).await;
        let _: Result<(), _> = conn.ltrim("chrok:events:recent", 0, 49).await;
        if r1.is_ok() {
            stored_redis = true;
        }
    }

    Json(TrackEventResponse {
        ok: true,
        stored_postgres,
        stored_redis,
    })
}

pub async fn recent(State(state): State<AppState>) -> Json<Vec<Value>> {
    if let Some(mut conn) = state.redis.clone() {
        if let Ok(items) = conn.lrange::<_, Vec<String>>("chrok:events:recent", 0, 29).await {
            if !items.is_empty() {
                let parsed: Vec<Value> = items
                    .into_iter()
                    .filter_map(|s| serde_json::from_str::<Value>(&s).ok())
                    .collect();
                return Json(parsed);
            }
        }
    }

    if let Some(ref pool) = state.db {
        if let Ok(rows) = sqlx::query(
            "SELECT session_id, action, lat, lng, payload, occurred_at::text AS ts
             FROM user_events ORDER BY id DESC LIMIT 30",
        )
        .fetch_all(pool)
        .await
        {
            let out = rows
                .into_iter()
                .map(|r| {
                    let payload_str: String = r.try_get("payload").unwrap_or_else(|_| "{}".to_string());
                    json!({
                        "session_id": r.try_get::<String, _>("session_id").unwrap_or_default(),
                        "action": r.try_get::<String, _>("action").unwrap_or_default(),
                        "lat": r.try_get::<Option<f64>, _>("lat").unwrap_or(None),
                        "lng": r.try_get::<Option<f64>, _>("lng").unwrap_or(None),
                        "payload": serde_json::from_str::<Value>(&payload_str).unwrap_or(json!({})),
                        "ts": r.try_get::<String, _>("ts").unwrap_or_default(),
                    })
                })
                .collect();
            return Json(out);
        }
    }

    Json(vec![])
}
