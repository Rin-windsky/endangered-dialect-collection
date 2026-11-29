/**
 * 文件职责：管理端下架接口（POST /api/admin/collections/{id}/unpublish）。
 */

import { requireReviewer } from '@/lib/auth/guards';
import { readJson } from '@/lib/http/request';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { unpublishAdminCollection } from '@/lib/services/admin-service';
import { adminUnpublishSchema } from '@/lib/validation/admin';
import { parseIdParam } from '@/lib/validation/common';

export const dynamic = 'force-dynamic';

/**
 * 处理 POST /api/admin/collections/{id}/unpublish 请求。
 * 输入：路径参数 id 与包含 reason（2-200 字）的请求体。
 * 输出：200 { id, status: 'withdrawn' }。
 * 业务规则：仅管理员可调用，仅已发布内容可下架，同时删除公开媒体并记录日志。
 */
export const POST = withRoute(async (req, ctx) => {
  const admin = await requireReviewer(req);
  const params = await ctx.params;
  const itemId = parseIdParam(params.id);
  const body = await readJson(req);
  const { reason } = adminUnpublishSchema.parse(body);
  const result = await unpublishAdminCollection(admin, itemId, reason);
  return jsonOk(result);
});