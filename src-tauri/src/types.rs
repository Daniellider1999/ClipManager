use serde::Serialize;

#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct VideoStat {
    pub id: String,
    pub title: String,
    pub thumbnail: Option<String>,
    pub url: Option<String>,
    pub published_at: Option<i64>,
    pub views: Option<u64>,
    pub likes: Option<u64>,
    pub comments: Option<u64>,
}

#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Overview {
    pub followers: Option<u64>,
    pub total_views: Option<u64>,
    pub total_likes: Option<u64>,
    pub video_count: Option<u64>,
    pub videos: Vec<VideoStat>,
    pub note: Option<String>,
}

pub struct TokenSet {
    pub access: String,
    pub refresh: Option<String>,
    pub expires_in: i64,
}

#[derive(Serialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct CreatorInfo {
    pub nickname: String,
    pub username: String,
    pub avatar_url: Option<String>,
    pub privacy_options: Vec<String>,
    pub comment_disabled: bool,
    pub duet_disabled: bool,
    pub stitch_disabled: bool,
    pub max_duration_sec: Option<u64>,
}

pub fn num(v: &serde_json::Value) -> Option<u64> {
    v.as_u64().or_else(|| v.as_str().and_then(|s| s.parse().ok()))
}
