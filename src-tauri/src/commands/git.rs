use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Serialize, Deserialize)]
pub struct GitStatusResult {
    pub is_repo: bool,
    pub branch: String,
    pub staged: Vec<GitFileStatus>,
    pub unstaged: Vec<GitFileStatus>,
    pub conflicted: Vec<GitFileStatus>,
    pub untracked: Vec<String>,
    pub ahead: u32,
    pub behind: u32,
    pub has_remote: bool,
    pub current_remote_url: String,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GitFileStatus {
    pub path: String,
    pub status: String,
}

fn open_repo(folder_path: &str) -> Result<git2::Repository, String> {
    git2::Repository::open(folder_path).map_err(|e| format!("Not a git repository: {}", e))
}

#[tauri::command]
pub fn git_check(folder_path: String) -> Result<bool, String> {
    Ok(Path::new(&folder_path).join(".git").exists())
}

#[tauri::command]
pub fn git_init(folder_path: String) -> Result<bool, String> {
    git2::Repository::init(&folder_path).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn git_status(folder_path: String) -> Result<GitStatusResult, String> {
    let repo = open_repo(&folder_path)?;

    // Branch name (unborn HEAD でも取得できる)
    let branch = repo
        .find_reference("HEAD")
        .ok()
        .and_then(|r| r.symbolic_target().map(ToOwned::to_owned))
        .map(|target| {
            target
                .strip_prefix("refs/heads/")
                .map(ToOwned::to_owned)
                .unwrap_or(target)
        })
        .unwrap_or_else(|| "unknown".to_string());

    // Status
    let mut status_opts = git2::StatusOptions::new();
    status_opts.include_untracked(true);
    status_opts.recurse_untracked_dirs(true);
    let statuses = repo
        .statuses(Some(&mut status_opts))
        .map_err(|e| e.to_string())?;

    let mut staged = Vec::new();
    let mut unstaged = Vec::new();
    let mut untracked = Vec::new();
    let mut conflicted = Vec::new();

    for entry in statuses.iter() {
        let path_str = entry
            .path()
            .unwrap_or_default()
            .to_string();
        let s = entry.status();

        if s.contains(git2::Status::CONFLICTED) {
            conflicted.push(GitFileStatus {
                path: path_str,
                status: "C".to_string(),
            });
            continue;
        }

        // Index (staged) status
        let index_status = if s.contains(git2::Status::INDEX_NEW) {
            Some("A")
        } else if s.contains(git2::Status::INDEX_MODIFIED) {
            Some("M")
        } else if s.contains(git2::Status::INDEX_DELETED) {
            Some("D")
        } else if s.contains(git2::Status::INDEX_RENAMED) {
            Some("R")
        } else if s.contains(git2::Status::INDEX_TYPECHANGE) {
            Some("T")
        } else {
            None
        };

        if let Some(status_char) = index_status {
            staged.push(GitFileStatus {
                path: path_str.clone(),
                status: status_char.to_string(),
            });
        }

        // Worktree (unstaged) status
        let worktree_status = if s.contains(git2::Status::WT_MODIFIED) {
            Some("M")
        } else if s.contains(git2::Status::WT_DELETED) {
            Some("D")
        } else if s.contains(git2::Status::WT_RENAMED) {
            Some("R")
        } else if s.contains(git2::Status::WT_TYPECHANGE) {
            Some("T")
        } else {
            None
        };

        if let Some(status_char) = worktree_status {
            unstaged.push(GitFileStatus {
                path: path_str.clone(),
                status: status_char.to_string(),
            });
        }

        if s.contains(git2::Status::WT_NEW) {
            untracked.push(path_str);
        }
    }

    // Ahead/behind
    let (ahead, behind) = if let Ok(head) = repo.head() {
        if let Some(oid) = head.target() {
            if let Ok(branch) = repo.find_branch(
                head.shorthand().unwrap_or("main"),
                git2::BranchType::Local,
            ) {
                if let Ok(upstream) = branch.upstream() {
                    if let Some(upstream_oid) = upstream.get().target() {
                        let (a, b) =
                            repo.graph_ahead_behind(oid, upstream_oid).unwrap_or((0, 0));
                        (a as u32, b as u32)
                    } else {
                        (0, 0)
                    }
                } else {
                    (0, 0)
                }
            } else {
                (0, 0)
            }
        } else {
            (0, 0)
        }
    } else {
        (0, 0)
    };

    // Remote
    let mut has_remote = false;
    let mut current_remote_url = String::new();
    if let Ok(remotes) = repo.remotes() {
        for remote_name in remotes.iter() {
            if remote_name == Some("origin") {
                has_remote = true;
                if let Ok(remote) = repo.find_remote("origin") {
                    current_remote_url = remote.url().unwrap_or("").to_string();
                }
                break;
            }
        }
    }

    Ok(GitStatusResult {
        is_repo: true,
        branch,
        staged,
        unstaged,
        conflicted,
        untracked,
        ahead,
        behind,
        has_remote,
        current_remote_url,
    })
}

#[tauri::command]
pub fn git_add(folder_path: String, files: Vec<String>) -> Result<bool, String> {
    let repo = open_repo(&folder_path)?;
    let mut index = repo.index().map_err(|e| e.to_string())?;
    let paths: Vec<&Path> = files.iter().map(|f| Path::new(f.as_str())).collect();
    index
        .add_all(paths, git2::IndexAddOption::DEFAULT, None)
        .map_err(|e| e.to_string())?;
    index.write().map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn git_unstage(folder_path: String, files: Vec<String>) -> Result<bool, String> {
    let repo = open_repo(&folder_path)?;
    let mut index = repo.index().map_err(|e| e.to_string())?;

    for file in &files {
        index
            .remove(Path::new(file), 0)
            .map_err(|e| e.to_string())?;
    }

    index.write().map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn git_commit(folder_path: String, message: String) -> Result<bool, String> {
    let repo = open_repo(&folder_path)?;
    let mut index = repo.index().map_err(|e| e.to_string())?;
    index.write().map_err(|e| e.to_string())?;
    let oid = index.write_tree().map_err(|e| e.to_string())?;
    let tree = repo.find_tree(oid).map_err(|e| e.to_string())?;

    let head = repo.head().ok();
    let parent = head
        .and_then(|h| h.target())
        .and_then(|oid| repo.find_commit(oid).ok());

    let sig = repo.signature().map_err(|e| e.to_string())?;

    let parents: Vec<&git2::Commit> = match &parent {
        Some(p) => vec![p],
        None => vec![],
    };

    repo.commit(Some("HEAD"), &sig, &sig, &message, &tree, &parents)
        .map_err(|e| e.to_string())?;

    Ok(true)
}

#[tauri::command]
pub fn git_push(folder_path: String) -> Result<serde_json::Value, String> {
    let repo = open_repo(&folder_path)?;

    // Check if origin remote exists
    let has_origin = repo.find_remote("origin").is_ok();
    if !has_origin {
        return Ok(serde_json::json!({ "error": "no_remote" }));
    }

    // Get current branch
    let branch = repo
        .head()
        .ok()
        .and_then(|h| h.shorthand().map(|s| s.to_string()))
        .unwrap_or_else(|| "main".to_string());

    // Push using git2 remote
    let mut remote = repo.find_remote("origin").map_err(|e| e.to_string())?;

    let mut push_opts = git2::PushOptions::new();
    let mut callbacks = git2::RemoteCallbacks::new();
    callbacks.push_update_reference(|refname, status| {
        if let Some(err) = status {
            eprintln!("Push update reference error for {}: {}", refname, err);
        }
        Ok(())
    });
    push_opts.remote_callbacks(callbacks);

    remote
        .push(
            &[format!("refs/heads/{}", branch)],
            Some(&mut push_opts),
        )
        .map_err(|e| format!("Push failed: {}", e))?;

    Ok(serde_json::json!(true))
}

#[tauri::command]
pub fn git_pull(folder_path: String) -> Result<bool, String> {
    let repo = open_repo(&folder_path)?;

    // Get current branch name
    let branch_name = repo
        .head()
        .ok()
        .and_then(|h| h.shorthand().map(|s| s.to_string()))
        .unwrap_or_else(|| "main".to_string());

    // Fetch first
    let mut remote = repo.find_remote("origin").map_err(|e| e.to_string())?;
    let mut fetch_opts = git2::FetchOptions::new();
    let mut callbacks = git2::RemoteCallbacks::new();
    callbacks.push_update_reference(|refname, status| {
        if let Some(err) = status {
            eprintln!("Fetch update reference error for {}: {}", refname, err);
        }
        Ok(())
    });
    fetch_opts.remote_callbacks(callbacks);

    remote
        .fetch(&[&branch_name], Some(&mut fetch_opts), None)
        .map_err(|e| format!("Fetch failed: {}", e))?;

    // Merge (fast-forward only)
    let fetch_head = repo
        .refname_to_id(&format!("refs/remotes/origin/{}", branch_name))
        .map_err(|e| format!("Cannot find origin/{}: {}", branch_name, e))?;

    let annotated_commit = repo
        .find_annotated_commit(fetch_head)
        .map_err(|e| e.to_string())?;

    let analysis = repo
        .merge_analysis(&[&annotated_commit])
        .map_err(|e| e.to_string())?;

    if analysis.0.contains(git2::MergeAnalysis::ANALYSIS_FASTFORWARD) {
        let mut head = repo.head().map_err(|e| e.to_string())?;
        head.set_target(fetch_head, "pull: fast-forward")
            .map_err(|e| e.to_string())?;
        repo.checkout_head(Some(git2::build::CheckoutBuilder::default().force()))
            .map_err(|e| e.to_string())?;
    } else if analysis.0.contains(git2::MergeAnalysis::ANALYSIS_UP_TO_DATE) {
        // Already up to date
    } else {
        return Err("Merge conflict detected. Manual merge required.".to_string());
    }

    Ok(true)
}

#[tauri::command]
pub fn git_add_remote(folder_path: String, url: String) -> Result<bool, String> {
    let repo = open_repo(&folder_path)?;
    repo.remote("origin", &url)
        .map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
pub fn git_diff(
    folder_path: String,
    file: String,
    staged: Option<bool>,
) -> Result<String, String> {
    let repo = open_repo(&folder_path)?;

    let diff = if staged.unwrap_or(false) {
        // Staged diff: compare index to HEAD
        let head = repo.head().map_err(|e| e.to_string())?;
        let tree = head.peel_to_tree().map_err(|e| e.to_string())?;
        let mut index = repo.index().map_err(|e| e.to_string())?;
        let index_tree = index.write_tree().map_err(|e| e.to_string())?;
        let index_tree_obj = repo.find_tree(index_tree).map_err(|e| e.to_string())?;

        let mut diff_opts = git2::DiffOptions::new();
        diff_opts.pathspec(&file);

        repo.diff_tree_to_tree(Some(&tree), Some(&index_tree_obj), Some(&mut diff_opts))
            .map_err(|e| e.to_string())?
    } else {
        // Unstaged diff: compare working directory to index
        let mut index = repo.index().map_err(|e| e.to_string())?;
        let index_tree = index.write_tree().map_err(|e| e.to_string())?;
        let index_tree_obj = repo.find_tree(index_tree).map_err(|e| e.to_string())?;

        let mut diff_opts = git2::DiffOptions::new();
        diff_opts.pathspec(&file);

        repo.diff_tree_to_workdir(Some(&index_tree_obj), Some(&mut diff_opts))
            .map_err(|e| e.to_string())?
    };

    let mut diff_text = String::new();
    diff.print(git2::DiffFormat::Patch, |_delta, _hunk, line| {
        if let Ok(s) = std::str::from_utf8(line.content()) {
            diff_text.push_str(s);
        }
        true
    })
    .map_err(|e| e.to_string())?;

    Ok(diff_text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn branch_name_is_detected_on_unborn_head() {
        let dir = tempfile::tempdir().unwrap();
        let repo = git2::Repository::init(dir.path()).unwrap();
        repo.set_head("refs/heads/main").unwrap();

        let result = git_status(dir.path().to_str().unwrap().to_string()).unwrap();
        assert_eq!(result.branch, "main");
    }

    #[test]
    fn branch_name_is_detected_on_normal_branch() {
        let dir = tempfile::tempdir().unwrap();
        let repo = git2::Repository::init(dir.path()).unwrap();
        repo.set_head("refs/heads/main").unwrap();

        let blobs = dir.path().join("hello.txt");
        std::fs::write(&blobs, "hi").unwrap();
        let mut index = repo.index().unwrap();
        index.add_path(std::path::Path::new("hello.txt")).unwrap();
        index.write().unwrap();
        let tree_id = index.write_tree().unwrap();
        let tree = repo.find_tree(tree_id).unwrap();
        let sig = repo.signature().unwrap();
        repo.commit(Some("HEAD"), &sig, &sig, "initial", &tree, &[])
            .unwrap();

        let result = git_status(dir.path().to_str().unwrap().to_string()).unwrap();
        assert_eq!(result.branch, "main");
    }
}
