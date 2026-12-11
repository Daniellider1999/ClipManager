//! TikTok: Login Kit for Desktop (PKCE, hex challenge), Content Posting API, Display API stats.
use crate::net::{self, JobCtx, Outcome};
use crate::oauth;
use crate::state::{now_ms, Account, AppState, ErrCtx, JobStatus, Platform, Res, Settings};
use crate::types::{num, CreatorInfo, Overview, TokenSet, VideoStat};
use reqwest::header::{CONTENT_LENGTH, CONTENT_RANGE, CONTENT_TYPE};
use serde_json::{json, Value};

const API: &str = "https://open.tiktokapis.com/v2";
const SCOPES: &str = "user.info.basic,user.info.profile,user.info.stats,video.list,video.publish,video.upload";
const CHUNK: u64 = 10 * 1024 * 1024;
const MAX_CHUNK: u64 = 64 * 1024 * 1024;

fn need_creds(st: &AppState, s: &Settings) -> Res<crate::creds::Creds> {
    crate::creds::tiktok(s).ok_or_else(|| st.tr("Add your TikTok client key and secret under Accounts › Use your own API keys first", "Trage zuerst deinen TikTok-Client-Key und das Secret unter Konten › Eigene API-Schlüssel ein"))
}

fn tokens_from(v: &Value) -> Res<TokenSet> {
    if let Some(e) = v["error"].as_str().filter(|e| !e.is_empty()) {
        return Err(format!("TikTok sign-in failed: {e} {}", v["error_description"].as_str().unwrap_or("")));
    }
    Ok(TokenSet {
        access: v["access_token"].as_str().ok_or("TikTok gave no access token")?.to_string(),
        refresh: v["refresh_token"].as_str().map(|s| s.to_string()),
        expires_in: v["expires_in"].as_i64().unwrap_or(86400),
    })
}

async fn token_request(st: &AppState, form: &[(&str, &str)]) -> Res<Value> {
    let r = st.http.post(format!("{API}/oauth/token/")).form(form).send().await.ctx("TikTok sign-in")?;
    if !r.status().is_success() {
        return Err(net::api_error("TikTok", r).await);
    }
    r.json().await.ctx("TikTok sign-in")
}

/// Every TikTok API answer carries {"error":{"code":"ok"}} on success.
async fn call(st: &AppState, token: &str, req: reqwest::RequestBuilder) -> Res<Value> {
    let r = req.bearer_auth(token).send().await.ctx("TikTok")?;
    let status = r.status();
    let v: Value = r.json().await.unwrap_or(Value::Null);
    let code = v["error"]["code"].as_str().unwrap_or(if status.is_success() { "ok" } else { "error" });
    if code != "ok" {
        let msg = v["error"]["message"].as_str().unwrap_or("");
        return Err(match code {
            "spam_risk_too_many_posts" => "TikTok's daily post limit for this account is reached; try again tomorrow".into(),
            "unaudited_client_can_only_post_to_private_accounts" => {
                "Your TikTok app is not audited yet, so it can only post while the TikTok account itself is set to private".into()
            }
            "scope_not_authorized" => "TikTok didn't grant this permission; reconnect TikTok and allow all requested access".into(),
            _ => format!("TikTok: {code} {msg}").trim().to_string(),
        });
    }
    let _ = st;
    Ok(v)
}

pub async fn connect(st: &AppState) -> Res<(Account, TokenSet)> {
    let s = st.settings();
    let c = need_creds(st, &s)?;
    let verifier = oauth::random_string(64);
    let state = oauth::random_string(24);
    let mut url = url::Url::parse("https://www.tiktok.com/v2/auth/authorize/").unwrap();
    url.query_pairs_mut()
        .append_pair("client_key", c.id.as_str())
        .append_pair("scope", SCOPES)
        .append_pair("response_type", "code")
        .append_pair("redirect_uri", &oauth::redirect_uri())
        .append_pair("state", &state)
        .append_pair("code_challenge", &oauth::challenge_hex(&verifier))
        .append_pair("code_challenge_method", "S256");
    let code = oauth::authorize(&st.app, url.as_str(), &state).await?;
    let redirect = oauth::redirect_uri();
    let v = token_request(
        st,
        &[
            ("client_key", c.id.as_str()),
            ("client_secret", c.secret.as_str()),
            ("code", code.as_str()),
            ("grant_type", "authorization_code"),
            ("redirect_uri", redirect.as_str()),
            ("code_verifier", verifier.as_str()),
        ],
    )
    .await?;
    let tokens = tokens_from(&v)?;
    let open_id = v["open_id"].as_str().unwrap_or_default().to_string();
    let u = user_info(st, &tokens.access).await?;
    let acc = Account {
        platform: Platform::Tiktok,
        user_id: open_id,
        username: u["username"].as_str().unwrap_or_default().to_string(),
        display_name: u["display_name"].as_str().unwrap_or("TikTok").to_string(),
        avatar_url: u["avatar_url"].as_str().map(|s| s.to_string()),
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
            ("client_key", c.id.as_str()),
            ("client_secret", c.secret.as_str()),
            ("grant_type", "refresh_token"),
            ("refresh_token", refresh_token),
        ],
    )
    .await?;
    tokens_from(&v)
}

