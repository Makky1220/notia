export const FOLDER_STORAGE_KEY = 'note-app-folder';

export function getStoredFolder(): string {
  return localStorage.getItem(FOLDER_STORAGE_KEY) ?? '';
}

export function saveFolder(path: string): void {
  localStorage.setItem(FOLDER_STORAGE_KEY, path);
}

export function clearStoredFolder(): void {
  localStorage.removeItem(FOLDER_STORAGE_KEY);
}
