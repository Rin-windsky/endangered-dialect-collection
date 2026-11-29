/**
 * 文件职责：管理端方言字典更新与删除接口（PATCH/DELETE /api/admin/languages/{id}）。
 */

import { requireReviewer } from '@/lib/auth/guards';
import { readJson } from '@/lib/http/request';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { deleteAdminLanguage, updateAdminLanguage } from '@/lib/services/admin-service';
import { adminUpdateLanguageSchema } from '@/lib/validation/admin';
import { parseIdParam } from '@/lib/validation/common';

export const dynamic = 'force-dynamic';

/**
 * 处理 PATCH /api/admin/languages/{id} 请求。
 * 输入：路径参数 id 与 name/sortOrder 补丁。
 * 输出：200 更新后的字典项。
 * 业务规则：仅管理员可调用，名称不可与其他方言重复。
 */
export const PATCH = withRoute(async (req, ctx) => {
  await requireReviewer(req);
  const params = await ctx.params;
  const languageId = parseIdParam(params.id);
  const body = await readJson(req);
  const input = adminUpdateLanguageSchema.parse(body);
  const language = await updateAdminLanguage(languageId, input);
  return jsonOk(language);
});

/**
 * 处理 DELETE /api/admin/languages/{id} 请求。
 * 输入：路径参数 id。
 * 输出：200 { id }。
 * 业务规则：仍被收藏品引用时返回 409，禁止删除。
 */
export const DELETE = withRoute(async (req, ctx) => {
  await requireReviewer(req);
  const params = await ctx.params;
  const languageId = parseIdParam(params.id);
  const result = await deleteAdminLanguage(languageId);
  return jsonOk(result);
});