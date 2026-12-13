use crate::queue::{access_token, store_tokens};
use crate::state::{now_ms, AppState, Clip, ErrCtx, Job, JobOptions, JobStatus, Platform, Res, Settings, Store};
use crate::types::{CreatorInfo, Overview};
use crate::{instagram, secrets, tiktok, youtube};
use serde::Deserialize;
use std::sync::Arc;
use tauri::State;

type St<'a> = State<'a, Arc<AppState>>;

const VIDEO_EXT: &[&str] = &["mp4", "mov", "m4v", "webm"];

fn is_video(p: &std::path::Path) -> bool {
    p.extension()
        .map(|e| VIDEO_EXT.contains(&e.to_string_lossy().to_lowercase().as_str()))
        .unwrap_or(false)
}

fn add_paths(st: &AppState, paths: Vec<std::path::PathBuf>) {
    let mut s = st.store.lock().unwrap();
    for p in paths {
        if !is_video(&p) {
            continue;
        }
        let path = p.to_string_lossy().to_string();
        if s.clips.iter().any(|c| c.path.eq_ignore_ascii_case(&path)) {
            continue;
        }
        let size = std::fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
        s.clips.push(Clip {
            id: uuid::Uuid::new_v4().to_string(),
            name: p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| path.clone()),
            path,
            size,
            added_at: now_ms(),
            ..Default::default()
        });
    }
}

#[tauri::command]
pub fn get_store(state: St) -> Store {
    state.snapshot()
}

#[tauri::command]
pub fn save_settings(state: St, settings: Settings) -> Store {
    state.store.lock().unwrap().settings = settings;
    state.commit()
}

#[tauri::command]
pub fn add_clips(state: St, paths: Vec<String>) -> Store {
    add_paths(&state, paths.into_iter().map(std::path::PathBuf::from).collect());
    state.commit()
}

/// Adds every video in the folder and remembers it as the watch folder.
#[tauri::command]
pub fn scan_folder(state: St, path: Option<String>) -> Res<Store> {
    let folder = match path {
        Some(p) => p,
        None => match state.settings().watch_folder {
            Some(p) => p,
            None => return Ok(state.snapshot()),
        },
    };
    let entries = std::fs::read_dir(&folder).ctx("Read folder")?;
    let files = entries.filter_map(|e| e.ok()).map(|e| e.path()).filter(|p| p.is_file()).collect();
    add_paths(&state, files);
    state.store.lock().unwrap().settings.watch_folder = Some(folder);
    Ok(state.commit())
}

#[tauri::command]
pub fn remove_clip(state: St, id: String) -> Store {
    state.store.lock().unwrap().clips.retain(|c| c.id != id);
    state.commit()
}

/// Moves a clip between the board's own columns: inbox, ready or published (posted by hand).
#[tauri::command]
pub fn set_clip_stage(state: St, id: String, stage: Option<String>) -> Store {
    if let Some(c) = state.store.lock().unwrap().clips.iter_mut().find(|c| c.id == id) {
        c.stage = stage.filter(|s| ["inbox", "ready", "published"].contains(&s.as_str()));
    }
    state.commit()
}

#[tauri::command]
pub fn update_clip_meta(state: St, id: String, duration: f64, width: u32, height: u32) {
    let mut s = state.store.lock().unwrap();
    if let Some(c) = s.clips.iter_mut().find(|c| c.id == id) {
        c.duration = Some(duration);
        c.width = Some(width);
        c.height = Some(height);
    }
    drop(s);
    state.save();
}

#[tauri::command]
pub fn builtin_creds() -> crate::creds::Builtin {
    crate::creds::builtin()
}

#[tauri::command]
pub fn cancel_sign_in() {
    crate::oauth::cancel();
}

#[tauri::command]
pub async fn connect_account(state: St<'_>, platform: Platform, token: Option<String>) -> Res<Store> {
    let (acc, tokens) = match platform {
        Platform::Youtube => youtube::connect(&state).await?,
        Platform::Tiktok => tiktok::connect(&state).await?,
        Platform::Instagram => match token.as_deref().map(str::trim).filter(|t| !t.is_empty()) {
            Some(t) => instagram::connect(&state, t).await?,
            None => instagram::connect_oauth(&state).await?,
        },
    };
    secrets::clear(platform);
    state.set_account(acc);
    store_tokens(&state, platform, &tokens)?;
    Ok(state.commit())
}

#[tauri::command]
pub fn disconnect_account(state: St, platform: Platform) -> Store {
    if platform == Platform::Youtube {
        if let Some(token) = secrets::get(platform, "refresh").or_else(|| secrets::get(platform, "access")) {
            tauri::async_runtime::spawn(youtube::revoke(state.http.clone(), token));
        }
    }
    secrets::clear(platform);
    state.store.lock().unwrap().accounts.retain(|a| a.platform != platform);
    state.commit()
}

#[tauri::command]
pub async fn account_overview(state: St<'_>, platform: Platform) -> Res<Overview> {
    let token = access_token(&state, platform).await?;
    match platform {
        Platform::Youtube => youtube::overview(&state, &token).await,
        Platform::Tiktok => tiktok::overview(&state, &token).await,
        Platform::Instagram => instagram::overview(&state, &token).await,
    }
}

