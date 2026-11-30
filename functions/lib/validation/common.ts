import { notFound, validationError } from '../http/errors.ts';
import { DEFAULT_LIMIT, DEFAULT_PAGE, MAX_LIMIT } from '../constants.ts';

export type PaginationInput = { page: number; limit: number };

export function isUuid(value: unknown): value is string {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}

export function parseIdParam(id: string | null | undefined): string {
  if (!isUuid(id)) throw notFound();
  return id;
}

function parseInteger(
  raw: string | undefined,
  fallback: number,
  field: string,
  min: number,
  max: number,
  messages: { number: string; integer: string; min: string; max: string },
): number {
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw validationError({ [field]: messages.number }, '请检查表单');
  if (!Number.isInteger(value)) throw validationError({ [field]: messages.integer }, '请检查表单');
  if (value < min) throw validationError({ [field]: messages.min }, '请检查表单');
  if (value > max) throw validationError({ [field]: messages.max }, '请检查表单');
  return value;
}

export function parsePagination(query: Record<string, string>): PaginationInput {
  const page = parseInteger(query.page, DEFAULT_PAGE, 'page', 1, 1_000_000, {
    number: '页码必须是数字',
    integer: '页码必须是整数',
    min: '页码至少为 1',
    max: '页码超出范围',
  });
  const limit = parseInteger(query.limit, DEFAULT_LIMIT, 'limit', 1, MAX_LIMIT, {
    number: '每页条数必须是数字',
    integer: '每页条数必须是整数',
    min: '每页条数至少为 1',
    max: `每页最多 ${MAX_LIMIT} 条`,
  });
  return { page, limit };
}
