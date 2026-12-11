fn main() {
    for v in ["CM_GOOGLE_CLIENT_ID", "CM_GOOGLE_CLIENT_SECRET", "CM_TIKTOK_CLIENT_KEY", "CM_TIKTOK_CLIENT_SECRET", "CM_IG_APP_ID", "CM_IG_APP_SECRET"] {
        println!("cargo:rerun-if-env-changed={v}");
    }
    tauri_build::build()
}
