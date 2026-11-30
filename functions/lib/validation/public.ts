import { CONTENT_TYPES, ITEM_STATUSES } from '../constants.ts';
import { validationError } from '../http/errors.ts';
import type { ContentType, ItemStatus } from '../types.ts';
import { isUuid, parsePagination, type PaginationInput } from './common.ts';

export type CollectionsQueryInput = PaginationInput & {
  q?: string;
  type?: ContentType;
  languageId?: string;
  regionId?: string;
  sort: 'latest' | 'featured';
};

export type ScopeQueryInput = { scope: 'public' | 'all' };

export type MySubmissionsQueryInput = PaginationInput & {
  status: ItemStatus | 'all';
};

function field(message: string, key: string): never {
  throw validationError({ [key]: message }, '请检查表单');
}

export function parseScopeQuery(query: Record<string, string>): ScopeQueryInput {
  const raw = query.scope;
  if (raw === undefined || raw === '') return { scope: 'public' };
  if (raw !== 'public' && raw !== 'all') field('scope 参数必须为 public 或 all', 'scope');
  return { scope: raw };
}

export function parseCollectionsQuery(query: Record<string, string>): CollectionsQueryInput {
  const q = typeof query.q === 'string' && query.q.trim() !== '' ? query.q.trim() : undefined;
  if (q !== undefined && q.length > 50) field('搜索关键字最多 50 个字', 'q');

  let type: ContentType | undefined;
  if (query.type !== undefined && query.type !== '') {
    if (!(CONTENT_TYPES as readonly string[]).includes(query.type)) field('内容类型参数无效', 'type');
    type = query.type as ContentType;
  }

  let languageId: string | undefined;
  if (query.languageId !== undefined && query.languageId !== '') {
    if (!isUuid(query.languageId)) field('方言 ID 格式无效', 'languageId');
    languageId = query.languageId;
  }

  let regionId: string | undefined;
  if (query.regionId !== undefined && query.regionId !== '') {
    if (!isUuid(query.regionId)) field('地区 ID 格式无效', 'regionId');
    regionId = query.regionId;
  }

  const sortRaw = query.sort === undefined || query.sort === '' ? 'latest' : query.sort;
  if (sortRaw !== 'latest' && sortRaw !== 'featured') field('排序参数无效', 'sort');

  return { q, type, languageId, regionId, sort: sortRaw, ...parsePagination(query) };
}

export function parseMySubmissionsQuery(query: Record<string, string>): MySubmissionsQueryInput {
  const raw = query.status === undefined || query.status === '' ? 'all' : query.status;
  if (raw !== 'all' && !(ITEM_STATUSES as readonly string[]).includes(raw)) {
    field('状态筛选参数无效', 'status');
  }
  return { status: raw as ItemStatus | 'all', ...parsePagination(query) };
}
