mod commands;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            // File operations
            commands::file::select_folder,
            commands::file::read_note,
            commands::file::create_note,
            commands::file::save_note,
            commands::file::delete_note,
            commands::file::rename_note,
            commands::file::read_directory_tree,
            commands::file::create_folder,
            commands::file::delete_folder,
            commands::file::rename_folder,
            // Daily notes
            commands::daily_note::list_daily_notes,
            commands::daily_note::create_daily_note_for_date,
            commands::daily_note::create_daily_note,
            // Settings
            commands::settings::read_settings,
            commands::settings::update_settings,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
