//! YouTube Data API v3: Google sign-in, resumable chunked upload, channel stats.
use crate::net::{self, JobCtx, Outcome};
use crate::oauth;
use crate::state::{now_ms, Account, AppState, ErrCtx, JobStatus, Platform, Res, Settings};
use crate::types::{num, Overview, TokenSet, VideoStat};
use reqwest::header::{CONTENT_LENGTH, CONTENT_RANGE, LOCATION, RANGE};
use serde_json::{json, Value};

const SCOPES: &str = "https://www.googleapis.com/auth/youtube.upload https://www.googleapis.com/auth/youtube.readonly";
const API: &str = "https://www.googleapis.com/youtube/v3";
const CHUNK: u64 = 8 * 1024 * 1024; // multiple of 256 KiB, as Google requires

fn need_creds(st: &AppState, s: &Settings) -> Res<crate::creds::Creds> {
    crate::creds::google(s).ok_or_else(|| st.tr("Add your Google client ID and secret under Accounts › Use your own API keys first", "Trage zuerst deine Google-Client-ID und das Secret unter Konten › Eigene API-Schlüssel ein"))
}

async fn token_request(st: &AppState, form: &[(&str, &str)]) -> Res<Value> {
    let r = st.http.post("https://oauth2.googleapis.com/token").form(form).send().await.ctx("Google sign-in")?;
    if !r.status().is_success() {
        return Err(net::api_error("Google", r).await);
    }
    r.json().await.ctx("Google sign-in")
}

pub async fn connect(st: &AppState) -> Res<(Account, TokenSet)> {
    let s = st.settings();
    let c = need_creds(st, &s)?;
    let verifier = oauth::random_string(64);
    let state = oauth::random_string(24);
    let mut url = url::Url::parse("https://accounts.google.com/o/oauth2/v2/auth").unwrap();
    url.query_pairs_mut()
        .append_pair("client_id", c.id.as_str())
        .append_pair("redirect_uri", &oauth::redirect_uri())
        .append_pair("response_type", "code")
        .append_pair("scope", SCOPES)
        .append_pair("access_type", "offline")
        .append_pair("prompt", "consent select_account")
        .append_pair("code_challenge", &oauth::challenge_b64(&verifier))
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &state);
    let code = oauth::authorize(&st.app, url.as_str(), &state).await?;
    let redirect = oauth::redirect_uri();
    let v = token_request(
        st,
        &[
            ("code", code.as_str()),
            ("client_id", c.id.as_str()),
            ("client_secret", c.secret.as_str()),
            ("redirect_uri", redirect.as_str()),
            ("grant_type", "authorization_code"),
            ("code_verifier", verifier.as_str()),
        ],
    )
    .await?;
    let tokens = TokenSet {
        access: v["access_token"].as_str().unwrap_or_default().to_string(),
        refresh: v["refresh_token"].as_str().map(|s| s.to_string()),
        expires_in: v["expires_in"].as_i64().unwrap_or(3600),
    };
    let ch = channel(st, &tokens.access).await?;
    let sn = &ch["snippet"];
    let acc = Account {
        platform: Platform::Youtube,
        user_id: ch["id"].as_str().unwrap_or_default().to_string(),
        username: sn["customUrl"].as_str().unwrap_or_default().to_string(),
        display_name: sn["title"].as_str().unwrap_or("YouTube channel").to_string(),
        avatar_url: sn["thumbnails"]["default"]["url"].as_str().map(|s| s.to_string()),
        connected_at: now_ms(),
        token_expires_at: net::expires_at(tokens.expires_in),
        token_refreshed_at: now_ms(),
    };
    Ok((acc, tokens))
}

pub async fn refresh(st: &AppState, refresh_token: &str) -> Res<TokenSet> {
    let s = st.settings();
    let c = need_creds(st, &s)?;
    let v = token_request(
        st,
        &[
            ("client_id", c.id.as_str()),
            ("client_secret", c.secret.as_str()),
            ("refresh_token", refresh_token),
            ("grant_type", "refresh_token"),
        ],
    )
    .await?;
    Ok(TokenSet {
        access: v["access_token"].as_str().unwrap_or_default().to_string(),
        refresh: v["refresh_token"].as_str().map(|s| s.to_string()),
        expires_in: v["expires_in"].as_i64().unwrap_or(3600),
    })
}

