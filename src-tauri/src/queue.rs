//! Background worker: starts due jobs, keeps tokens fresh, reports results.
use crate::net::{JobCtx, Outcome, Progress};
use crate::secrets;
use crate::state::{now_ms, AppState, Job, JobStatus, Platform, Res};
use crate::types::TokenSet;
use crate::{instagram, tiktok, youtube};
use std::sync::Arc;
use tokio_util::sync::CancellationToken;

pub fn start(st: Arc<AppState>) {
    tauri::async_runtime::spawn(async move {
        loop {
            tick(&st);
            tokio::time::sleep(std::time::Duration::from_secs(2)).await;
        }
    });
}

fn tick(st: &Arc<AppState>) {
    let now = now_ms();
    let mut start: Vec<Job> = Vec::new();
    let starting = st.tr("Starting", "Startet");
    {
        let mut s = st.store.lock().unwrap();
        let max = s.settings.max_parallel.max(1) as usize;
        let mut running = s.jobs.iter().filter(|j| matches!(j.status, JobStatus::Uploading | JobStatus::Processing)).count();
        for j in s.jobs.iter_mut() {
            if running >= max {
                break;
            }
            let due = j.status == JobStatus::Queued
                || (j.status == JobStatus::Scheduled && j.scheduled_at.map(|t| t <= now).unwrap_or(true));
            if due {
                j.status = JobStatus::Uploading;
                j.stage = starting.clone();
                j.error = None;
                j.progress = 0.0;
                j.bytes_sent = 0;
                running += 1;
                start.push(j.clone());
            }
        }
    }
    if start.is_empty() {
        return;
    }
    st.commit();
    for job in start {
        let st = st.clone();
        tauri::async_runtime::spawn(async move { run(st, job).await });
    }
}

async fn run(st: Arc<AppState>, job: Job) {
    let cancel = CancellationToken::new();
    st.cancels.lock().unwrap().insert(job.id.clone(), cancel.clone());
    let result = tokio::select! {
        r = execute(st.clone(), job.clone(), cancel.clone()) => r,
        _ = cancel.cancelled() => Err("Canceled".to_string()),
    };
    st.cancels.lock().unwrap().remove(&job.id);
    let canceled = cancel.is_cancelled();
    // Translate before update_job: it holds the store lock while running the closure,
    // and tr() locks the store too (std Mutex is not reentrant, so that froze the app).
    let (canceled_text, failed_text) = (st.tr("Canceled", "Abgebrochen"), st.tr("Failed", "Fehlgeschlagen"));
    st.update_job(
        &job.id,
        |j| {
            j.speed_bps = 0.0;
            j.finished_at = Some(now_ms());
            match result {
                Ok(o) => {
                    j.status = JobStatus::Done;
                    j.progress = 1.0;
                    j.stage = o.stage;
                    j.result_url = o.url;
                    j.remote_id = o.remote_id;
                }
                Err(e) if canceled => {
                    j.status = JobStatus::Canceled;
                    j.stage = canceled_text;
                    let _ = e;
                }
                Err(e) => {
                    j.status = JobStatus::Failed;
                    j.stage = failed_text;
                    j.error = Some(e);
                }
            }
        },
        true,
    );
}

async fn execute(st: Arc<AppState>, job: Job, cancel: CancellationToken) -> Res<Outcome> {
    let size = std::fs::metadata(&job.path)
        .map_err(|_| format!("{} {}", st.tr("The clip file is missing:", "Die Clip-Datei fehlt:"), job.path))?
        .len();
    let token = access_token(&st, job.platform).await?;
    let ctx = JobCtx {
        progress: Arc::new(Progress::new(st.clone(), job.id.clone(), size)),
        state: st,
        job,
        token,
        cancel,
    };
    match ctx.job.platform {
        Platform::Youtube => youtube::upload(&ctx).await,
        Platform::Tiktok => tiktok::upload(&ctx).await,
        Platform::Instagram => instagram::upload(&ctx).await,
    }
}

pub fn store_tokens(st: &AppState, p: Platform, t: &TokenSet) -> Res<()> {
    secrets::set(p, "access", &t.access)?;
    if let Some(r) = &t.refresh {
        secrets::set(p, "refresh", r)?;
    }
    let mut s = st.store.lock().unwrap();
    if let Some(a) = s.accounts.iter_mut().find(|a| a.platform == p) {
        a.token_expires_at = now_ms() + t.expires_in * 1000;
        a.token_refreshed_at = now_ms();
    }
    Ok(())
}

/// A valid access token for the platform, refreshing it first when needed.
pub async fn access_token(st: &AppState, p: Platform) -> Res<String> {
    let acc = st.account(p).ok_or_else(|| st.tr(&format!("{} is not connected", p.label()), &format!("{} ist nicht verbunden", p.label())))?;
    let access = secrets::get(p, "access").ok_or_else(|| st.tr(&format!("{} sign-in is missing; reconnect it under Accounts", p.label()), &format!("Anmeldung bei {} fehlt; verbinde es unter Konten neu", p.label())))?;
    let now = now_ms();
    match p {
        Platform::Youtube | Platform::Tiktok => {
            if acc.token_expires_at - now > 120_000 {
                return Ok(access);
            }
            let refresh = secrets::get(p, "refresh")
                .ok_or_else(|| st.tr(&format!("{} sign-in expired; reconnect it under Accounts", p.label()), &format!("Anmeldung bei {} abgelaufen; verbinde es unter Konten neu", p.label())))?;
            let fresh = if p == Platform::Youtube {
                youtube::refresh(st, &refresh).await
            } else {
                tiktok::refresh(st, &refresh).await
            }
            .map_err(|e| format!("{} ({e})", st.tr(&format!("{} sign-in expired; reconnect it under Accounts", p.label()), &format!("Anmeldung bei {} abgelaufen; verbinde es unter Konten neu", p.label()))))?;
            store_tokens(st, p, &fresh)?;
            st.save();
            Ok(fresh.access)
        }
        Platform::Instagram => {
            // Unified-login tokens don't expire and can't be refreshed this way.
            if !instagram::is_ig_token(&access) || now - acc.token_refreshed_at < 7 * 24 * 3600 * 1000 {
                return Ok(access);
            }
            match instagram::refresh(st, &access).await {
                Ok(fresh) => {
                    store_tokens(st, p, &fresh)?;
                    st.save();
                    Ok(fresh.access)
                }
                Err(e) if acc.token_expires_at <= now => {
                    Err(format!("{} ({e})", st.tr("Instagram token expired; paste a new one under Accounts", "Instagram-Token abgelaufen; füge unter Konten einen neuen ein")))
                }
                Err(_) => Ok(access),
            }
        }
    }
}
