//! Browser sign-in with a loopback redirect (http://127.0.0.1:PORT/callback) and PKCE.
use crate::state::{ErrCtx, Res};
use base64::Engine;
use rand::Rng;
use sha2::{Digest, Sha256};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;

pub const PORT: u16 = 47615;

pub fn redirect_uri() -> String {
    format!("http://127.0.0.1:{PORT}/callback")
}

pub fn random_string(len: usize) -> String {
    const CHARS: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
    let mut rng = rand::thread_rng();
    (0..len).map(|_| CHARS[rng.gen_range(0..CHARS.len())] as char).collect()
}

/// Standard PKCE challenge (Google): base64url(sha256(verifier)), no padding.
pub fn challenge_b64(verifier: &str) -> String {
    base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

/// TikTok's desktop PKCE challenge: hex(sha256(verifier)).
pub fn challenge_hex(verifier: &str) -> String {
    hex::encode(Sha256::digest(verifier.as_bytes()))
}

const PAGE: &str = "<!doctype html><html><head><meta charset=\"utf-8\"><title>ClipManager</title></head>\
<body style=\"font-family:Segoe UI,sans-serif;background:#0E0F12;color:#E8EAED;display:flex;align-items:center;justify-content:center;height:100vh;margin:0\">\
<div style=\"text-align:center\"><h1 style=\"font-size:22px\">{TITLE}</h1><p style=\"color:#9AA0A6\">You can close this tab and go back to ClipManager.</p></div></body></html>";

/// Opens the sign-in page and waits (up to 5 minutes) for the redirect carrying the code.
pub async fn authorize(app: &AppHandle, auth_url: &str, state: &str) -> Res<String> {
    let listener = TcpListener::bind(("127.0.0.1", PORT))
        .await
        .ctx(&format!("Port {PORT} is busy; close other sign-in windows and try again"))?;
    app.opener()
        .open_url(auth_url, None::<&str>)
        .ctx("Open browser")?;

    let wait = async {
        loop {
            let (mut sock, _) = listener.accept().await.ctx("Sign-in callback")?;
            let mut buf = vec![0u8; 8192];
            let n = sock.read(&mut buf).await.unwrap_or(0);
            let req = String::from_utf8_lossy(&buf[..n]).to_string();
            let target = req.split_whitespace().nth(1).unwrap_or("").to_string();
            if !target.starts_with("/callback") {
                let _ = sock.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await;
                continue;
            }
            let parsed = url::Url::parse(&format!("http://localhost{target}")).ctx("Callback URL")?;
            let q: std::collections::HashMap<String, String> = parsed.query_pairs().into_owned().collect();
            let ok = q.get("state").map(|s| s == state).unwrap_or(false) && q.contains_key("code");
            let title = if ok { "Signed in to ClipManager" } else { "Sign-in did not complete" };
            let body = PAGE.replace("{TITLE}", title);
            let resp = format!(
                "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
                body.len(),
                body
            );
            let _ = sock.write_all(resp.as_bytes()).await;
            let _ = sock.flush().await;
            if let Some(err) = q.get("error") {
                let desc = q.get("error_description").cloned().unwrap_or_default();
                return Err(format!("Sign-in refused: {err} {desc}").trim().to_string());
            }
            if !ok {
                return Err("Sign-in answer did not match this request; try again".into());
            }
            return Ok(q["code"].clone());
        }
    };
    match tokio::time::timeout(std::time::Duration::from_secs(300), wait).await {
        Ok(r) => r,
        Err(_) => Err("Sign-in timed out after 5 minutes".into()),
    }
}
