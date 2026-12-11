//! API credentials. Release builds carry ClipManager's own app keys (from CI secrets, read at
//! compile time); keys entered under Accounts › Use your own API keys take precedence.
use crate::state::Settings;
use serde::Serialize;

pub struct Creds {
    pub id: String,
    pub secret: String,
}

fn pick(user_id: &str, user_secret: &str, built_id: Option<&str>, built_secret: Option<&str>) -> Option<Creds> {
    let (id, secret) = (user_id.trim(), user_secret.trim());
    if !id.is_empty() && !secret.is_empty() {
        return Some(Creds { id: id.into(), secret: secret.into() });
    }
    match (built_id.map(str::trim), built_secret.map(str::trim)) {
        (Some(i), Some(s)) if !i.is_empty() && !s.is_empty() => Some(Creds { id: i.into(), secret: s.into() }),
        _ => None,
    }
}

pub fn google(s: &Settings) -> Option<Creds> {
    pick(&s.google_client_id, &s.google_client_secret, option_env!("CM_GOOGLE_CLIENT_ID"), option_env!("CM_GOOGLE_CLIENT_SECRET"))
}

pub fn tiktok(s: &Settings) -> Option<Creds> {
    pick(&s.tiktok_client_key, &s.tiktok_client_secret, option_env!("CM_TIKTOK_CLIENT_KEY"), option_env!("CM_TIKTOK_CLIENT_SECRET"))
}

pub fn instagram() -> Option<Creds> {
    pick("", "", option_env!("CM_IG_APP_ID"), option_env!("CM_IG_APP_SECRET"))
}

/// The Facebook Login for Business configuration used by Instagram's Unified login.
pub fn instagram_config() -> Option<String> {
    option_env!("CM_IG_CONFIG_ID").map(str::trim).filter(|s| !s.is_empty()).map(String::from)
}

/// Which platforms work out of the box, without the user's own keys.
#[derive(Serialize)]
pub struct Builtin {
    pub google: bool,
    pub tiktok: bool,
    pub instagram: bool,
}

pub fn builtin() -> Builtin {
    let empty = Settings::default();
    Builtin { google: google(&empty).is_some(), tiktok: tiktok(&empty).is_some(), instagram: instagram().is_some() && instagram_config().is_some() }
}
