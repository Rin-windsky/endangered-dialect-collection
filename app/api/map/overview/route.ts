/**
 * 文件职责：方言地图首屏总览接口（GET /api/map/overview）。
 */

import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { getMapOverview } from '@/lib/services/public-service';

export const dynamic = 'force-dynamic';

/**
 * 处理 GET /api/map/overview 请求。
 * 输入：无。
 * 输出：200 MapOverview（省级统计 + 省内方言谱 + 合计）。
 * 业务规则：与 /api/map/regions 同口径，仅 published + public，不返回任何坐标。
 */
export const GET = withRoute(async () => {
  const overview = await getMapOverview();
  return jsonOk(overview);
});