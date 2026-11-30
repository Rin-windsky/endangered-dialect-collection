// 应用自持的数据库会话：Cookie 存不透明令牌，数据库只保存 SHA-256 摘要。
import { getDb, getDatabaseClient } from '../db/client.ts';
import { authRequired, forbidden } from '../http/errors.ts';
import type { User } from '../types.ts';

export const SESSION_COOKIE_NAME = 'xy_session';
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

function rows(result: any): any[] {
  if (!result) throw new Error('database_error');
  if (result.error) throw new Error(result.error.code || 'database_error');
  return Array.isArray(result.data) ? result.data : [];
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index <= 0) continue;
    const key = part.slice(0, index).trim();
    if (key !== name) continue;
    const value = part.slice(index + 1).trim();
    return value === '' ? null : value;
  }
  return null;
}

export function readSessionToken(request: Request): string | null {
  return readCookie(request, SESSION_COOKIE_NAME);
}

export async function createSession(userId: string): Promise<string> {
  const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const sessionId = await sha256Hex(token);
  const now = Date.now();
  const inserted = rows(
    await getDatabaseClient().from('sessions').insert({
      id: sessionId,
      user_id: userId,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + SESSION_MAX_AGE_SECONDS * 1000).toISOString(),
      revoked_at: null,
    }).select('id'),
  );
  if (!inserted.length) throw new Error('database_error');
  return token;
}

export async function revokeSession(request: Request): Promise<void> {
  const token = readSessionToken(request);
  if (!token) return;
  const sessionId = await sha256Hex(token);
  const now = new Date().toISOString();
  await getDatabaseClient()
    .from('sessions')
    .update({ revoked_at: now })
    .eq('id', sessionId)
    .select('id');
}

export async function getSessionUser(request: Request): Promise<User | null> {
  const token = readSessionToken(request);
  if (!token) return null;

  const sessionId = await sha256Hex(token);
  const found = rows(
    await getDatabaseClient()
      .from('sessions')
      .select('user_id,expires_at,revoked_at')
      .eq('id', sessionId)
      .limit(1),
  );
  if (!found.length) return null;

  const session = found[0];
  if (session.revoked_at) return null;
  const expiresAt = Date.parse(session.expires_at);
  if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) return null;

  const db = await getDb();
  const profile = await db.profiles.findById(session.user_id);
  if (!profile) return null;

  return {
    id: profile.id,
    username: profile.username,
    displayName: profile.displayName,
    role: profile.role,
  };
}

export async function requireUser(request: Request): Promise<User> {
  const user = await getSessionUser(request);
  if (!user) throw authRequired();
  return user;
}

export async function requireContributor(request: Request): Promise<User> {
  const user = await requireUser(request);
  if (user.role !== 'contributor') throw forbidden('仅投稿者可执行该操作');
  return user;
}

export async function requireReviewer(request: Request): Promise<User> {
  const user = await requireUser(request);
  if (user.role !== 'reviewer') throw forbidden('仅审核员可执行该操作');
  return user;
}

export function sessionCookie(token: string): string {
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE_SECONDS}; Secure`;
}

export function clearedSessionCookie(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Secure`;
}
