/**
 * Electron wiring for the `note-asset:` protocol.
 *
 * `registerAssetScheme` must run at module load time, before
 * `app.whenReady()`. `installAssetProtocol` registers the handler after ready
 * and serves vault images through `readAsset`, which enforces the vault
 * boundary. Any failure is reported as 404 — the protocol never throws into
 * Electron.
 */

import { protocol } from 'electron';

import { assetRelPathFromUrl, readAsset } from './vault/assets';

export const ASSET_SCHEME = 'note-asset';

/** Privileged scheme registration; call before `app.whenReady()`. */
export function registerAssetScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: ASSET_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
      },
    },
  ]);
}

/** Serve `note-asset://vault/<path>` from the current vault. */
export function installAssetProtocol(getRoot: () => string | null): void {
  protocol.handle(ASSET_SCHEME, async (request) => {
    const root = getRoot();
    const relPath = assetRelPathFromUrl(request.url);
    if (root === null || relPath === null) return notFound();

    try {
      const { data, mime } = await readAsset(root, relPath);
      return new Response(new Uint8Array(data), {
        status: 200,
        headers: {
          'content-type': mime,
          'cache-control': 'no-cache',
        },
      });
    } catch {
      return notFound();
    }
  });
}

function notFound(): Response {
  return new Response(null, { status: 404 });
}
