import { CONTENT_TYPES, ITEM_STATUSES, ROLES } from '../constants.ts';
import { validationError } from '../http/errors.ts';
import type { ContentType, ItemStatus, Role } from '../types.ts';
import { parsePagination, type PaginationInput } from './common.ts';
import { parseRegisterInput, type RegisterInput } from './auth.ts';

export type AdminCollectionsQueryInput = PaginationInput & {
  q?: string;
  status: ItemStatus | 'all';
  type?: ContentType;
  languageId?: string;
  regionId?: string;
  featured?: boolean;
  sort: 'updated' | 'created' | 'oldest';
};

export type AdminCreateUserInput = RegisterInput & { role: Role };
export type AdminCreateLanguageInput = { name: string; sortOrder?: number };
export type AdminUpdateLanguageInput = { name?: string; sortOrder?: number };

function field(message: string, key: string): never {
  throw validationError({ [key]: message }, '请检查表单');
}

export function parseAdminCollectionsQuery(
  query: Record<string, string>,
): AdminCollectionsQueryInput {
  const q = query.q !== undefined ? query.q.trim() : undefined;
  if (q !== undefined && q.length > 50) field('搜索关键词最多 50 个字', 'q');

  const statusRaw = query.status === undefined || query.status === '' ? 'all' : query.status;
  if (statusRaw !== 'all' && !(ITEM_STATUSES as readonly string[]).includes(statusRaw)) {
    field('状态筛选参数无效', 'status');
  }

  let type: ContentType | undefined;
  if (query.type !== undefined && query.type !== '') {
    if (!(CONTENT_TYPES as readonly string[]).includes(query.type)) field('内容类型参数无效', 'type');
    type = query.type as ContentType;
  }

  let languageId: string | undefined;
  if (query.languageId !== undefined && query.languageId !== '') {
    const trimmed = query.languageId.trim();
    if (trimmed.length < 1 || trimmed.length > 64) field('方言筛选参数无效', 'languageId');
    languageId = trimmed;
  }

  let regionId: string | undefined;
  if (query.regionId !== undefined && query.regionId !== '') {
    const trimmed = query.regionId.trim();
    if (trimmed.length < 1 || trimmed.length > 64) field('地区筛选参数无效', 'regionId');
    regionId = trimmed;
  }

  let featured: boolean | undefined;
  if (query.featured !== undefined && query.featured !== '') {
    if (query.featured !== 'true' && query.featured !== 'false') {
      field('精选筛选参数无效', 'featured');
    }
    featured = query.featured === 'true';
  }

  const sortRaw = query.sort === undefined || query.sort === '' ? 'updated' : query.sort;
  if (sortRaw !== 'updated' && sortRaw !== 'created' && sortRaw !== 'oldest') {
    field('排序参数无效', 'sort');
  }

  return {
    q,
    status: statusRaw as ItemStatus | 'all',
    type,
    languageId,
    regionId,
    featured,
    sort: sortRaw,
    ...parsePagination(query),
  };
}

export function parseAdminUnpublishInput(body: any): { reason: string } {
  if (typeof body?.reason !== 'string') field('下架原因不能为空', 'reason');
  const reason = (body.reason as string).trim();
  if (reason.length < 2) field('下架原因至少 2 个字', 'reason');
  if (reason.length > 200) field('下架原因最多 200 个字', 'reason');
  return { reason };
}

export function parseAdminFeaturedInput(body: any): { featured: boolean } {
  if (typeof body?.featured !== 'boolean') field('精选状态必须是布尔值', 'featured');
  return { featured: body.featured };
}

export function parseAdminCreateUserInput(body: unknown): AdminCreateUserInput {
  const parsed = parseRegisterInput(body);
  const raw = body as Record<string, unknown>;
  const roleRaw = raw.role === undefined ? 'contributor' : raw.role;
  if (!(ROLES as readonly string[]).includes(roleRaw as string)) field('角色参数无效', 'role');
  return { ...parsed, role: roleRaw as Role };
}

export function parseAdminUpdateRoleInput(body: any): { role: Role } {
  if (!(ROLES as readonly string[]).includes(body?.role)) field('角色参数无效', 'role');
  return { role: body.role as Role };
}

export function parseAdminResetPasswordInput(body: any): { password: string } {
  if (typeof body?.password !== 'string') field('密码不能为空', 'password');
  const password = body.password as string;
  if (password.length < 8) field('密码至少 8 位', 'password');
  if (password.length > 72) field('密码最多 72 位', 'password');
  return { password };
}

function parseLanguageName(value: unknown): string {
  if (typeof value !== 'string') field('方言名称不能为空', 'name');
  const name = (value as string).trim();
  if (name === '') field('方言名称不能为空', 'name');
  if (name.length > 20) field('方言名称最多 20 个字', 'name');
  return name;
}

function parseSortOrder(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) field('排序值必须是数字', 'sortOrder');
  if (!Number.isInteger(value)) field('排序值必须是整数', 'sortOrder');
  if ((value as number) < 0) field('排序值不能小于 0', 'sortOrder');
  if ((value as number) > 999) field('排序值不能大于 999', 'sortOrder');
  return value as number;
}

export function parseAdminCreateLanguageInput(body: any): AdminCreateLanguageInput {
  const result: AdminCreateLanguageInput = { name: parseLanguageName(body?.name) };
  if (body?.sortOrder !== undefined) result.sortOrder = parseSortOrder(body.sortOrder);
  return result;
}

export function parseAdminUpdateLanguageInput(body: any): AdminUpdateLanguageInput {
  const result: AdminUpdateLanguageInput = {};
  if (body?.name !== undefined) result.name = parseLanguageName(body.name);
  if (body?.sortOrder !== undefined) result.sortOrder = parseSortOrder(body.sortOrder);
  if (result.name === undefined && result.sortOrder === undefined) {
    throw validationError(undefined, '至少提供一个待更新字段');
  }
  return result;
}
