/**
 * 文件职责：定义管理端接口的 Zod 请求校验 Schema（内容库筛选、精选/下架、用户与字典管理）。
 */

import { z } from 'zod';
import { CONTENT_TYPES, ITEM_STATUSES, ROLES } from '@/lib/constants';
import { paginationFields } from './common';
import { registerSchema } from './auth';

const nameSchema = z
  .string({ error: '方言名称不能为空' })
  .trim()
  .min(1, '方言名称不能为空')
  .max(20, '方言名称最多 20 个字');

const sortOrderSchema = z.coerce
  .number({ error: '排序值必须是数字' })
  .int('排序值必须是整数')
  .min(0, '排序值不能小于 0')
  .max(999, '排序值不能大于 999');

export const adminCollectionsQuerySchema = z.object({
  q: z.string().trim().max(50, '搜索关键词最多 50 个字').optional(),
  status: z
    .enum([...ITEM_STATUSES, 'all'], { error: '状态筛选参数无效' })
    .default('all'),
  type: z.enum(CONTENT_TYPES, { error: '内容类型参数无效' }).optional(),
  languageId: z.string().trim().min(1).max(64).optional(),
  regionId: z.string().trim().min(1).max(64).optional(),
  featured: z
    .enum(['true', 'false'], { error: '精选筛选参数无效' })
    .transform((value) => value === 'true')
    .optional(),
  sort: z
    .enum(['updated', 'created', 'oldest'], { error: '排序参数无效' })
    .default('updated'),
  ...paginationFields,
});

export const adminUnpublishSchema = z.object({
  reason: z
    .string({ error: '下架原因不能为空' })
    .trim()
    .min(2, '下架原因至少 2 个字')
    .max(200, '下架原因最多 200 个字'),
});

export const adminFeaturedSchema = z.object({
  featured: z.boolean({ error: '精选状态必须是布尔值' }),
});

export const adminCreateUserSchema = registerSchema.extend({
  role: z.enum(ROLES, { error: '角色参数无效' }).default('contributor'),
});

export const adminUpdateRoleSchema = z.object({
  role: z.enum(ROLES, { error: '角色参数无效' }),
});

export const adminResetPasswordSchema = z.object({
  password: z
    .string({ error: '密码不能为空' })
    .min(8, '密码至少 8 位')
    .max(72, '密码最多 72 位'),
});

export const adminCreateLanguageSchema = z.object({
  name: nameSchema,
  sortOrder: sortOrderSchema.optional(),
});

export const adminUpdateLanguageSchema = z
  .object({
    name: nameSchema.optional(),
    sortOrder: sortOrderSchema.optional(),
  })
  .refine((value) => value.name !== undefined || value.sortOrder !== undefined, {
    message: '至少提供一个待更新字段',
  });

export type AdminCollectionsQueryInput = z.infer<typeof adminCollectionsQuerySchema>;
export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;
export type AdminCreateLanguageInput = z.infer<typeof adminCreateLanguageSchema>;
export type AdminUpdateLanguageInput = z.infer<typeof adminUpdateLanguageSchema>;