import { ITEM_STATUSES } from '../constants.ts';
import { validationError } from '../http/errors.ts';
import type { ItemStatus } from '../types.ts';
import { parsePagination, type PaginationInput } from './common.ts';

export type ReviewListQueryInput = PaginationInput & {
  status: ItemStatus | 'all';
  sort: 'oldest' | 'newest';
};

export type ReturnInput = { reason: string };

function field(message: string, key: string): never {
  throw validationError({ [key]: message }, '请检查表单');
}

export function parseReviewListQuery(query: Record<string, string>): ReviewListQueryInput {
  const statusRaw = query.status === undefined || query.status === '' ? 'pending' : query.status;
  if (statusRaw !== 'all' && !(ITEM_STATUSES as readonly string[]).includes(statusRaw)) {
    field('状态筛选参数无效', 'status');
  }
  const sortRaw = query.sort === undefined || query.sort === '' ? 'oldest' : query.sort;
  if (sortRaw !== 'oldest' && sortRaw !== 'newest') field('排序参数无效', 'sort');
  return {
    status: statusRaw as ItemStatus | 'all',
    sort: sortRaw,
    ...parsePagination(query),
  };
}

export function parseReturnInput(body: any): ReturnInput {
  if (typeof body?.reason !== 'string') field('退回原因不能为空', 'reason');
  const reason = (body.reason as string).trim();
  if (reason.length < 5) field('退回原因至少 5 个字', 'reason');
  if (reason.length > 500) field('退回原因最多 500 个字', 'reason');
  return { reason };
}
