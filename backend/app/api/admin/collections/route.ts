/**
 * 文件职责：管理端内容库列表接口（GET /api/admin/collections）。
 */

import { requireReviewer } from '@/lib/auth/guards';
import { searchParamsToObject } from '@/lib/http/request';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { listAdminCollections } from '@/lib/services/admin-service';
import { adminCollectionsQuerySchema } from '@/lib/validation/admin';

export const dynamic = 'force-dynamic';

/**
 * 处理 GET /api/admin/collections 请求。
 * 输入：q、status、type、languageId、regionId、featured、sort、page、limit。
 * 输出：200 { items, total, page, limit }。
 * 业务规则：仅审核员（管理员）可访问，支持全部状态检索。
 */
export const GET = withRoute(async (req) => {
  await requireReviewer(req);
  const rawQuery = searchParamsToObject(req);
  const query = adminCollectionsQuerySchema.parse(rawQuery);
  const result = await listAdminCollections(query);
  return jsonOk(result);
});