//! Instagram API with Instagram Login: browser sign-in (or a token from the Meta app dashboard), resumable Reels upload, stats.
use crate::net::{self, JobCtx, Outcome};
use crate::oauth;
use crate::state::{now_ms, Account, AppState, ErrCtx, JobStatus, Platform, Res};
use crate::types::{num, Overview, TokenSet, VideoStat};
use reqwest::header::{AUTHORIZATION, CONTENT_LENGTH};
use serde_json::Value;

const API: &str = "https://graph.instagram.com/v23.0";
const LONG_LIVED_SECS: i64 = 60 * 24 * 3600;
const SCOPES: &str = "instagram_business_basic,instagram_business_content_publish,instagram_business_manage_insights";
/// Instagram only redirects to https, so a tiny page on the project site forwards the answer
/// to the app's loopback listener (docs/callback.html).
pub const REDIRECT: &str = "https://daniellider1999.github.io/ClipManager/callback.html";

/// Browser sign-in with ClipManager's own Meta app: code -> short-lived -> 60-day token.
pub async fn connect_oauth(st: &AppState) -> Res<(Account, TokenSet)> {
    let c = crate::creds::instagram().ok_or_else(|| st.tr("This build has no Instagram app; paste an access token instead", "Dieser Build hat keine Instagram-App; füge stattdessen einen Zugriffstoken ein"))?;
    let state = oauth::random_string(24);
    let mut url = url::Url::parse("https://www.instagram.com/oauth/authorize").unwrap();
    url.query_pairs_mut()
        .append_pair("client_id", &c.id)
        .append_pair("redirect_uri", REDIRECT)
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPES)
        .append_pair("state", &state)
        .append_pair("enable_fb_login", "0")
        .append_pair("force_reauth", "true");
    let code = oauth::authorize(&st.app, url.as_str(), &state).await?;
    let code = code.trim_end_matches("#_");
    let r = st
        .http
        .post("https://api.instagram.com/oauth/access_token")
        .form(&[("client_id", c.id.as_str()), ("client_secret", c.secret.as_str()), ("grant_type", "authorization_code"), ("redirect_uri", REDIRECT), ("code", code)])
        .send()
        .await
        .ctx("Instagram sign-in")?;
    if !r.status().is_success() {
        return Err(net::api_error("Instagram", r).await);
    }
    let v: Value = r.json().await.ctx("Instagram sign-in")?;
    let short = v["access_token"].as_str().or(v["data"][0]["access_token"].as_str()).ok_or("Instagram gave no token")?.to_string();
    let r = st
        .http
        .get("https://graph.instagram.com/access_token")
        .query(&[("grant_type", "ig_exchange_token"), ("client_secret", c.secret.as_str()), ("access_token", short.as_str())])
        .send()
        .await
        .ctx("Instagram sign-in")?;
    if !r.status().is_success() {
        return Err(net::api_error("Instagram", r).await);
    }
    let v: Value = r.json().await.ctx("Instagram sign-in")?;
    let long = v["access_token"].as_str().ok_or("Instagram gave no long-lived token")?.to_string();
    let secs = v["expires_in"].as_i64().unwrap_or(LONG_LIVED_SECS);
    let (mut acc, mut tokens) = connect(st, &long).await?;
    acc.token_expires_at = net::expires_at(secs);
    tokens.expires_in = secs;
    Ok((acc, tokens))
}

async fn get(st: &AppState, token: &str, path: &str, fields: &[(&str, &str)]) -> Res<Value> {
    let r = st
        .http
        .get(format!("{API}/{path}"))
        .query(fields)
        .query(&[("access_token", token)])
        .send()
        .await
        .ctx("Instagram")?;
    if !r.status().is_success() {
        return Err(net::api_error("Instagram", r).await);
    }
    r.json().await.ctx("Instagram")
}

