// 用户注册与登录。会话本身由 session.ts 签发，限流由数据库固定窗口实现。
import { hashPassword, verifyPassword } from '../auth/password.ts';
import { consumeLoginAttempt, rateLimitMessage } from '../auth/rate-limit.ts';
import { getDb } from '../db/client.ts';
import {
  AppError,
  ERROR_CODES,
  invalidCredentials,
  usernameTaken,
} from '../http/errors.ts';
import type { User } from '../types.ts';
import type { LoginInput, RegisterInput } from '../validation/auth.ts';

function toUser(profile: {
  id: string;
  username: string;
  displayName: string;
  role: 'contributor' | 'reviewer';
}): User {
  return {
    id: profile.id,
    username: profile.username,
    displayName: profile.displayName,
    role: profile.role,
  };
}

export async function registerUser(input: RegisterInput): Promise<User> {
  const db = await getDb();
  const existing = await db.profiles.findByUsername(input.username);
  if (existing) {
    throw usernameTaken();
  }

  const passwordHash = await hashPassword(input.password);
  const displayName = input.displayName ?? input.username;

  // 首个真实注册账号成为审核员；预置的 seed_archive 是 contributor，不影响此判定。
  const profiles = await db.profiles.listAll();
  const role = profiles.some((profile) => profile.role === 'reviewer') ? 'contributor' : 'reviewer';

  const profile = await db.profiles.insert({
    username: input.username,
    passwordHash,
    displayName,
    role,
  });

  return toUser(profile);
}

export async function loginUser(input: LoginInput, clientIp: string): Promise<User> {
  const decision = await consumeLoginAttempt(`${clientIp}:${input.username}`);
  if (!decision.allowed) {
    throw new AppError(429, ERROR_CODES.RATE_LIMITED, rateLimitMessage(decision.retryAfterMs));
  }

  const db = await getDb();
  const profile = await db.profiles.findByUsername(input.username);
  if (!profile) {
    throw invalidCredentials();
  }

  const matched = await verifyPassword(input.password, profile.passwordHash);
  if (!matched) {
    throw invalidCredentials();
  }

  return toUser(profile);
}