#[tauri::command]
pub async fn tiktok_creator_info(state: St<'_>) -> Res<CreatorInfo> {
    let token = access_token(&state, Platform::Tiktok).await?;
    tiktok::creator_info(&state, &token).await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    platform: Platform,
    options: JobOptions,
}

#[tauri::command]
pub fn create_jobs(state: St, clip_id: String, targets: Vec<Target>, scheduled_at: Option<i64>) -> Res<Store> {
    let clip = state
        .snapshot()
        .clips
        .into_iter()
        .find(|c| c.id == clip_id)
        .ok_or_else(|| state.tr("That clip is no longer in the library", "Dieser Clip ist nicht mehr in der Bibliothek"))?;
    if targets.is_empty() {
        return Err(state.tr("Pick at least one platform", "Wähle mindestens eine Plattform"));
    }
    let later = scheduled_at.filter(|t| *t > now_ms() + 60_000);
    let de = state.german();
    let waiting = state.tr("Waiting to upload", "Wartet auf Upload");
    let batch = uuid::Uuid::new_v4().to_string();
    let mut s = state.store.lock().unwrap();
    for t in targets {
        if !s.accounts.iter().any(|a| a.platform == t.platform) {
            return Err(format!("{} {}", state.tr("Connect first:", "Zuerst verbinden:"), t.platform.label()));
        }
        let native = later.is_some() && t.platform == Platform::Youtube;
        let (status, stage) = match later {
            Some(_) if native => (JobStatus::Queued, waiting.clone()),
            Some(at) => (JobStatus::Scheduled, format!("{} {}", state.tr("Posts", "Geht online"), crate::net::fmt_time(at, de))),
            None => (JobStatus::Queued, waiting.clone()),
        };
        s.jobs.push(Job {
            id: uuid::Uuid::new_v4().to_string(),
            batch_id: batch.clone(),
            clip_id: clip.id.clone(),
            path: clip.path.clone(),
            clip_name: clip.name.clone(),
            platform: t.platform,
            options: t.options,
            scheduled_at: later,
            native_schedule: native,
            created_at: now_ms(),
            finished_at: None,
            status,
            progress: 0.0,
            stage,
            bytes_sent: 0,
            bytes_total: clip.size,
            speed_bps: 0.0,
            error: None,
            result_url: None,
            remote_id: None,
        });
    }
    drop(s);
    Ok(state.commit())
}

#[tauri::command]
pub fn cancel_job(state: St, id: String) -> Store {
    let canceled = state.tr("Canceled", "Abgebrochen");
    if let Some(c) = state.cancels.lock().unwrap().get(&id) {
        c.cancel();
    }
    {
        let mut s = state.store.lock().unwrap();
        if let Some(j) = s.jobs.iter_mut().find(|j| j.id == id) {
            if matches!(j.status, JobStatus::Scheduled | JobStatus::Queued) {
                j.status = JobStatus::Canceled;
                j.stage = canceled.clone();
            }
        }
    }
    state.commit()
}

#[tauri::command]
pub fn retry_job(state: St, id: String) -> Store {
    let (waiting, posts, de) = (state.tr("Waiting to upload", "Wartet auf Upload"), state.tr("Posts", "Geht online"), state.german());
    {
        let mut s = state.store.lock().unwrap();
        if let Some(j) = s.jobs.iter_mut().find(|j| j.id == id) {
            if matches!(j.status, JobStatus::Failed | JobStatus::Canceled) {
                j.status = JobStatus::Queued;
                j.stage = waiting.clone();
                j.error = None;
                j.progress = 0.0;
                j.bytes_sent = 0;
                // A schedule that has passed is posted right away.
                if j.scheduled_at.map(|t| t <= now_ms()).unwrap_or(false) {
                    j.scheduled_at = None;
                    j.native_schedule = false;
                }
                if let Some(t) = j.scheduled_at {
                    if !j.native_schedule {
                        j.status = JobStatus::Scheduled;
                        j.stage = format!("{posts} {}", crate::net::fmt_time(t, de));
                    }
                }
            }
        }
    }
    state.commit()
}

/// Sends a scheduled post right away.
#[tauri::command]
pub fn post_now(state: St, id: String) -> Store {
    let waiting = state.tr("Waiting to upload", "Wartet auf Upload");
    {
        let mut s = state.store.lock().unwrap();
        if let Some(j) = s.jobs.iter_mut().find(|j| j.id == id && j.status == JobStatus::Scheduled) {
            j.status = JobStatus::Queued;
            j.scheduled_at = None;
            j.native_schedule = false;
            j.stage = waiting.clone();
        }
    }
    state.commit()
}

#[tauri::command]
pub fn remove_job(state: St, id: String) -> Store {
    if let Some(c) = state.cancels.lock().unwrap().get(&id) {
        c.cancel();
    }
    state.store.lock().unwrap().jobs.retain(|j| j.id != id);
    state.commit()
}

#[tauri::command]
pub fn clear_finished(state: St) -> Store {
    state
        .store
        .lock()
        .unwrap()
        .jobs
        .retain(|j| !matches!(j.status, JobStatus::Done | JobStatus::Canceled));
    state.commit()
}
