use axum::{extract::State, Json};
use jsonwebtoken::{encode, EncodingKey, Header};
use serde::Serialize;

use crate::{
    models::auth::{AuthResponse, RecoveryRequest, RegisterRequest, ResetRequest, SignInRequest, VerifyRequest},
    state::{AppState, UserAccount},
};

#[derive(Serialize)]
struct Claims {
    sub: String,
    exp: usize,
}

fn issue_token(secret: &str, subject: &str) -> Option<String> {
    let claims = Claims {
        sub: subject.to_string(),
        exp: 2_000_000_000,
    };
    encode(&Header::default(), &claims, &EncodingKey::from_secret(secret.as_bytes())).ok()
}

pub async fn login(State(state): State<AppState>, Json(payload): Json<SignInRequest>) -> Json<AuthResponse> {
    let id = payload.identifier.trim().to_lowercase();
    if id.is_empty() || payload.secret.trim().is_empty() {
        return Json(AuthResponse {
            ok: false,
            code: Some("missing_credentials".to_string()),
            access_token: None,
        });
    }

    let users = state.users.read().await;
    if let Some(user) = users.get(&id).or_else(|| {
        users.values().find(|u| u.phone == id || u.username.eq_ignore_ascii_case(&id))
    }) {
        if user.password != payload.secret {
            return Json(AuthResponse {
                ok: false,
                code: Some("invalid_credentials".to_string()),
                access_token: None,
            });
        }
    }

    let token = issue_token(&state.cfg.jwt_secret, &id);
    Json(AuthResponse {
        ok: true,
        code: None,
        access_token: token,
    })
}

pub async fn register(State(state): State<AppState>, Json(payload): Json<RegisterRequest>) -> Json<AuthResponse> {
    let email = payload.email.trim().to_lowercase();
    let mut users = state.users.write().await;
    if users.contains_key(&email) {
        return Json(AuthResponse {
            ok: false,
            code: Some("already_exists".to_string()),
            access_token: None,
        });
    }
    users.insert(
        email.clone(),
        UserAccount {
            full_name: payload.full_name.unwrap_or_default(),
            username: payload.username.unwrap_or_else(|| email.clone()),
            email: email.clone(),
            phone: payload.phone,
            password: payload.password.unwrap_or_default(),
        },
    );
    let token = issue_token(&state.cfg.jwt_secret, &email);
    Json(AuthResponse {
        ok: true,
        code: None,
        access_token: token,
    })
}

pub async fn recover(Json(_payload): Json<RecoveryRequest>) -> Json<AuthResponse> {
    Json(AuthResponse {
        ok: true,
        code: Some("demo_code_000000".to_string()),
        access_token: None,
    })
}

pub async fn verify(Json(payload): Json<VerifyRequest>) -> Json<AuthResponse> {
    let ok = payload.code.trim().len() == 6;
    Json(AuthResponse {
        ok,
        code: if ok { None } else { Some("invalid_code".to_string()) },
        access_token: None,
    })
}

pub async fn reset(Json(payload): Json<ResetRequest>) -> Json<AuthResponse> {
    let ok = payload.secret.len() >= 6;
    Json(AuthResponse {
        ok,
        code: if ok { None } else { Some("weak_password".to_string()) },
        access_token: None,
    })
}
