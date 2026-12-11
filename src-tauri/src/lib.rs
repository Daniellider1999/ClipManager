mod commands;
mod creds;
mod instagram;
mod net;
mod oauth;
mod queue;
mod secrets;
mod state;
mod tiktok;
mod types;
mod youtube;

use std::sync::Arc;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WindowEvent};

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .setup(|app| {
            let st = Arc::new(state::AppState::load(app.handle())?);
            app.manage(st.clone());
            queue::start(st);

            let open = MenuItem::with_id(app, "open", "Open ClipManager", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit ClipManager", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &quit])?;
            TrayIconBuilder::with_id("main")
                .icon(app.default_window_icon().cloned().expect("app icon"))
                .tooltip("ClipManager")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, ev| match ev.id.as_ref() {
                    "open" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, ev| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
                        show_main(tray.app_handle());
                    }
                })
                .build(app)?;

            if !std::env::args().any(|a| a == "--minimized") {
                show_main(app.handle());
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let st = window.state::<Arc<state::AppState>>();
                if st.close_to_tray() {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_store,
            commands::save_settings,
            commands::add_clips,
            commands::scan_folder,
            commands::remove_clip,
            commands::update_clip_meta,
            commands::set_clip_stage,
            commands::connect_account,
            commands::builtin_creds,
            commands::cancel_sign_in,
            commands::disconnect_account,
            commands::account_overview,
            commands::tiktok_creator_info,
            commands::create_jobs,
            commands::cancel_job,
            commands::retry_job,
            commands::post_now,
            commands::remove_job,
            commands::clear_finished,
        ])
        .run(tauri::generate_context!())
        .expect("error while running ClipManager");
}
