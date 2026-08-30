use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

const EXCLUDED_DIRS: &[&str] = &[".git", "node_modules", ".vscode", ".DS_Store"];

#[derive(Debug, Serialize, Deserialize)]
pub struct TreeNode {
    pub name: String,
    pub path: String,
    #[serde(rename = "type")]
    pub node_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub children: Option<Vec<TreeNode>>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct NoteFile {
    pub name: String,
    pub path: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SelectFolderResult {
    pub folder_path: String,
    pub files: Vec<NoteFile>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct ImportedImage {
    pub name: String,
    pub path: String,
}

const IMAGE_EXTENSIONS: &[&str] = &[
    "png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "avif", "tiff",
];

fn is_image_file(file_name: &str) -> bool {
    let Some(ext) = file_name.rsplit_once('.').map(|(_, e)| e) else {
        return false;
    };
    IMAGE_EXTENSIONS.contains(&ext.to_lowercase().as_str())
}

fn read_directory_tree_recursive(dir_path: &str) -> Result<Vec<TreeNode>, String> {
    let entries = fs::read_dir(dir_path).map_err(|e| e.to_string())?;
    let mut items: Vec<TreeNode> = Vec::new();

    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().to_string();
        if EXCLUDED_DIRS.contains(&name.as_str()) {
            continue;
        }

        let full_path = entry.path().to_string_lossy().to_string();

        if entry.file_type().map_err(|e| e.to_string())?.is_dir() {
            let children = read_directory_tree_recursive(&full_path)?;
            items.push(TreeNode {
                name,
                path: full_path,
                node_type: "folder".to_string(),
                children: Some(children),
            });
        } else if name.ends_with(".md") {
            let display_name = name.strip_suffix(".md").unwrap_or(&name).to_string();
            items.push(TreeNode {
                name: display_name,
                path: full_path,
                node_type: "file".to_string(),
                children: None,
            });
        } else if is_image_file(&name) {
            items.push(TreeNode {
                name,
                path: full_path,
                node_type: "image".to_string(),
                children: None,
            });
        }
    }

    items.sort_by(|a, b| {
        if a.node_type != b.node_type {
            return if a.node_type == "folder" {
                std::cmp::Ordering::Less
            } else {
                std::cmp::Ordering::Greater
            };
        }
        a.name.cmp(&b.name)
    });

    Ok(items)
}

#[tauri::command]
pub fn select_folder() -> Result<SelectFolderResult, String> {
    // Use rfd (rusty file dialog) for native folder picker
    let file_dialog = rfd::FileDialog::new();
    let folder_path = file_dialog.pick_folder().ok_or("No folder selected")?;

    let folder_str = folder_path.to_string_lossy().to_string();
    let entries = fs::read_dir(&folder_path).map_err(|e| e.to_string())?;

    let markdown_files: Vec<NoteFile> = entries
        .flatten()
        .filter(|e| {
            e.file_name()
                .to_string_lossy()
                .ends_with(".md")
        })
        .map(|e| {
            let file_name = e.file_name().to_string_lossy().to_string();
            let display_name = file_name.strip_suffix(".md").unwrap_or(&file_name).to_string();
            NoteFile {
                name: display_name,
                path: e.path().to_string_lossy().to_string(),
            }
        })
        .collect();

    Ok(SelectFolderResult {
        folder_path: folder_str,
        files: markdown_files,
    })
}

#[tauri::command]
pub fn read_note(file_path: String) -> Result<String, String> {
    fs::read_to_string(&file_path).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_note(folder_path: String, title: String) -> Result<NoteFile, String> {
    let file_path = PathBuf::from(&folder_path).join(format!("{}.md", title));
    fs::write(&file_path, "").map_err(|e| e.to_string())?;
    Ok(NoteFile {
        name: title,
        path: file_path.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub fn save_note(file_path: String, content: String) -> Result<bool, String> {
    fs::write(&file_path, content).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn delete_note(file_path: String) -> Result<bool, String> {
    fs::remove_file(&file_path).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn rename_note(old_path: String, new_path: String) -> Result<NoteFile, String> {
    fs::rename(&old_path, &new_path).map_err(|e| e.to_string())?;
    let file_name = PathBuf::from(&new_path)
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .to_string();
    let display_name = file_name.strip_suffix(".md").unwrap_or(&file_name).to_string();
    Ok(NoteFile {
        name: display_name,
        path: new_path,
    })
}

static UNIQUE_SUFFIX_COUNTER: AtomicU64 = AtomicU64::new(0);

fn unique_file_name(dest_dir: &Path, file_name: &str) -> String {
    if !dest_dir.join(file_name).exists() {
        return file_name.to_string();
    }
    let path = PathBuf::from(file_name);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("image")
        .to_string();
    let ext = path
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{e}"))
        .unwrap_or_default();
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let seq = UNIQUE_SUFFIX_COUNTER.fetch_add(1, Ordering::Relaxed);
    format!("{stem}-{millis}-{seq}{ext}")
}

#[tauri::command]
pub fn import_image(source_path: String, dest_dir: String) -> Result<ImportedImage, String> {
    let src = PathBuf::from(&source_path);
    let ext = src
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_lowercase())
        .ok_or("Dropped file has no extension")?;
    if !IMAGE_EXTENSIONS.contains(&ext.as_str()) {
        return Err(format!("Unsupported file type: .{ext}"));
    }
    if !src.is_file() {
        return Err("Dropped item is not a file".to_string());
    }

    let dest = PathBuf::from(&dest_dir);
    fs::create_dir_all(&dest).map_err(|e| e.to_string())?;

    let file_name = src
        .file_name()
        .and_then(|n| n.to_str())
        .ok_or("Invalid file name")?
        .to_string();
    let existing_path = dest.join(&file_name);
    if existing_path.is_file() {
        return Ok(ImportedImage {
            name: file_name,
            path: existing_path.to_string_lossy().to_string(),
        });
    }
    let name = unique_file_name(&dest, &file_name);
    let dest_path = dest.join(&name);
    fs::copy(&src, &dest_path).map_err(|e| e.to_string())?;

    Ok(ImportedImage {
        name,
        path: dest_path.to_string_lossy().to_string(),
    })
}

#[tauri::command]
pub fn read_directory_tree(dir_path: String) -> Result<Vec<TreeNode>, String> {
    read_directory_tree_recursive(&dir_path)
}

#[tauri::command]
pub fn create_folder(parent_path: String, folder_name: String) -> Result<TreeNode, String> {
    let folder_path = PathBuf::from(&parent_path).join(&folder_name);
    fs::create_dir_all(&folder_path).map_err(|e| e.to_string())?;
    Ok(TreeNode {
        name: folder_name,
        path: folder_path.to_string_lossy().to_string(),
        node_type: "folder".to_string(),
        children: Some(vec![]),
    })
}

#[tauri::command]
pub fn delete_folder(folder_path: String) -> Result<bool, String> {
    fs::remove_dir_all(&folder_path).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn rename_folder(old_path: String, new_name: String) -> Result<TreeNode, String> {
    let old = PathBuf::from(&old_path);
    let parent = old.parent().ok_or("Cannot get parent directory")?;
    let new_path = parent.join(&new_name);
    fs::rename(&old_path, &new_path).map_err(|e| e.to_string())?;
    Ok(TreeNode {
        name: new_name,
        path: new_path.to_string_lossy().to_string(),
        node_type: "folder".to_string(),
        children: Some(vec![]),
    })
}

#[tauri::command]
pub fn resize_window(
    app: tauri::AppHandle,
    width: f64,
    height: f64,
) -> Result<(), String> {
    use tauri::Manager;
    let window = app
        .get_webview_window("main")
        .ok_or("Main window not found")?;
    window
        .set_size(tauri::LogicalSize::new(width, height))
        .map_err(|e| e.to_string())?;
    window.center().map_err(|e| e.to_string())?;
    Ok(())
}
