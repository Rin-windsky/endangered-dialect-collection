// 数据库固定窗口登录限流。计数跨实例持久化，通过带谓词的 CAS 更新避免并发覆盖。
import { AppError, ERROR_CODES, rateLimited } from '../http/errors.ts';
import { getDatabaseClient } from '../db/client.ts';

const LOGIN_MAX_ATTEMPTS = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_CAS_ATTEMPTS = 24;

function rows(result: any): any[] {
  if (!result) throw new Error('database_error');
  if (result.error) throw new Error(result.error.code || 'database_error');
  return Array.isArray(result.data) ? result.data : [];
}

const iso = (ms: number) => new Date(ms).toISOString();

async function readBucket(db: any, key: string): Promise<any[]> {
  return rows(await db.from('auth_limiter').select('key,window_started_at,attempt_count').eq('key', key).limit(1));
}

export type LimitDecision = { allowed: true } | { allowed: false; retryAfterMs: number };

export async function consumeLoginAttempt(
  usernameKey: string,
  now = Date.now(),
): Promise<LimitDecision> {
  const db = getDatabaseClient();
  const key = `login:${usernameKey}`;

  for (let attempt = 0; attempt < MAX_CAS_ATTEMPTS; attempt += 1) {
    const found = await readBucket(db, key);

    if (found.length === 0) {
      const inserted = rows(
        await db.from('auth_limiter')
          .insertIfAbsent({ key, window_started_at: iso(now), attempt_count: 1 }, { onConflict: 'key' })
          .select('key'),
      );
      if (inserted.length === 1) return { allowed: true };
      continue;
    }

    const row = found[0];
    const startedAt = Date.parse(row.window_started_at);
    const count = row.attempt_count;
    if (typeof row.window_started_at !== 'string' || !Number.isSafeInteger(count) || count < 0) {
      throw new AppError(503, ERROR_CODES.INTERNAL_ERROR, '登录服务暂时不可用，请稍后再试');
    }

    if (!Number.isFinite(startedAt) || now - startedAt >= LOGIN_WINDOW_MS) {
      const reset = rows(
        await db.from('auth_limiter')
          .update({ window_started_at: iso(now), attempt_count: 1 })
          .eq('key', key).eq('window_started_at', row.window_started_at).select('key'),
      );
      if (reset.length === 1) return { allowed: true };
      continue;
    }

    if (count >= LOGIN_MAX_ATTEMPTS) {
      return { allowed: false, retryAfterMs: Math.max(0, startedAt + LOGIN_WINDOW_MS - now) };
    }

    const incremented = rows(
      await db.from('auth_limiter')
        .update({ attempt_count: count + 1 })
        .eq('key', key).eq('window_started_at', row.window_started_at).eq('attempt_count', count)
        .select('key'),
    );
    if (incremented.length === 1) return { allowed: true };
  }

  throw new AppError(503, ERROR_CODES.INTERNAL_ERROR, '登录服务繁忙，请稍后再试');
}

export function rateLimitMessage(retryAfterMs: number): string {
  const minutes = Math.max(1, Math.ceil(retryAfterMs / 60_000));
  return `登录尝试过于频繁，请 ${minutes} 分钟后再试`;
}

export { rateLimited };
