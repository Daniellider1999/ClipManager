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

/// Cancels the sign-in that is still waiting for its redirect, if any. The provider may never
/// redirect (e.g. Google's "access_denied" for non-test users stays on Google's own page), and
/// without this the old listener would hold the port until its 5-minute timeout.
static PENDING: std::sync::Mutex<Option<tokio::sync::oneshot::Sender<()>>> = std::sync::Mutex::new(None);

/// Error text of a cancelled sign-in; the UI recognises it and shows no error.
pub const CANCELLED: &str = "Sign-in cancelled";

/// Stops the sign-in that is waiting for its redirect, if any.
pub fn cancel() {
    if let Some(tx) = PENDING.lock().unwrap().take() {
        let _ = tx.send(());
    }
}

async fn bind_port() -> Res<TcpListener> {
    let mut last = None;
    // The cancelled wait drops its listener on its next poll, so give it a moment.
    for _ in 0..20 {
        match TcpListener::bind(("127.0.0.1", PORT)).await {
            Ok(l) => return Ok(l),
            Err(e) => last = Some(e),
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
    Err(format!(
        "Port {PORT} is busy (another program is using it); try again: {}",
        last.map(|e| e.to_string()).unwrap_or_default()
    ))
}

/// Opens the sign-in page and waits (up to 5 minutes) for the redirect carrying the code.
/// Starting a new sign-in cancels one that is still waiting.
pub async fn authorize(app: &AppHandle, auth_url: &str, state: &str) -> Res<String> {
    let (cancel_tx, cancel_rx) = tokio::sync::oneshot::channel::<()>();
    if let Some(old) = PENDING.lock().unwrap().replace(cancel_tx) {
        let _ = old.send(());
    }
    let listener = bind_port().await?;
    // Dev builds only: CM_AUTH_URL_FILE writes the sign-in link to a file instead of opening the browser (demo recordings).
    match std::env::var("CM_AUTH_URL_FILE").ok().filter(|_| cfg!(debug_assertions)) {
        Some(f) => std::fs::write(f, auth_url).ctx("Write sign-in link")?,
        None => app.opener().open_url(auth_url, None::<&str>).ctx("Open browser")?,
    }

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
    let result = tokio::select! {
        r = tokio::time::timeout(std::time::Duration::from_secs(300), wait) => match r {
            Ok(r) => r,
            Err(_) => Err("Sign-in timed out after 5 minutes".into()),
        },
        _ = cancel_rx => Err(CANCELLED.into()),
    };
    // Clear our slot unless a newer sign-in has already taken it.
    let mut pending = PENDING.lock().unwrap();
    if pending.as_ref().map(|tx| tx.is_closed()).unwrap_or(false) {
        *pending = None;
    }
    result
}