async fn user_info(st: &AppState, token: &str) -> Res<Value> {
    let req = st.http.get(format!(
        "{API}/user/info/?fields=open_id,avatar_url,display_name,username,follower_count,likes_count,video_count"
    ));
    let v = call(st, token, req).await?;
    Ok(v["data"]["user"].clone())
}

pub async fn overview(st: &AppState, token: &str) -> Res<Overview> {
    let u = user_info(st, token).await?;
    let mut ov = Overview {
        followers: num(&u["follower_count"]),
        total_likes: num(&u["likes_count"]),
        video_count: num(&u["video_count"]),
        ..Default::default()
    };
    let req = st
        .http
        .post(format!(
            "{API}/video/list/?fields=id,title,video_description,cover_image_url,share_url,view_count,like_count,comment_count,create_time"
        ))
        .json(&json!({ "max_count": 20 }));
    match call(st, token, req).await {
        Ok(v) => {
            let mut views = 0u64;
            for x in v["data"]["videos"].as_array().cloned().unwrap_or_default() {
                views += num(&x["view_count"]).unwrap_or(0);
                let title = x["title"].as_str().filter(|t| !t.is_empty()).or_else(|| x["video_description"].as_str()).unwrap_or("Untitled");
                ov.videos.push(VideoStat {
                    id: x["id"].as_str().unwrap_or_default().to_string(),
                    title: title.to_string(),
                    thumbnail: x["cover_image_url"].as_str().map(|s| s.to_string()),
                    url: x["share_url"].as_str().map(|s| s.to_string()),
                    published_at: x["create_time"].as_i64().map(|t| t * 1000),
                    views: num(&x["view_count"]),
                    likes: num(&x["like_count"]),
                    comments: num(&x["comment_count"]),
                });
            }
            ov.total_views = Some(views);
            ov.note = Some("Views are summed over the 20 latest videos.".into());
        }
        Err(e) => ov.note = Some(format!("Video list unavailable: {e}")),
    }
    Ok(ov)
}

