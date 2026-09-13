import { describe, expect, it } from 'vitest';

import { isInvalidLocalStateError, isSyncConfigComplete } from '../client';

describe('isSyncConfigComplete', () => {
  it('requires a URL, a non-empty token and the libsql:// scheme', () => {
    expect(isSyncConfigComplete(null)).toBe(false);
    expect(
      isSyncConfigComplete({ tursoDatabaseUrl: '', tursoAuthToken: 't' }),
    ).toBe(false);
    expect(
      isSyncConfigComplete({
        tursoDatabaseUrl: 'libsql://x.turso.io',
        tursoAuthToken: '',
      }),
    ).toBe(false);
    expect(
      isSyncConfigComplete({
        tursoDatabaseUrl: 'libsql://x.turso.io',
        tursoAuthToken: '   ',
      }),
    ).toBe(false);
    expect(
      isSyncConfigComplete({
        tursoDatabaseUrl: 'https://x',
        tursoAuthToken: 't',
      }),
    ).toBe(false);
    expect(
      isSyncConfigComplete({
        tursoDatabaseUrl: 'libsql://x.turso.io',
        tursoAuthToken: 't',
      }),
    ).toBe(true);
    expect(
      isSyncConfigComplete({
        tursoDatabaseUrl: '  libsql://x.turso.io  ',
        tursoAuthToken: ' t ',
      }),
    ).toBe(true);
  });
});

describe('isInvalidLocalStateError', () => {
  it('matches corrupted embedded replica state errors', () => {
    expect(
      isInvalidLocalStateError(
        new Error(
          'Sync(InvalidLocalState("db file exists but metadata file does not"))',
        ),
      ),
    ).toBe(true);
    expect(
      isInvalidLocalStateError(
        new Error('db file exists but metadata file does not'),
      ),
    ).toBe(true);
  });

  it('rejects auth and network errors', () => {
    expect(
      isInvalidLocalStateError(
        new Error('Sync(PullDb(401, "Unauthorized: empty JWT token"))'),
      ),
    ).toBe(false);
    expect(isInvalidLocalStateError(new Error('fetch failed'))).toBe(false);
  });
});
