use serde::{Deserialize, Serialize};

#[derive(Deserialize)]
pub struct SignInRequest {
    pub method: String,
    pub identifier: String,
    pub secret: String,
}

#[derive(Deserialize)]
pub struct RegisterRequest {
    pub full_name: Option<String>,
    pub username: Option<String>,
    pub email: String,
    pub phone: String,
    pub password: Option<String>,
}

#[derive(Deserialize)]
pub struct RecoveryRequest {
    pub method: String,
    pub target: String,
}

#[derive(Deserialize)]
pub struct VerifyRequest {
    pub code: String,
}

#[derive(Deserialize)]
pub struct ResetRequest {
    pub secret: String,
}

#[derive(Serialize)]
pub struct AuthResponse {
    pub ok: bool,
    pub code: Option<String>,
    pub access_token: Option<String>,
}
