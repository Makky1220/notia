import { Hono } from 'hono';

import type { Auth } from './auth';
import { createAuth } from './auth';
import type { TursoDb } from './db';
import { createDb } from './db';
import type { Env } from './env';
import { ensureSchema } from './schema';
import { createSyncRouter, type SyncBindings } from './sync';

type AppBindings = SyncBindings;
type App = Hono<AppBindings>;

// Worker は isolate 単位で env が安定するため、auth/db を単純にキャッシュする。
let dbCache: TursoDb | undefined;
let authCache: Auth | undefined;
let schemaReady: Promise<void> | undefined;

function getDb(env: Env): TursoDb {
  dbCache ??= createDb(env);
  return dbCache;
}

function getAuth(env: Env): Auth {
  authCache ??= createAuth(env, getDb(env).kysely);
  return authCache;
}

function ensureReady(env: Env): Promise<void> {
  schemaReady ??= ensureSchema(getDb(env).client).catch((error) => {
    schemaReady = undefined;
    throw error;
  });
  return schemaReady;
}

const app: App = new Hono<AppBindings>();

app.use('*', async (c, next) => {
  await ensureReady(c.env);
  c.set('db', getDb(c.env));
  c.set('auth', getAuth(c.env));
  await next();
});

// sign-in ページは廃止（認証は Electron アプリ内フォーム）。CORS ミドルウェアも不要
// （main プロセスからのリクエストはブラウザの CORS 制約を受けない）。

app.all('/api/auth/*', (c) => c.var.auth.handler(c.req.raw));

app.route('/api/sync', createSyncRouter());

app.get('/health', (c) => c.json({ ok: true, name: 'note-app-backend' }));

export default app;
