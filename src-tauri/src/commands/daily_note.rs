use crate::commands::file::NoteFile;
use std::fs;
use std::path::PathBuf;

#[tauri::command]
pub fn list_daily_notes(folder_path: String) -> Result<Vec<String>, String> {
    let daily_dir = PathBuf::from(&folder_path).join("daily");
    let entries = match fs::read_dir(&daily_dir) {
        Ok(e) => e,
        Err(_) => return Ok(vec![]),
    };

    let mut dates: Vec<String> = entries
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().to_string();
            if name.ends_with(".md") && name.len() == 13 {
                // YYYY-MM-DD.md = 13 chars
                Some(name.strip_suffix(".md")?.to_string())
            } else {
                None
            }
        })
        .collect();

    dates.sort();
    Ok(dates)
}

#[tauri::command]
pub fn create_daily_note_for_date(
    folder_path: String,
    date_str: String,
) -> Result<NoteFile, String> {
    let daily_dir = PathBuf::from(&folder_path).join("daily");
    fs::create_dir_all(&daily_dir).map_err(|e| e.to_string())?;

    let file_path = daily_dir.join(format!("{}.md", date_str));
    if !file_path.exists() {
        fs::write(&file_path, format!("# {}\n\n", date_str)).map_err(|e| e.to_string())?;
    }

    Ok(NoteFile {
        name: date_str,
        path: file_path.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub fn create_daily_note(folder_path: String) -> Result<NoteFile, String> {
    let today = chrono::Local::now();
    let date_str = today.format("%Y-%m-%d").to_string();
    create_daily_note_for_date(folder_path, date_str)
}