/// Tell Google to withdraw ClipManager's access. YouTube's policy requires this when the user disconnects.
pub async fn revoke(http: reqwest::Client, token: String) -> bool {
    let r = http.post("https://oauth2.googleapis.com/revoke").form(&[("token", token.as_str())]).send().await;
    matches!(r, Ok(r) if r.status().is_success())
}

async fn get(st: &AppState, token: &str, path: &str, query: &[(&str, &str)]) -> Res<Value> {
    let r = st.http.get(format!("{API}/{path}")).bearer_auth(token).query(query).send().await.ctx("YouTube")?;
    if !r.status().is_success() {
        return Err(net::api_error("YouTube", r).await);
    }
    r.json().await.ctx("YouTube")
}

async fn channel(st: &AppState, token: &str) -> Res<Value> {
    let v = get(st, token, "channels", &[("part", "snippet,statistics,contentDetails"), ("mine", "true")]).await?;
    v["items"].get(0).cloned().ok_or_else(|| "This Google account has no YouTube channel yet".to_string())
}

pub async fn overview(st: &AppState, token: &str) -> Res<Overview> {
    let ch = channel(st, token).await?;
    let stats = &ch["statistics"];
    let mut ov = Overview {
        followers: num(&stats["subscriberCount"]),
        total_views: num(&stats["viewCount"]),
        video_count: num(&stats["videoCount"]),
        ..Default::default()
    };
    let uploads = ch["contentDetails"]["relatedPlaylists"]["uploads"].as_str().unwrap_or_default().to_string();
    if uploads.is_empty() {
        return Ok(ov);
    }
    let items = get(st, token, "playlistItems", &[("part", "contentDetails"), ("playlistId", &uploads), ("maxResults", "25")]).await?;
    let ids: Vec<String> = items["items"]
        .as_array()
        .map(|a| a.iter().filter_map(|i| i["contentDetails"]["videoId"].as_str().map(|s| s.to_string())).collect())
        .unwrap_or_default();
    if ids.is_empty() {
        return Ok(ov);
    }
    let vids = get(st, token, "videos", &[("part", "snippet,statistics"), ("id", &ids.join(","))]).await?;
    for v in vids["items"].as_array().cloned().unwrap_or_default() {
        let sn = &v["snippet"];
        let s = &v["statistics"];
        let id = v["id"].as_str().unwrap_or_default().to_string();
        ov.videos.push(VideoStat {
            url: Some(format!("https://www.youtube.com/watch?v={id}")),
            id,
            title: sn["title"].as_str().unwrap_or_default().to_string(),
            thumbnail: sn["thumbnails"]["medium"]["url"].as_str().map(|s| s.to_string()),
            published_at: sn["publishedAt"]
                .as_str()
                .and_then(|t| chrono::DateTime::parse_from_rfc3339(t).ok())
                .map(|d| d.timestamp_millis()),
            views: num(&s["viewCount"]),
            likes: num(&s["likeCount"]),
            comments: num(&s["commentCount"]),
        });
    }
    Ok(ov)
}

