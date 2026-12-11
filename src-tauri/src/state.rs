use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};
use tokio_util::sync::CancellationToken;

pub type Res<T> = Result<T, String>;

/// Adds a short context line to any error, turning it into a String.
pub trait ErrCtx<T> {
    fn ctx(self, msg: &str) -> Res<T>;
}
impl<T, E: std::fmt::Display> ErrCtx<T> for Result<T, E> {
    fn ctx(self, msg: &str) -> Res<T> {
        self.map_err(|e| format!("{msg}: {e}"))
    }
}

pub fn now_ms() -> i64 {
    chrono::Utc::now().timestamp_millis()
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Hash, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Platform {
    Instagram,
    Tiktok,
    Youtube,
}

impl Platform {
    pub fn key(&self) -> &'static str {
        match self {
            Platform::Instagram => "instagram",
            Platform::Tiktok => "tiktok",
            Platform::Youtube => "youtube",
        }
    }
    pub fn label(&self) -> &'static str {
        match self {
            Platform::Instagram => "Instagram",
            Platform::Tiktok => "TikTok",
            Platform::Youtube => "YouTube",
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub google_client_id: String,
    pub google_client_secret: String,
    pub tiktok_client_key: String,
    pub tiktok_client_secret: String,
    pub watch_folder: Option<String>,
    pub close_to_tray: bool,
    pub max_parallel: u32,
    /// Interface preferences (theme, layout, language, dashboard). Owned by the UI.
    pub ui: serde_json::Value,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            google_client_id: String::new(),
            google_client_secret: String::new(),
            tiktok_client_key: String::new(),
            tiktok_client_secret: String::new(),
            watch_folder: None,
            close_to_tray: true,
            max_parallel: 2,
            ui: serde_json::json!({}),
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Clip {
    pub id: String,
    pub path: String,
    pub name: String,
    pub size: u64,
    pub added_at: i64,
    pub duration: Option<f64>,
    pub width: Option<u32>,
    pub height: Option<u32>,
    /// Board column set by the user: inbox, ready or published (posted by hand).
    pub stage: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub platform: Platform,
    pub user_id: String,
    pub username: String,
    pub display_name: String,
    pub avatar_url: Option<String>,
    pub connected_at: i64,
    pub token_expires_at: i64,
    pub token_refreshed_at: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct JobOptions {
    /// Caption (Instagram, TikTok) or description (YouTube).
    pub caption: String,
    /// YouTube title.
    pub title: Option<String>,
    /// YouTube: public / unlisted / private. TikTok: one of the creator's privacy_level_options.
    pub privacy: Option<String>,
    pub made_for_kids: Option<bool>,
    pub allow_comments: bool,
    pub allow_duet: bool,
    pub allow_stitch: bool,
    pub brand_organic: bool,
    pub brand_content: bool,
    /// TikTok: "direct" (post) or "inbox" (send to drafts).
    pub tiktok_mode: Option<String>,
    pub share_to_feed: Option<bool>,
    pub cover_ms: Option<u64>,
}

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum JobStatus {
    Scheduled,
    Queued,
    Uploading,
    Processing,
    Done,
    Failed,
    Canceled,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Job {
    pub id: String,
    pub batch_id: String,
    pub clip_id: String,
    pub path: String,
    pub clip_name: String,
    pub platform: Platform,
    pub options: JobOptions,
    pub scheduled_at: Option<i64>,
    /// YouTube schedules natively (upload now, publish later).
    pub native_schedule: bool,
    pub created_at: i64,
    pub finished_at: Option<i64>,
    pub status: JobStatus,
    pub progress: f64,
    pub stage: String,
    pub bytes_sent: u64,
    pub bytes_total: u64,
    pub speed_bps: f64,
    pub error: Option<String>,
    pub result_url: Option<String>,
    pub remote_id: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Store {
    pub settings: Settings,
    pub clips: Vec<Clip>,
    pub accounts: Vec<Account>,
    pub jobs: Vec<Job>,
}

pub struct AppState {
    pub store: Mutex<Store>,
    path: PathBuf,
    pub app: AppHandle,
    pub http: reqwest::Client,
    pub cancels: Mutex<HashMap<String, CancellationToken>>,
}

impl AppState {
    pub fn load(app: &AppHandle) -> Res<Self> {
        let dir = app.path().app_data_dir().ctx("App data folder")?;
        std::fs::create_dir_all(&dir).ctx("Create app data folder")?;
        let path = dir.join("state.json");
        let mut store: Store = match std::fs::read_to_string(&path) {
            Ok(text) => serde_json::from_str(&text).unwrap_or_else(|_| {
                let _ = std::fs::copy(&path, dir.join("state.broken.json"));
                Store::default()
            }),
            Err(_) => Store::default(),
        };
        // Jobs that were running when the app closed can't continue: mark them for retry.
        for j in store.jobs.iter_mut() {
            if matches!(j.status, JobStatus::Uploading | JobStatus::Processing) {
                j.status = JobStatus::Failed;
                j.error = Some("Interrupted because ClipManager was closed. Retry to upload again.".into());
                j.speed_bps = 0.0;
            }
        }
        let http = reqwest::Client::builder()
            .user_agent("ClipManager/1.0")
            .connect_timeout(std::time::Duration::from_secs(30))
            .build()
            .ctx("HTTP client")?;
        Ok(AppState {
            store: Mutex::new(store),
            path,
            app: app.clone(),
            http,
            cancels: Mutex::new(HashMap::new()),
        })
    }

    pub fn snapshot(&self) -> Store {
        self.store.lock().unwrap().clone()
    }

    pub fn save(&self) {
        let text = {
            let s = self.store.lock().unwrap();
            serde_json::to_string_pretty(&*s).unwrap_or_default()
        };
        let tmp = self.path.with_extension("json.tmp");
        if std::fs::write(&tmp, text).is_ok() {
            let _ = std::fs::rename(&tmp, &self.path);
        }
    }

    /// Persist and push the whole store to the window.
    pub fn commit(&self) -> Store {
        self.save();
        let s = self.snapshot();
        let _ = self.app.emit("store", &s);
        s
    }

    pub fn update_job<F: FnOnce(&mut Job)>(&self, id: &str, f: F, persist: bool) -> Option<Job> {
        let job = {
            let mut s = self.store.lock().unwrap();
            let j = s.jobs.iter_mut().find(|j| j.id == id)?;
            f(j);
            j.clone()
        };
        let _ = self.app.emit("job", &job);
        if persist {
            self.save();
        }
        Some(job)
    }

    pub fn settings(&self) -> Settings {
        self.store.lock().unwrap().settings.clone()
    }

    /// The interface language, for status texts written by the backend.
    pub fn german(&self) -> bool {
        self.store.lock().unwrap().settings.ui["language"].as_str() == Some("de")
    }

    /// Picks the English or German text.
    pub fn tr(&self, en: &str, de: &str) -> String {
        if self.german() { de.to_string() } else { en.to_string() }
    }

    pub fn close_to_tray(&self) -> bool {
        self.store.lock().unwrap().settings.close_to_tray
    }

    pub fn account(&self, p: Platform) -> Option<Account> {
        self.store.lock().unwrap().accounts.iter().find(|a| a.platform == p).cloned()
    }

    pub fn set_account(&self, acc: Account) {
        let mut s = self.store.lock().unwrap();
        s.accounts.retain(|a| a.platform != acc.platform);
        s.accounts.push(acc);
    }
}
