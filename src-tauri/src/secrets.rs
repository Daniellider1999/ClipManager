//! Sign-in tokens live in Windows Credential Manager, never in state.json.
use crate::state::{ErrCtx, Platform, Res};

const SERVICE: &str = "ClipManager";

fn entry(p: Platform, kind: &str) -> Res<keyring::Entry> {
    keyring::Entry::new(SERVICE, &format!("{}-{}", p.key(), kind)).ctx("Credential store")
}

pub fn set(p: Platform, kind: &str, value: &str) -> Res<()> {
    entry(p, kind)?.set_password(value).ctx("Save sign-in")
}

pub fn get(p: Platform, kind: &str) -> Option<String> {
    entry(p, kind).ok()?.get_password().ok()
}

pub fn clear(p: Platform) {
    for kind in ["access", "refresh"] {
        if let Ok(e) = entry(p, kind) {
            let _ = e.delete_credential();
        }
    }
}
