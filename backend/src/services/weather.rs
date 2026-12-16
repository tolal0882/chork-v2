use std::time::{Duration, Instant};

use serde::Deserialize;

use crate::{
    models::flood::RainNowcast,
    state::{AppState, CachedRain},
};

#[derive(Deserialize)]
struct OpenMeteoResponse {
    minutely_15: Option<Minutely15>,
    hourly: Option<HourlyWeather>,
}

#[derive(Deserialize)]
struct Minutely15 {
    precipitation: Vec<Option<f64>>,
}

#[derive(Deserialize)]
struct HourlyWeather {
    temperature_2m: Vec<Option<f64>>,
    relative_humidity_2m: Vec<Option<f64>>,
    wind_speed_10m: Vec<Option<f64>>,
    rain: Vec<Option<f64>>,
}

/// Predict next-hour rainfall (mm/hr) using weights trained on 2015-2026 Phnom Penh hourly data.
fn predict_next_hour_rain(state: &AppState, r0: f64, r1: f64, r2: f64, rh: f64, temp: f64, wind: f64) -> f64 {
    let w = &state.rainfall_model.next_hour_weights;
    if w.len() < 8 {
        return r0;
    }
    let hour = AppState::phnom_penh_hour();
    let clim = *state
        .rainfall_model
        .hourly_mean_mm_hr
        .get(&hour.to_string())
        .unwrap_or(&0.2);

    let x = [
        1.0,
        r0,
        r1,
        r0 + r1 + r2,
        rh / 100.0,
        temp / 40.0,
        wind / 40.0,
        if clim > 0.15 { 1.0 } else { 0.0 },
    ];
    let pred: f64 = w.iter().zip(x.iter()).map(|(wi, xi)| wi * xi).sum();
    (pred.max(0.0) * 100.0).round() / 100.0
}

/// Fetch live Open-Meteo 15-min rainfall + run trained 2015-2026 model, cached for 5 minutes.
pub async fn get_rain_nowcast(state: &AppState) -> RainNowcast {
    {
        let guard = state.rain_cache.read().await;
        if let Some(cached) = guard.as_ref() {
            if cached.fetched_at.elapsed() < Duration::from_secs(300) {
                return cached.nowcast.clone();
            }
        }
    }

    let url = format!(
        "https://api.open-meteo.com/v1/forecast?latitude={}&longitude={}&minutely_15=precipitation&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,rain&forecast_days=1&timezone=Asia%2FBangkok",
        state.cfg.phnom_penh_lat, state.cfg.phnom_penh_lng
    );

    let nowcast = match reqwest::get(&url).await {
        Ok(resp) => match resp.json::<OpenMeteoResponse>().await {
            Ok(data) => {
                let mut steps: Vec<f64> = data
                    .minutely_15
                    .map(|m| {
                        m.precipitation
                            .into_iter()
                            .take(4)
                            .map(|v| ((v.unwrap_or(0.0) * 4.0) * 100.0).round() / 100.0)
                            .collect()
                    })
                    .unwrap_or_default();
                while steps.len() < 4 {
                    steps.push(*steps.last().unwrap_or(&0.0));
                }

                let hour_idx = (AppState::phnom_penh_hour() as usize).min(23);
                let (r0, r1, r2, rh, temp, wind) = data
                    .hourly
                    .map(|h| {
                        let get = |arr: &Vec<Option<f64>>, i: usize, d: f64| {
                            arr.get(i).and_then(|v| *v).unwrap_or(d)
                        };
                        (
                            get(&h.rain, hour_idx, steps[0]),
                            get(&h.rain, hour_idx.saturating_sub(1), 0.0),
                            get(&h.rain, hour_idx.saturating_sub(2), 0.0),
                            get(&h.relative_humidity_2m, hour_idx, 75.0),
                            get(&h.temperature_2m, hour_idx, 29.0),
                            get(&h.wind_speed_10m, hour_idx, 10.0),
                        )
                    })
                    .unwrap_or((steps[0], 0.0, 0.0, 75.0, 29.0, 10.0));

                let model_next = predict_next_hour_rain(state, r0, r1, r2, rh, temp, wind);
                RainNowcast {
                    mm_per_hr: steps[0],
                    steps_mm_per_hr: steps,
                    model_next_hour_mm_hr: model_next,
                    source: "open-meteo+trained-2015-2026".to_string(),
                }
            }
            Err(_) => fallback_nowcast(state),
        },
        Err(_) => fallback_nowcast(state),
    };

    let mut guard = state.rain_cache.write().await;
    *guard = Some(CachedRain {
        fetched_at: Instant::now(),
        nowcast: nowcast.clone(),
    });
    nowcast
}

fn fallback_nowcast(state: &AppState) -> RainNowcast {
    let hour = AppState::phnom_penh_hour();
    let clim = *state
        .rainfall_model
        .hourly_mean_mm_hr
        .get(&hour.to_string())
        .unwrap_or(&0.2);
    RainNowcast {
        mm_per_hr: clim,
        steps_mm_per_hr: vec![clim, clim, clim, clim],
        model_next_hour_mm_hr: clim,
        source: "climatology-2015-2026-fallback".to_string(),
    }
}
