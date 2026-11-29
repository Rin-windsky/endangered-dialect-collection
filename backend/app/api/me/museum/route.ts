/**
 * 文件职责：私人藏馆查询与公开状态切换接口（GET/PATCH /api/me/museum）。
 */

import { z } from 'zod';
import { requireUser } from '@/lib/auth/guards';
import { readJson } from '@/lib/http/request';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { getMyMuseum, updateMyMuseumVisibility } from '@/lib/services/museum-service';

export const dynamic = 'force-dynamic';

const updateMuseumSchema = z.object({
  isPublic: z.boolean({ message: '请检查藏馆公开状态' }),
});

export const GET = withRoute(async (req) => {
  const user = await requireUser(req);
  const payload = await getMyMuseum(user.id);
  return jsonOk(payload);
});

export const PATCH = withRoute(async (req) => {
  const user = await requireUser(req);
  const body = await readJson(req);
  const { isPublic } = updateMuseumSchema.parse(body);
  const result = await updateMyMuseumVisibility(user.id, isPublic);
  return jsonOk(result);
});
