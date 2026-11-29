/**
 * 文件职责：管理端总览接口（GET /api/admin/overview）。
 */

import { requireReviewer } from '@/lib/auth/guards';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { getAdminOverview } from '@/lib/services/admin-service';

export const dynamic = 'force-dynamic';

/**
 * 处理 GET /api/admin/overview 请求。
 * 输入：无。
 * 输出：200 AdminOverview。
 * 业务规则：仅审核员（管理员）可访问。
 */
export const GET = withRoute(async (req) => {
  await requireReviewer(req);
  const overview = await getAdminOverview();
  return jsonOk(overview);
});