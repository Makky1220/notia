use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

const SETTINGS_VERSION: u32 = 1;
const SETTINGS_DIR_NAME: &str = "note-app";
const SETTINGS_FILE_NAME: &str = "settings.json";
const SETTINGS_BACKUP_SUFFIX: &str = ".bak";
const MIN_FONT_SIZE: u32 = 6;
const MAX_FONT_SIZE: u32 = 120;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FontSettings {
    pub ui: String,
    pub editor: String,
    pub size: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppSettings {
    pub version: u32,
    pub notes_folder: String,
    pub theme_id: String,
    pub disabled_plugins: Vec<String>,
    pub font_settings: FontSettings,
    pub vim_mode: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            version: SETTINGS_VERSION,
            notes_folder: String::new(),
            theme_id: "default-dark".to_string(),
            disabled_plugins: vec![],
            font_settings: FontSettings {
                ui: "system-ui".to_string(),
                editor: "SF Mono".to_string(),
                size: 14,
            },
            vim_mode: false,
        }
    }
}

fn resolve_config_base_dir() -> PathBuf {
    if let Ok(xdg) = std::env::var("XDG_CONFIG_HOME") {
        PathBuf::from(xdg)
    } else {
        dirs::home_dir()
            .unwrap_or_else(|| PathBuf::from("."))
            .join(".config")
    }
}

fn resolve_settings_path() -> PathBuf {
    resolve_config_base_dir()
        .join(SETTINGS_DIR_NAME)
        .join(SETTINGS_FILE_NAME)
}

fn sanitize_font_name(value: &str, fallback: &str) -> String {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        fallback.to_string()
    } else {
        trimmed.to_string()
    }
}

fn sanitize_size(value: i64) -> u32 {
    if value < MIN_FONT_SIZE as i64 {
        MIN_FONT_SIZE
    } else if value > MAX_FONT_SIZE as i64 {
        MAX_FONT_SIZE
    } else {
        value as u32
    }
}

#[derive(Deserialize)]
struct RawFontSettings {
    ui: Option<String>,
    editor: Option<String>,
    size: Option<serde_json::Value>,
}

#[derive(Deserialize)]
struct RawSettings {
    notes_folder: Option<String>,
    theme_id: Option<String>,
    disabled_plugins: Option<Vec<String>>,
    font_settings: Option<RawFontSettings>,
    vim_mode: Option<bool>,
}

fn merge_settings(raw: &RawSettings, current: &AppSettings) -> AppSettings {
    let font = raw.font_settings.as_ref();
    AppSettings {
        version: SETTINGS_VERSION,
        notes_folder: raw
            .notes_folder
            .clone()
            .unwrap_or_else(|| current.notes_folder.clone()),
        theme_id: raw
            .theme_id
            .clone()
            .unwrap_or_else(|| current.theme_id.clone()),
        disabled_plugins: raw
            .disabled_plugins
            .clone()
            .unwrap_or_else(|| current.disabled_plugins.clone()),
        font_settings: FontSettings {
            ui: font
                .and_then(|f| f.ui.as_deref())
                .map(|v| sanitize_font_name(v, &current.font_settings.ui))
                .unwrap_or_else(|| current.font_settings.ui.clone()),
            editor: font
                .and_then(|f| f.editor.as_deref())
                .map(|v| sanitize_font_name(v, &current.font_settings.editor))
                .unwrap_or_else(|| current.font_settings.editor.clone()),
            size: font
                .and_then(|f| f.size.as_ref())
                .and_then(|v| v.as_i64())
                .map(sanitize_size)
                .unwrap_or(current.font_settings.size),
        },
        vim_mode: raw.vim_mode.unwrap_or(current.vim_mode),
    }
}

fn recover_corrupt_file(file_path: &PathBuf) {
    let backup = PathBuf::from(format!(
        "{}{}",
        file_path.to_string_lossy(),
        SETTINGS_BACKUP_SUFFIX
    ));
    let _ = fs::rename(file_path, backup);
}

pub fn load_settings() -> Result<Option<AppSettings>, String> {
    let file_path = resolve_settings_path();
    let content = match fs::read_to_string(&file_path) {
        Ok(c) => c,
        Err(_) => return Ok(None),
    };

    match serde_json::from_str::<RawSettings>(&content) {
        Ok(raw) => {
            let current = AppSettings::default();
            Ok(Some(merge_settings(&raw, &current)))
        }
        Err(_) => {
            recover_corrupt_file(&file_path);
            Ok(None)
        }
    }
}

pub fn save_settings(settings: &AppSettings) -> Result<(), String> {
    let file_path = resolve_settings_path();
    if let Some(parent) = file_path.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let json = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    let temp_path = PathBuf::from(format!("{}.tmp", file_path.to_string_lossy()));
    fs::write(&temp_path, format!("{}\n", json)).map_err(|e| e.to_string())?;
    fs::rename(&temp_path, &file_path).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn read_settings() -> Result<Option<AppSettings>, String> {
    load_settings()
}

#[tauri::command]
pub fn update_settings(partial: serde_json::Value) -> Result<AppSettings, String> {
    let current = load_settings()?.unwrap_or_default();
    let raw: RawSettings =
        serde_json::from_value(partial).map_err(|e| e.to_string())?;
    let next = merge_settings(&raw, &current);
    save_settings(&next)?;
    Ok(next)
}