async fn post(st: &AppState, token: &str, path: &str, form: &[(&str, String)]) -> Res<Value> {
    let mut f: Vec<(&str, String)> = form.to_vec();
    f.push(("access_token", token.to_string()));
    let r = st.http.post(format!("{API}/{path}")).form(&f).send().await.ctx("Instagram")?;
    if !r.status().is_success() {
        return Err(net::api_error("Instagram", r).await);
    }
    r.json().await.ctx("Instagram")
}

pub async fn connect(st: &AppState, token: &str) -> Res<(Account, TokenSet)> {
    let token = token.trim();
    if token.len() < 20 {
        return Err("That doesn't look like an Instagram access token".into());
    }
    let me = get(st, token, "me", &[("fields", "user_id,username,name,account_type,profile_picture_url")])
        .await
        .map_err(|e| format!("Instagram didn't accept that token. Generate a new one in the Meta app dashboard. ({e})"))?;
    let user_id = me["user_id"].as_str().map(|s| s.to_string()).or_else(|| num(&me["user_id"]).map(|n| n.to_string()))
        .or_else(|| me["id"].as_str().map(|s| s.to_string()))
        .ok_or("Instagram didn't return an account id")?;
    let acc = Account {
        platform: Platform::Instagram,
        user_id,
        username: me["username"].as_str().unwrap_or_default().to_string(),
        display_name: me["name"].as_str().or(me["username"].as_str()).unwrap_or("Instagram").to_string(),
        avatar_url: me["profile_picture_url"].as_str().map(|s| s.to_string()),
        connected_at: now_ms(),
        token_expires_at: net::expires_at(LONG_LIVED_SECS),
        token_refreshed_at: now_ms(),
    };
    Ok((acc, TokenSet { access: token.to_string(), refresh: None, expires_in: LONG_LIVED_SECS }))
}

/// Long-lived tokens can be extended for another 60 days once they are a day old.
pub async fn refresh(st: &AppState, token: &str) -> Res<TokenSet> {
    let r = st
        .http
        .get("https://graph.instagram.com/refresh_access_token")
        .query(&[("grant_type", "ig_refresh_token"), ("access_token", token)])
        .send()
        .await
        .ctx("Instagram")?;
    if !r.status().is_success() {
        return Err(net::api_error("Instagram", r).await);
    }
    let v: Value = r.json().await.ctx("Instagram")?;
    Ok(TokenSet {
        access: v["access_token"].as_str().ok_or("Instagram gave no token")?.to_string(),
        refresh: None,
        expires_in: v["expires_in"].as_i64().unwrap_or(LONG_LIVED_SECS),
    })
}

pub async fn overview(st: &AppState, token: &str) -> Res<Overview> {
    let me = get(st, token, "me", &[("fields", "username,followers_count,media_count")]).await?;
    let mut ov = Overview {
        followers: num(&me["followers_count"]),
        video_count: num(&me["media_count"]),
        ..Default::default()
    };
    let media = get(
        st,
        token,
        "me/media",
        &[
            ("fields", "id,caption,media_type,media_product_type,thumbnail_url,media_url,permalink,timestamp,like_count,comments_count"),
            ("limit", "20"),
        ],
    )
    .await?;
    let items = media["data"].as_array().cloned().unwrap_or_default();
    // Views come from per-post insights; fetch them side by side.
    let views = futures_util::future::join_all(items.iter().map(|m| {
        let id = m["id"].as_str().unwrap_or_default().to_string();
        async move {
            get(st, token, &format!("{id}/insights"), &[("metric", "views")])
                .await
                .ok()
                .and_then(|v| {
                    let d = &v["data"][0];
                    num(&d["values"][0]["value"]).or_else(|| num(&d["total_value"]["value"]))
                })
        }
    }))
    .await;
    let (mut likes, mut total_views) = (0u64, 0u64);
    for (m, v) in items.iter().zip(views) {
        likes += num(&m["like_count"]).unwrap_or(0);
        total_views += v.unwrap_or(0);
        let caption = m["caption"].as_str().unwrap_or("").lines().next().unwrap_or("").to_string();
        let is_video = m["media_type"].as_str() == Some("VIDEO");
        ov.videos.push(VideoStat {
            id: m["id"].as_str().unwrap_or_default().to_string(),
            title: if caption.is_empty() { "No caption".into() } else { caption },
            thumbnail: m["thumbnail_url"].as_str().or(if is_video { None } else { m["media_url"].as_str() }).map(|s| s.to_string()),
            url: m["permalink"].as_str().map(|s| s.to_string()),
            published_at: m["timestamp"]
                .as_str()
                .and_then(|t| chrono::DateTime::parse_from_str(t, "%Y-%m-%dT%H:%M:%S%z").ok())
                .map(|d| d.timestamp_millis()),
            views: v,
            likes: num(&m["like_count"]),
            comments: num(&m["comments_count"]),
        });
    }
    ov.total_likes = Some(likes);
    ov.total_views = Some(total_views);
    ov.note = Some("Views and likes are summed over the 20 latest posts.".into());
    Ok(ov)
}

