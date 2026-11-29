/**
 * 文件职责：公开私人藏馆分享页接口（GET /api/museums/{username}）。
 */

import { AppError, ERROR_CODES } from '@/lib/http/errors';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { getPublicMuseumByUsername } from '@/lib/services/museum-service';

export const dynamic = 'force-dynamic';

export const GET = withRoute(async (_req, ctx) => {
  const params = await ctx.params;
  const username = typeof params.username === 'string' ? decodeURIComponent(params.username).trim() : '';
  if (!username) {
    throw new AppError(404, ERROR_CODES.MUSEUM_PRIVATE, '这座藏馆尚未公开');
  }
  const payload = await getPublicMuseumByUsername(username);
  return jsonOk(payload);
});
