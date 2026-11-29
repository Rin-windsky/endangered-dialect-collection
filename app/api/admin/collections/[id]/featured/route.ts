/**
 * 文件职责：管理端精选状态切换接口（PATCH /api/admin/collections/{id}/featured）。
 */

import { requireReviewer } from '@/lib/auth/guards';
import { readJson } from '@/lib/http/request';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { setAdminFeatured } from '@/lib/services/admin-service';
import { adminFeaturedSchema } from '@/lib/validation/admin';
import { parseIdParam } from '@/lib/validation/common';

export const dynamic = 'force-dynamic';

/**
 * 处理 PATCH /api/admin/collections/{id}/featured 请求。
 * 输入：路径参数 id 与 { featured } 请求体。
 * 输出：200 { id, featured }。
 * 业务规则：仅管理员可调用，仅已发布内容可设为精选。
 */
export const PATCH = withRoute(async (req, ctx) => {
  await requireReviewer(req);
  const params = await ctx.params;
  const itemId = parseIdParam(params.id);
  const body = await readJson(req);
  const { featured } = adminFeaturedSchema.parse(body);
  const result = await setAdminFeatured(itemId, featured);
  return jsonOk(result);
});