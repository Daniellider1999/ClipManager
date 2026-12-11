//! Upload plumbing shared by the platforms: progress-reporting bodies, file chunks, API errors.
use crate::state::{now_ms, AppState, ErrCtx, Job, JobStatus, Res};
use bytes::Bytes;
use futures_util::StreamExt;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Instant;
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio_util::sync::CancellationToken;

const PIECE: usize = 256 * 1024;

pub struct Progress {
    state: Arc<AppState>,
    job_id: String,
    pub total: u64,
    sent: AtomicU64,
    started: Instant,
    last_emit: Mutex<Instant>,
}

impl Progress {
    pub fn new(state: Arc<AppState>, job_id: String, total: u64) -> Self {
        Progress {
            state,
            job_id,
            total,
            sent: AtomicU64::new(0),
            started: Instant::now(),
            last_emit: Mutex::new(Instant::now() - std::time::Duration::from_secs(1)),
        }
    }

    pub fn add(&self, n: u64) {
        let s = self.sent.fetch_add(n, Ordering::Relaxed) + n;
        self.report(s, false);
    }

    /// Rewind or jump (e.g. a chunk is re-sent from a confirmed offset).
    pub fn set(&self, v: u64) {
        self.sent.store(v, Ordering::Relaxed);
        self.report(v, true);
    }

    fn report(&self, sent: u64, force: bool) {
        {
            let mut last = self.last_emit.lock().unwrap();
            if !force && last.elapsed().as_millis() < 200 && sent < self.total {
                return;
            }
            *last = Instant::now();
        }
        let total = self.total.max(1);
        let secs = self.started.elapsed().as_secs_f64().max(0.1);
        self.state.update_job(
            &self.job_id,
            |j| {
                j.bytes_sent = sent.min(total);
                j.bytes_total = total;
                j.progress = (sent as f64 / total as f64).min(1.0);
                j.speed_bps = sent as f64 / secs;
            },
            false,
        );
    }
}

/// What a platform upload hands back when it finishes.
pub struct Outcome {
    pub remote_id: Option<String>,
    pub url: Option<String>,
    pub stage: String,
}

pub struct JobCtx {
    pub state: Arc<AppState>,
    pub job: Job,
    pub token: String,
    pub cancel: CancellationToken,
    pub progress: Arc<Progress>,
}

impl JobCtx {
    pub fn stage(&self, text: &str, status: Option<JobStatus>) {
        let text = text.to_string();
        self.state.update_job(
            &self.job.id,
            move |j| {
                j.stage = text;
                if let Some(s) = status {
                    j.status = s;
                    if s == JobStatus::Processing {
                        j.progress = 1.0;
                        j.speed_bps = 0.0;
                    }
                }
            },
            status.is_some(),
        );
    }

    pub fn check_cancel(&self) -> Res<()> {
        if self.cancel.is_cancelled() {
            Err("Canceled".into())
        } else {
            Ok(())
        }
    }

    pub async fn sleep(&self, secs: u64) -> Res<()> {
        tokio::select! {
            _ = tokio::time::sleep(std::time::Duration::from_secs(secs)) => Ok(()),
            _ = self.cancel.cancelled() => Err("Canceled".into()),
        }
    }
}

/// A request body from bytes in memory that reports progress as it is sent.
pub fn body_from_vec(data: Vec<u8>, prog: Arc<Progress>) -> reqwest::Body {
    let all = Bytes::from(data);
    let pieces: Vec<Bytes> = (0..all.len())
        .step_by(PIECE)
        .map(|i| all.slice(i..(i + PIECE).min(all.len())))
        .collect();
    let stream = futures_util::stream::iter(pieces.into_iter().map(move |b| {
        prog.add(b.len() as u64);
        Ok::<Bytes, std::io::Error>(b)
    }));
    reqwest::Body::wrap_stream(stream)
}

/// A request body streamed from a whole file, reporting progress.
pub async fn body_from_file(path: &str, prog: Arc<Progress>) -> Res<reqwest::Body> {
    let f = tokio::fs::File::open(path).await.ctx("Open clip")?;
    let stream = tokio_util::io::ReaderStream::with_capacity(f, PIECE).map(move |r| {
        if let Ok(b) = &r {
            prog.add(b.len() as u64);
        }
        r
    });
    Ok(reqwest::Body::wrap_stream(stream))
}

pub async fn read_chunk(path: &str, offset: u64, len: u64) -> Res<Vec<u8>> {
    let mut f = tokio::fs::File::open(path).await.ctx("Open clip")?;
    f.seek(std::io::SeekFrom::Start(offset)).await.ctx("Read clip")?;
    let mut buf = vec![0u8; len as usize];
    f.read_exact(&mut buf).await.ctx("Read clip")?;
    Ok(buf)
}

pub fn mime_for(path: &str) -> &'static str {
    let p = path.to_lowercase();
    if p.ends_with(".mov") {
        "video/quicktime"
    } else if p.ends_with(".webm") {
        "video/webm"
    } else {
        "video/mp4"
    }
}

/// Turns a failed API response into a readable message.
pub async fn api_error(who: &str, resp: reqwest::Response) -> String {
    let status = resp.status();
    let text = resp.text().await.unwrap_or_default();
    let detail = serde_json::from_str::<serde_json::Value>(&text)
        .ok()
        .and_then(|v| {
            let e = &v["error"];
            e["message"]
                .as_str()
                .or_else(|| e["error_user_msg"].as_str())
                .or_else(|| v["error_description"].as_str())
                .or_else(|| e.as_str())
                .map(|s| s.to_string())
        })
        .unwrap_or_else(|| text.chars().take(300).collect());
    format!("{who} answered {}: {}", status.as_u16(), detail)
}

pub fn stem(name: &str) -> String {
    std::path::Path::new(name)
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| name.to_string())
}

pub fn fmt_time(ms: i64, german: bool) -> String {
    let fmt = if german { "%d.%m., %H:%M" } else { "%a %d %b, %H:%M" };
    chrono::DateTime::from_timestamp_millis(ms)
        .map(|d| d.with_timezone(&chrono::Local).format(fmt).to_string())
        .unwrap_or_default()
}

pub fn expires_at(expires_in_secs: i64) -> i64 {
    now_ms() + expires_in_secs * 1000
}
