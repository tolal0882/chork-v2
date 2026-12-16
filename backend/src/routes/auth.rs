use axum::{extract::State, Json};
use jsonwebtoken::{encode, EncodingKey, Header};
use serde::Serialize;

use crate::{
    config::Config,
    models::auth::{AuthResponse, RecoveryRequest, RegisterRequest, SignInRequest},
};

#[derive(Serialize)]
struct Claims {
    sub: String,
    exp: usize,
}

pub async fn login(State(cfg): State<Config>, Json(payload): Json<SignInRequest>) -> Json<AuthResponse> {
    // TODO: Verify user credentials in PostgreSQL users table.
    let claims = Claims {
        sub: payload.identifier,
        exp: 2_000_000_000,
    };
    let token = encode(
        &Header::default(),
        &claims,
        &EncodingKey::from_secret(cfg.jwt_secret.as_bytes()),
    )
    .ok();
    Json(AuthResponse {
        ok: true,
        code: None,
        access_token: token,
    })
}

pub async fn register(Json(_payload): Json<RegisterRequest>) -> Json<AuthResponse> {
    // TODO: Hash password (argon2), store user in PostgreSQL, send OTP.
    Json(AuthResponse {
        ok: false,
        code: Some("not_implemented".to_string()),
        access_token: None,
    })
}

pub async fn recover(Json(_payload): Json<RecoveryRequest>) -> Json<AuthResponse> {
    Json(AuthResponse {
        ok: false,
        code: Some("not_implemented".to_string()),
        access_token: None,
    })
}
