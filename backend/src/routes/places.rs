use axum::{
    extract::{Query, State},
    Json,
};
use serde::Deserialize;

use crate::state::{AppState, PlaceSeed};

#[derive(Deserialize)]
pub struct SearchParams {
    pub q: Option<String>,
}

pub async fn all(State(state): State<AppState>) -> Json<Vec<PlaceSeed>> {
    let mut items = state.pp_data.places.clone();
    items.extend(state.pp_data.shelters.clone());
    Json(items)
}

pub async fn search(State(state): State<AppState>, Query(params): Query<SearchParams>) -> Json<Vec<PlaceSeed>> {
    let needle = params.q.unwrap_or_default().trim().to_lowercase();
    let mut items = state.pp_data.places.clone();
    items.extend(state.pp_data.shelters.clone());
    if needle.is_empty() {
        return Json(items);
    }
    let filtered = items
        .into_iter()
        .filter(|p| {
            p.name.to_lowercase().contains(&needle)
                || p.name_km.to_lowercase().contains(&needle)
                || p.sub.as_deref().unwrap_or("").to_lowercase().contains(&needle)
        })
        .collect();
    Json(filtered)
}
