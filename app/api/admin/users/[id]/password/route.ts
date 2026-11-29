/**
 * 文件职责：管理端重设账号密码接口（POST /api/admin/users/{id}/password）。
 */

import { requireReviewer } from '@/lib/auth/guards';
import { readJson } from '@/lib/http/request';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { resetAdminUserPassword } from '@/lib/services/admin-service';
import { adminResetPasswordSchema } from '@/lib/validation/admin';
import { parseIdParam } from '@/lib/validation/common';

export const dynamic = 'force-dynamic';

/**
 * 处理 POST /api/admin/users/{id}/password 请求。
 * 输入：路径参数 id 与 { password }（8-72 位）请求体。
 * 输出：200 { id }。
 * 业务规则：仅管理员可调用，密码以 bcrypt 哈希保存。
 */
export const POST = withRoute(async (req, ctx) => {
  await requireReviewer(req);
  const params = await ctx.params;
  const targetId = parseIdParam(params.id);
  const body = await readJson(req);
  const { password } = adminResetPasswordSchema.parse(body);
  const result = await resetAdminUserPassword(targetId, password);
  return jsonOk(result);
});