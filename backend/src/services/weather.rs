use serde::Deserialize;

use crate::models::flood::RainNowcast;

#[derive(Deserialize)]
struct OpenMeteoResponse {
    minutely_15: Option<Minutely15>,
}

#[derive(Deserialize)]
struct Minutely15 {
    precipitation: Vec<Option<f64>>,
}

/// Fetch live 15-minute rainfall nowcast for Phnom Penh from Open-Meteo.
pub async fn fetch_rain_nowcast(lat: f64, lng: f64) -> Result<RainNowcast, reqwest::Error> {
    let url = format!(
        "https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lng}&minutely_15=precipitation&forecast_days=1"
    );
    let data: OpenMeteoResponse = reqwest::get(&url).await?.json().await?;
    let mut steps: Vec<f64> = data
        .minutely_15
        .map(|m| {
            m.precipitation
                .into_iter()
                .take(4)
                .map(|v| v.unwrap_or(0.0) * 4.0)
                .collect()
        })
        .unwrap_or_default();

    while steps.len() < 4 {
        let last = *steps.last().unwrap_or(&0.0);
        steps.push(last);
    }

    Ok(RainNowcast {
        mm_per_hr: steps[0],
        steps_mm_per_hr: steps,
    })
}