pub async fn upload(c: &JobCtx) -> Res<Outcome> {
    let j = &c.job;
    let o = &j.options;
    let size = c.progress.total;
    let http = &c.state.http;
    let requested = o.privacy.clone().unwrap_or_else(|| "public".into());
    let mut status = json!({
        "privacyStatus": requested,
        "selfDeclaredMadeForKids": o.made_for_kids.unwrap_or(false),
    });
    let scheduled = j.scheduled_at.filter(|at| j.native_schedule && *at > now_ms());
    if let Some(at) = scheduled {
        status["privacyStatus"] = json!("private");
        status["publishAt"] = json!(chrono::DateTime::from_timestamp_millis(at)
            .unwrap()
            .to_rfc3339_opts(chrono::SecondsFormat::Secs, true));
    }
    let title: String = o
        .title
        .clone()
        .filter(|t| !t.trim().is_empty())
        .unwrap_or_else(|| net::stem(&j.clip_name))
        .chars()
        .take(100)
        .collect();
    let meta = json!({
        "snippet": { "title": title, "description": o.caption, "categoryId": "22" },
        "status": status,
    });

    c.stage(&c.state.tr("Starting upload to YouTube", "Upload zu YouTube startet"), None);
    let r = http
        .post("https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status")
        .bearer_auth(&c.token)
        .header("X-Upload-Content-Length", size)
        .header("X-Upload-Content-Type", net::mime_for(&j.path))
        .json(&meta)
        .send()
        .await
        .ctx("YouTube")?;
    if !r.status().is_success() {
        return Err(net::api_error("YouTube", r).await);
    }
    let session = r
        .headers()
        .get(LOCATION)
        .and_then(|v| v.to_str().ok())
        .ok_or("YouTube gave no upload address")?
        .to_string();

    c.stage(&c.state.tr("Uploading to YouTube", "Lädt zu YouTube hoch"), None);
    let mut offset = 0u64;
    let mut video: Option<Value> = None;
    while offset < size {
        c.check_cancel()?;
        let len = CHUNK.min(size - offset);
        let data = net::read_chunk(&j.path, offset, len).await?;
        c.progress.set(offset);
        let resp = http
            .put(&session)
            .bearer_auth(&c.token)
            .header(CONTENT_LENGTH, len)
            .header(CONTENT_RANGE, format!("bytes {}-{}/{}", offset, offset + len - 1, size))
            .body(net::body_from_vec(data, c.progress.clone()))
            .send()
            .await
            .ctx("YouTube upload")?;
        match resp.status().as_u16() {
            200 | 201 => {
                video = Some(resp.json().await.ctx("YouTube")?);
                break;
            }
            308 => {
                // Resume from what Google confirms it has.
                offset = resp
                    .headers()
                    .get(RANGE)
                    .and_then(|v| v.to_str().ok())
                    .and_then(|r| r.rsplit('-').next())
                    .and_then(|n| n.parse::<u64>().ok())
                    .map(|last| last + 1)
                    .unwrap_or(offset + len);
            }
            _ => return Err(net::api_error("YouTube", resp).await),
        }
    }
    let video = video.ok_or("YouTube did not confirm the upload")?;
    let id = video["id"].as_str().unwrap_or_default().to_string();
    let got_privacy = video["status"]["privacyStatus"].as_str().unwrap_or_default().to_string();

    c.stage(&c.state.tr("YouTube is processing the video", "YouTube verarbeitet das Video"), Some(JobStatus::Processing));
    let mut processed = false;
    for _ in 0..60 {
        c.sleep(5).await?;
        let v = get(&c.state, &c.token, "videos", &[("part", "status,processingDetails"), ("id", &id)]).await?;
        let item = &v["items"][0];
        match item["status"]["uploadStatus"].as_str().unwrap_or("") {
            "processed" => {
                processed = true;
                break;
            }
            "failed" => return Err(format!("YouTube could not process it: {}", item["status"]["failureReason"].as_str().unwrap_or("unknown"))),
            "rejected" => return Err(format!("YouTube rejected it: {}", item["status"]["rejectionReason"].as_str().unwrap_or("unknown"))),
            _ => {}
        }
    }
    let mut stage = if let Some(at) = scheduled {
        format!("{} {}", c.state.tr("Scheduled on YouTube for", "Auf YouTube geplant für"), net::fmt_time(at, c.state.german()))
    } else {
        match got_privacy.as_str() {
            "public" => c.state.tr("Live on YouTube", "Live auf YouTube"),
            "unlisted" => c.state.tr("Uploaded as unlisted", "Als nicht gelistet hochgeladen"),
            _ => c.state.tr("Uploaded as private", "Als privat hochgeladen"),
        }
    };
    if scheduled.is_none() && requested == "public" && got_privacy == "private" {
        stage = c.state.tr("Uploaded, but YouTube kept it private: your Google API project is not verified yet", "Hochgeladen, aber YouTube hält es privat: dein Google-API-Projekt ist noch nicht verifiziert");
    }
    if !processed {
        stage.push_str(&c.state.tr(" · still processing", " · wird noch verarbeitet"));
    }
    Ok(Outcome { url: Some(format!("https://youtube.com/shorts/{id}")), remote_id: Some(id), stage })
}
