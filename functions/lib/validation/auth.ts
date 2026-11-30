import { validationError } from '../http/errors.ts';

export type RegisterInput = {
  username: string;
  password: string;
  displayName?: string;
};

export type LoginInput = {
  username: string;
  password: string;
};

function asRecord(body: unknown): Record<string, unknown> {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError(undefined, '请检查表单');
  }
  return body as Record<string, unknown>;
}

function field(message: string, key: string): never {
  throw validationError({ [key]: message }, '请检查表单');
}

export function parseRegisterInput(body: unknown): RegisterInput {
  const input = asRecord(body);

  if (typeof input.username !== 'string') field('用户名不能为空', 'username');
  const username = (input.username as string).trim();
  if (username.length < 3) field('用户名至少 3 个字符', 'username');
  if (username.length > 20) field('用户名最多 20 个字符', 'username');
  if (!/^[a-zA-Z0-9_]+$/.test(username)) field('用户名只能包含字母、数字和下划线', 'username');

  if (typeof input.password !== 'string') field('密码不能为空', 'password');
  const password = input.password as string;
  if (password.length < 8) field('密码至少 8 位', 'password');
  if (password.length > 72) field('密码最多 72 位', 'password');

  let displayName: string | undefined;
  if (input.displayName !== undefined && input.displayName !== null) {
    if (typeof input.displayName !== 'string') field('昵称格式不正确', 'displayName');
    const trimmed = (input.displayName as string).trim();
    if (trimmed !== '') {
      if (trimmed.length > 30) field('昵称最多 30 个字', 'displayName');
      displayName = trimmed;
    }
  }

  return { username: username.toLowerCase(), password, displayName };
}

export function parseLoginInput(body: unknown): LoginInput {
  const input = asRecord(body);

  if (typeof input.username !== 'string') field('用户名不能为空', 'username');
  const username = (input.username as string).trim();
  if (username.length < 1) field('用户名不能为空', 'username');
  if (username.length > 20) field('用户名格式不正确', 'username');

  if (typeof input.password !== 'string') field('密码不能为空', 'password');
  const password = input.password as string;
  if (password.length < 1) field('密码不能为空', 'password');
  if (password.length > 72) field('密码过长', 'password');

  return { username: username.toLowerCase(), password };
}
