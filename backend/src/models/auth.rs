use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct SignInRequest {
    pub method: String,
    pub identifier: String,
    pub secret: String,
}

#[derive(Deserialize)]
pub struct RegisterRequest {
    pub full_name: String,
    pub username: String,
    pub email: String,
    pub phone: String,
    pub password: String,
}

#[derive(Deserialize)]
pub struct RecoveryRequest {
    pub method: String,
    pub target: String,
}

#[derive(Serialize)]
pub struct AuthResponse {
    pub ok: bool,
    pub code: Option<String>,
    pub access_token: Option<String>,
}
