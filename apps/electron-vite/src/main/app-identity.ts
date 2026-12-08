import { is } from '@electron-toolkit/utils';
import { app } from 'electron';
import { join } from 'node:path';

import { migrateLegacyUserData } from './user-data-migration';

export const APP_NAME = 'Notia';

/** Keep development data separate from a packaged install's data. */
const DEV_USER_DATA_DIR = `${APP_NAME} (Dev)`;

/** Legacy development data was stored under the scoped package name. */
const LEGACY_DEV_DIRS = [['@note-app', 'desktop']] as const;

/** Legacy packaged app names, newest first. */
const LEGACY_PACKAGED_DIRS = [
  'note-app',
  'note-app-desktop',
  'md-note-desktop',
] as const;

/**
 * Set the application identity before anything asks Electron for userData.
 *
 * In development Electron derives userData from the scoped package name
 * (`@notia/desktop`), which leaks the package name into the OS and makes the
 * data location unstable. This normalizes the name and migrates the previous
 * SQLite database exactly once.
 */
export function configureAppIdentity(): void {
  app.setName(APP_NAME);

  const appData = app.getPath('appData');
  if (is.dev) {
    app.setPath('userData', join(appData, DEV_USER_DATA_DIR));
  }

  const userDataDir = app.getPath('userData');
  const legacyDirs = is.dev
    ? LEGACY_DEV_DIRS.map((parts) => join(appData, ...parts))
    : LEGACY_PACKAGED_DIRS.map((name) => join(appData, name));

  migrateLegacyUserData({ userDataDir, legacyDirs });
}