pub async fn creator_info(st: &AppState, token: &str) -> Res<CreatorInfo> {
    let req = st
        .http
        .post(format!("{API}/post/publish/creator_info/query/"))
        .header(CONTENT_TYPE, "application/json; charset=UTF-8")
        .body("{}");
    let v = call(st, token, req).await?;
    let d = &v["data"];
    Ok(CreatorInfo {
        nickname: d["creator_nickname"].as_str().unwrap_or_default().to_string(),
        username: d["creator_username"].as_str().unwrap_or_default().to_string(),
        avatar_url: d["creator_avatar_url"].as_str().map(|s| s.to_string()),
        privacy_options: d["privacy_level_options"]
            .as_array()
            .map(|a| a.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
            .unwrap_or_default(),
        comment_disabled: d["comment_disabled"].as_bool().unwrap_or(false),
        duet_disabled: d["duet_disabled"].as_bool().unwrap_or(false),
        stitch_disabled: d["stitch_disabled"].as_bool().unwrap_or(false),
        max_duration_sec: num(&d["max_video_post_duration_sec"]),
    })
}

/// (chunk_size, total_chunk_count) for TikTok's FILE_UPLOAD. Up to 64 MB the file goes in one piece and TikTok then
/// requires chunk_size == video_size ("The chunk size is invalid" otherwise). Larger files use 10 MB chunks, the last
/// chunk taking the remainder (TikTok allows the final chunk to be bigger than chunk_size).
fn chunking(size: u64) -> (u64, u64) {
    if size <= MAX_CHUNK {
        return (size, 1);
    }
    let mut chunk = CHUNK;
    if size / chunk > 1000 {
        chunk = (size + 999) / 1000;
    }
    (chunk.min(MAX_CHUNK), (size / chunk).max(1))
}

pub async fn upload(c: &JobCtx) -> Res<Outcome> {
    let j = &c.job;
    let o = &j.options;
    let st = &c.state;
    let size = c.progress.total;
    let inbox = o.tiktok_mode.as_deref() == Some("inbox");

    c.stage(&c.state.tr("Checking your TikTok account", "Prüft dein TikTok-Konto"), None);
    let info = creator_info(st, &c.token).await?;
    let (chunk, count) = chunking(size);
    let source = json!({ "source": "FILE_UPLOAD", "video_size": size, "chunk_size": chunk, "total_chunk_count": count });

    let (endpoint, body) = if inbox {
        (format!("{API}/post/publish/inbox/video/init/"), json!({ "source_info": source }))
    } else {
        let privacy = o.privacy.clone().filter(|p| !p.is_empty()).ok_or_else(|| c.state.tr("Choose who can watch this TikTok", "Wähle, wer dieses TikTok sehen darf"))?;
        if !info.privacy_options.is_empty() && !info.privacy_options.contains(&privacy) {
            return Err("That TikTok privacy option is no longer available for this account; choose again".into());
        }
        let title: String = o.caption.chars().take(2200).collect();
        (
            format!("{API}/post/publish/video/init/"),
            json!({
                "post_info": {
                    "title": title,
                    "privacy_level": privacy,
                    "disable_comment": !o.allow_comments || info.comment_disabled,
                    "disable_duet": !o.allow_duet || info.duet_disabled,
                    "disable_stitch": !o.allow_stitch || info.stitch_disabled,
                    "video_cover_timestamp_ms": o.cover_ms.unwrap_or(1000),
                    "brand_content_toggle": o.brand_content,
                    "brand_organic_toggle": o.brand_organic,
                },
                "source_info": source,
            }),
        )
    };
    let req = st.http.post(endpoint).header(CONTENT_TYPE, "application/json; charset=UTF-8").body(body.to_string());
    let v = call(st, &c.token, req).await?;
    let publish_id = v["data"]["publish_id"].as_str().ok_or("TikTok gave no publish id")?.to_string();
    let upload_url = v["data"]["upload_url"].as_str().ok_or("TikTok gave no upload address")?.to_string();

    c.stage(&c.state.tr("Uploading to TikTok", "Lädt zu TikTok hoch"), None);
    for i in 0..count {
        c.check_cancel()?;
        let start = i * chunk;
        let end = if i == count - 1 { size } else { start + chunk };
        let len = end - start;
        let data = net::read_chunk(&j.path, start, len).await?;
        c.progress.set(start);
        let resp = st
            .http
            .put(&upload_url)
            .header(CONTENT_TYPE, net::mime_for(&j.path))
            .header(CONTENT_LENGTH, len)
            .header(CONTENT_RANGE, format!("bytes {}-{}/{}", start, end - 1, size))
            .body(net::body_from_vec(data, c.progress.clone()))
            .send()
            .await
            .ctx("TikTok upload")?;
        if !resp.status().is_success() {
            return Err(net::api_error("TikTok", resp).await);
        }
    }

    c.stage(&c.state.tr("TikTok is processing the video", "TikTok verarbeitet das Video"), Some(JobStatus::Processing));
    // Drafts: TikTok often reports PROCESSING for a long time and then just notifies the phone, so stop waiting after
    // about a minute unless it failed. Direct posts are watched for up to 10 minutes.
    let polls = if inbox { 15 } else { 150 };
    for _ in 0..polls {
        c.sleep(4).await?;
        let req = st
            .http
            .post(format!("{API}/post/publish/status/fetch/"))
            .header(CONTENT_TYPE, "application/json; charset=UTF-8")
            .body(json!({ "publish_id": publish_id }).to_string());
        let v = call(st, &c.token, req).await?;
        let d = &v["data"];
        match d["status"].as_str().unwrap_or("") {
            "PUBLISH_COMPLETE" => {
                let post_id = d["publicaly_available_post_id"].get(0).and_then(|x| num(x)).map(|n| n.to_string());
                let url = post_id.as_ref().map(|id| format!("https://www.tiktok.com/@{}/video/{}", info.username, id));
                let stage = if o.privacy.as_deref() == Some("SELF_ONLY") {
                    c.state.tr("Posted to TikTok (only you can see it)", "Auf TikTok gepostet (nur für dich sichtbar)")
                } else {
                    c.state.tr("Posted to TikTok", "Auf TikTok gepostet")
                };
                return Ok(Outcome { remote_id: post_id.or(Some(publish_id)), url, stage });
            }
            "SEND_TO_USER_INBOX" => {
                return Ok(Outcome {
                    remote_id: Some(publish_id),
                    url: None,
                    stage: c.state.tr("In your TikTok inbox: open TikTok on your phone to finish posting", "In deinem TikTok-Postfach: öffne TikTok auf dem Handy und poste es dort fertig"),
                })
            }
            "FAILED" => return Err(format!("TikTok could not post it: {}", d["fail_reason"].as_str().unwrap_or("unknown reason"))),
            _ => {}
        }
    }
    Ok(Outcome {
        remote_id: Some(publish_id),
        url: None,
        stage: if inbox {
            c.state.tr(
                "Sent to your TikTok inbox: TikTok notifies your phone when it's ready to finish posting (can take a few minutes)",
                "An dein TikTok-Postfach gesendet: TikTok benachrichtigt dein Handy, sobald du es fertig posten kannst (kann ein paar Minuten dauern)",
            )
        } else {
            c.state.tr("Uploaded; TikTok is still processing it", "Hochgeladen; TikTok verarbeitet es noch")
        },
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn chunking_follows_tiktok_rules() {
        const MB: u64 = 1024 * 1024;
        assert_eq!(chunking(3 * MB), (3 * MB, 1));
        assert_eq!(chunking(16_150_339), (16_150_339, 1)); // the 15.4 MB clip that failed
        assert_eq!(chunking(64 * MB), (64 * MB, 1));
        let size = 70 * MB + 123;
        let (chunk, count) = chunking(size);
        assert_eq!((chunk, count), (10 * MB, 7));
        assert!(size - chunk * (count - 1) <= 128 * MB); // final chunk within TikTok's limit
        let (chunk, count) = chunking(20_000 * MB);
        assert!(count <= 1000 && chunk <= MAX_CHUNK);
    }
}