pub async fn upload(c: &JobCtx) -> Res<Outcome> {
    let j = &c.job;
    let o = &j.options;
    let st = &c.state;
    let acc = st.account(Platform::Instagram).ok_or("Instagram is not connected")?;
    let size = c.progress.total;

    c.stage(&c.state.tr("Creating the reel on Instagram", "Erstellt das Reel auf Instagram"), None);
    let mut form: Vec<(&str, String)> = vec![
        ("media_type", "REELS".into()),
        ("upload_type", "resumable".into()),
        ("caption", o.caption.chars().take(2200).collect()),
        ("share_to_feed", o.share_to_feed.unwrap_or(true).to_string()),
    ];
    if let Some(ms) = o.cover_ms {
        form.push(("thumb_offset", ms.to_string()));
    }
    let container = post(st, &c.token, &format!("{}/media", acc.user_id), &form).await?;
    let container_id = container["id"].as_str().ok_or("Instagram gave no container id")?.to_string();
    let upload_uri = container["uri"].as_str().ok_or("Instagram gave no upload address")?.to_string();

    c.stage(&c.state.tr("Uploading to Instagram", "Lädt zu Instagram hoch"), None);
    let body = net::body_from_file(&j.path, c.progress.clone()).await?;
    let r = st
        .http
        .post(&upload_uri)
        .header(AUTHORIZATION, format!("OAuth {}", c.token))
        .header("offset", "0")
        .header("file_size", size.to_string())
        .header(CONTENT_LENGTH, size)
        .body(body)
        .send()
        .await
        .ctx("Instagram upload")?;
    if !r.status().is_success() {
        return Err(net::api_error("Instagram", r).await);
    }

    c.stage(&c.state.tr("Instagram is preparing the reel", "Instagram bereitet das Reel vor"), Some(JobStatus::Processing));
    let mut ready = false;
    for _ in 0..120 {
        c.sleep(5).await?;
        let s = get(st, &c.token, &container_id, &[("fields", "status_code,status")]).await?;
        match s["status_code"].as_str().unwrap_or("") {
            "FINISHED" => {
                ready = true;
                break;
            }
            "ERROR" | "EXPIRED" => {
                return Err(format!("Instagram could not process the reel: {}", s["status"].as_str().unwrap_or("unknown")))
            }
            _ => {}
        }
    }
    if !ready {
        return Err("Instagram took more than 10 minutes to prepare the reel; retry later".into());
    }

    c.stage(&c.state.tr("Publishing on Instagram", "Veröffentlicht auf Instagram"), None);
    let published = post(st, &c.token, &format!("{}/media_publish", acc.user_id), &[("creation_id", container_id)]).await?;
    let media_id = published["id"].as_str().ok_or("Instagram did not confirm publishing")?.to_string();
    let url = get(st, &c.token, &media_id, &[("fields", "permalink")])
        .await
        .ok()
        .and_then(|v| v["permalink"].as_str().map(|s| s.to_string()));
    Ok(Outcome { remote_id: Some(media_id), url, stage: c.state.tr("Live on Instagram", "Live auf Instagram") })
}
