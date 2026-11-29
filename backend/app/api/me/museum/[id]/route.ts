/**
 * 文件职责：私人藏馆单条收藏状态查询、收入与移出接口（GET/POST/DELETE /api/me/museum/{id}）。
 */

import { requireUser } from '@/lib/auth/guards';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import {
  addItemToMyMuseum,
  isItemInMyMuseum,
  removeItemFromMyMuseum,
} from '@/lib/services/museum-service';
import { parseIdParam } from '@/lib/validation/common';

export const dynamic = 'force-dynamic';

export const GET = withRoute(async (req, ctx) => {
  const user = await requireUser(req);
  const params = await ctx.params;
  const itemId = parseIdParam(params.id);
  const result = await isItemInMyMuseum(user.id, itemId);
  return jsonOk(result);
});

export const POST = withRoute(async (req, ctx) => {
  const user = await requireUser(req);
  const params = await ctx.params;
  const itemId = parseIdParam(params.id);
  const result = await addItemToMyMuseum(user.id, itemId);
  return jsonOk(result);
});

export const DELETE = withRoute(async (req, ctx) => {
  const user = await requireUser(req);
  const params = await ctx.params;
  const itemId = parseIdParam(params.id);
  const result = await removeItemFromMyMuseum(user.id, itemId);
  return jsonOk(result);
});
