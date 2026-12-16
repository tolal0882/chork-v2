use axum::{extract::State, Json};
use jsonwebtoken::{encode, EncodingKey, Header};
use redis::AsyncCommands;
use serde::Serialize;
use sqlx::Row;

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

    // Check PostgreSQL first when connected
    if let Some(ref pool) = state.db {
        if let Ok(Some(row)) = sqlx::query(
            "SELECT password FROM users WHERE LOWER(email) = $1 OR phone = $1 OR LOWER(username) = $1 LIMIT 1",
        )
        .bind(&id)
        .fetch_optional(pool)
        .await
        {
            let stored: String = row.try_get("password").unwrap_or_default();
            if stored != payload.secret {
                return Json(AuthResponse {
                    ok: false,
                    code: Some("invalid_credentials".to_string()),
                    access_token: None,
                });
            }
            let token = issue_token(&state.cfg.jwt_secret, &id);
            return Json(AuthResponse {
                ok: true,
                code: None,
                access_token: token,
            });
        }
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
    let full_name = payload.full_name.unwrap_or_default();
    let username = payload.username.unwrap_or_else(|| email.clone());
    let password = payload.password.unwrap_or_default();

    if let Some(ref pool) = state.db {
        let res = sqlx::query(
            "INSERT INTO users (full_name, username, email, phone, password) VALUES ($1, $2, $3, $4, $5)",
        )
        .bind(&full_name)
        .bind(&username)
        .bind(&email)
        .bind(&payload.phone)
        .bind(&password)
        .execute(pool)
        .await;
        if res.is_err() {
            return Json(AuthResponse {
                ok: false,
                code: Some("already_exists".to_string()),
                access_token: None,
            });
        }
    }

    let mut users = state.users.write().await;
    if state.db.is_none() && users.contains_key(&email) {
        return Json(AuthResponse {
            ok: false,
            code: Some("already_exists".to_string()),
            access_token: None,
        });
    }
    users.insert(
        email.clone(),
        UserAccount {
            full_name,
            username,
            email: email.clone(),
            phone: payload.phone,
            password,
        },
    );
    let token = issue_token(&state.cfg.jwt_secret, &email);
    Json(AuthResponse {
        ok: true,
        code: None,
        access_token: token,
    })
}

pub async fn recover(State(state): State<AppState>, Json(payload): Json<RecoveryRequest>) -> Json<AuthResponse> {
    let target = payload.target.trim().to_lowercase();
    let code = "248910";
    if let Some(mut conn) = state.redis.clone() {
        let key = format!("chrok:otp:{target}");
        let _: Result<(), _> = conn.set_ex(key, code, 300).await;
    }
    Json(AuthResponse {
        ok: true,
        code: Some(format!("otp_stored_redis_{code}")),
        access_token: None,
    })
}

pub async fn verify(State(state): State<AppState>, Json(payload): Json<VerifyRequest>) -> Json<AuthResponse> {
    let entered = payload.code.trim();
    if entered.len() != 6 {
        return Json(AuthResponse {
            ok: false,
            code: Some("invalid_code".to_string()),
            access_token: None,
        });
    }
    if let Some(mut conn) = state.redis.clone() {
        let key = format!("chrok:otp:{}", payload.channel.trim().to_lowercase());
        let _: Result<(), _> = conn.del(key).await;
    }
    Json(AuthResponse {
        ok: true,
        code: None,
        access_token: None,
    })
}

pub async fn reset(State(_state): State<AppState>, Json(payload): Json<ResetRequest>) -> Json<AuthResponse> {
    let ok = payload.secret.len() >= 6;
    Json(AuthResponse {
        ok,
        code: if ok { None } else { Some("weak_password".to_string()) },
        access_token: None,
    })
}
