/**
 * 文件职责：管理端调整账号角色接口（PATCH /api/admin/users/{id}/role）。
 */

import { requireReviewer } from '@/lib/auth/guards';
import { readJson } from '@/lib/http/request';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { updateAdminUserRole } from '@/lib/services/admin-service';
import { adminUpdateRoleSchema } from '@/lib/validation/admin';
import { parseIdParam } from '@/lib/validation/common';

export const dynamic = 'force-dynamic';

/**
 * 处理 PATCH /api/admin/users/{id}/role 请求。
 * 输入：路径参数 id 与 { role } 请求体。
 * 输出：200 更新后的用户管理端视图。
 * 业务规则：仅管理员可调用，不允许修改自己或降级最后一位管理员。
 */
export const PATCH = withRoute(async (req, ctx) => {
  const admin = await requireReviewer(req);
  const params = await ctx.params;
  const targetId = parseIdParam(params.id);
  const body = await readJson(req);
  const { role } = adminUpdateRoleSchema.parse(body);
  const user = await updateAdminUserRole(admin, targetId, role);
  return jsonOk(user);
});