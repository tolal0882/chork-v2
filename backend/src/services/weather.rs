use std::{
    f64::consts::PI,
    time::{Duration, Instant},
};

use redis::AsyncCommands;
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

/// Predict [+15m, +30m, +60m] rainfall (mm/hr) using our 12-year trained 3-layer ReLU Neural Network.
fn predict_rain_mlp(
    state: &AppState,
    r0: f64,
    r1: f64,
    r2: f64,
    r3sum: f64,
    r6sum: f64,
    rh: f64,
    temp: f64,
    wind: f64,
) -> [f64; 3] {
    let (hour, month, _) = AppState::phnom_penh_time();
    let features = [
        r0,
        r1,
        r2,
        r3sum,
        r6sum,
        rh / 100.0,
        temp / 40.0,
        wind / 40.0,
        (2.0 * PI * hour / 24.0).sin(),
        (2.0 * PI * hour / 24.0).cos(),
        (2.0 * PI * (month as f64) / 12.0).sin(),
        (2.0 * PI * (month as f64) / 12.0).cos(),
    ];
    let out = state.rainfall_mlp.predict(&features);
    let r = |idx: usize| {
        let v = out.get(idx).copied().unwrap_or(0.0).max(0.0);
        (v * 100.0).round() / 100.0
    };
    [r(0), r(1), r(2)]
}

/// Fetch live Open-Meteo 15-min rainfall + blend with 12-year trained MLP neural network (15-sec live cadence).
pub async fn get_rain_nowcast(state: &AppState) -> RainNowcast {
    {
        let guard = state.rain_cache.read().await;
        if let Some(cached) = guard.as_ref() {
            if cached.fetched_at.elapsed() < Duration::from_secs(15) {
                return cached.nowcast.clone();
            }
        }
    }
    refresh_rain_nowcast(state).await
}

/// Force-refresh live Open-Meteo weather, run rainfall_mlp_v1, and update online bias calibration.
pub async fn refresh_rain_nowcast(state: &AppState) -> RainNowcast {
    let url = format!(
        "https://api.open-meteo.com/v1/forecast?latitude={}&longitude={}&minutely_15=precipitation&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,rain&forecast_days=1&timezone=Asia%2FBangkok",
        state.cfg.phnom_penh_lat, state.cfg.phnom_penh_lng
    );

    let prev_cached = { state.rain_cache.read().await.as_ref().map(|c| c.nowcast.clone()) };

    let nowcast = match reqwest::get(&url).await {
        Ok(resp) => match resp.json::<OpenMeteoResponse>().await {
            Ok(data) => {
                let mut om_steps: Vec<f64> = data
                    .minutely_15
                    .map(|m| {
                        m.precipitation
                            .into_iter()
                            .take(4)
                            .map(|v| ((v.unwrap_or(0.0) * 4.0) * 100.0).round() / 100.0)
                            .collect()
                    })
                    .unwrap_or_default();
                while om_steps.len() < 4 {
                    om_steps.push(*om_steps.last().unwrap_or(&0.0));
                }

                let hour_idx = (AppState::phnom_penh_hour() as usize).min(23);
                let (r0, r1, r2, r3sum, r6sum, rh, temp, wind) = data
                    .hourly
                    .map(|h| {
                        let g = |arr: &Vec<Option<f64>>, i: usize, d: f64| {
                            arr.get(i).and_then(|v| *v).unwrap_or(d)
                        };
                        let r0 = g(&h.rain, hour_idx, om_steps[0]);
                        let r1 = g(&h.rain, hour_idx.saturating_sub(1), 0.0);
                        let r2 = g(&h.rain, hour_idx.saturating_sub(2), 0.0);
                        let r3 = g(&h.rain, hour_idx.saturating_sub(3), 0.0);
                        let r4 = g(&h.rain, hour_idx.saturating_sub(4), 0.0);
                        let r5 = g(&h.rain, hour_idx.saturating_sub(5), 0.0);
                        (
                            r0,
                            r1,
                            r2,
                            r0 + r1 + r2,
                            r0 + r1 + r2 + r3 + r4 + r5,
                            g(&h.relative_humidity_2m, hour_idx, 75.0),
                            g(&h.temperature_2m, hour_idx, 29.0),
                            g(&h.wind_speed_10m, hour_idx, 10.0),
                        )
                    })
                    .unwrap_or((om_steps[0], 0.0, 0.0, om_steps[0], om_steps[0], 75.0, 29.0, 10.0));

                let mlp_preds = predict_rain_mlp(state, r0, r1, r2, r3sum, r6sum, rh, temp, wind);

                // Online residual calibration: adapt MLP bias to live Open-Meteo error every 15s
                let err = (om_steps[0] - mlp_preds[0]).clamp(-5.0, 5.0);
                let bias = {
                    let mut b = state.online_rain_bias.write().await;
                    *b = ((*b * 0.85 + err * 0.15) * 1000.0).round() / 1000.0;
                    *b
                };

                let adj = |v: f64| (((v + bias).max(0.0)) * 100.0).round() / 100.0;
                let steps = vec![
                    om_steps[0],
                    ((0.6 * om_steps[1] + 0.4 * adj(mlp_preds[0])) * 100.0).round() / 100.0,
                    ((0.5 * om_steps[2] + 0.5 * adj(mlp_preds[1])) * 100.0).round() / 100.0,
                    ((0.45 * om_steps[3] + 0.55 * adj((mlp_preds[1] + mlp_preds[2]) * 0.5)) * 100.0).round() / 100.0,
                    ((0.35 * om_steps[3] + 0.65 * adj(mlp_preds[2])) * 100.0).round() / 100.0,
                ];
                RainNowcast {
                    mm_per_hr: steps[0],
                    steps_mm_per_hr: steps,
                    model_next_hour_mm_hr: adj(mlp_preds[2]),
                    source: "open-meteo+rainfall-mlp-live-15s".to_string(),
                }
            }
            Err(_) => prev_cached.unwrap_or_else(|| fallback_nowcast(state)),
        },
        Err(_) => prev_cached.unwrap_or_else(|| fallback_nowcast(state)),
    };

    let mut guard = state.rain_cache.write().await;
    *guard = Some(CachedRain {
        fetched_at: Instant::now(),
        nowcast: nowcast.clone(),
    });
    drop(guard);

    if let Some(mut conn) = state.redis.clone() {
        if let Ok(json) = serde_json::to_string(&nowcast) {
            let _: Result<(), _> = conn.set_ex("chrok:rain:nowcast", json, 60).await;
        }
    }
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
        steps_mm_per_hr: vec![clim, clim, clim, clim, clim],
        model_next_hour_mm_hr: clim,
        source: "climatology-2015-2026-fallback".to_string(),
    }
}
