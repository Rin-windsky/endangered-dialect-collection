/**
 * 文件职责：管理端用户列表与创建接口（GET/POST /api/admin/users）。
 */

import { requireReviewer } from '@/lib/auth/guards';
import { readJson } from '@/lib/http/request';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { createAdminUser, listAdminUsers } from '@/lib/services/admin-service';
import { adminCreateUserSchema } from '@/lib/validation/admin';

export const dynamic = 'force-dynamic';

/**
 * 处理 GET /api/admin/users 请求。
 * 输入：无。
 * 输出：200 AdminUserListItem[]。
 * 业务规则：仅管理员可访问，不返回密码哈希。
 */
export const GET = withRoute(async (req) => {
  await requireReviewer(req);
  const users = await listAdminUsers();
  return jsonOk(users);
});

/**
 * 处理 POST /api/admin/users 请求。
 * 输入：username、password、displayName（可选）、role（contributor/reviewer）。
 * 输出：201 新建用户管理端视图。
 * 业务规则：仅管理员可创建账号，用户名唯一。
 */
export const POST = withRoute(async (req) => {
  await requireReviewer(req);
  const body = await readJson(req);
  const input = adminCreateUserSchema.parse(body);
  const user = await createAdminUser(input);
  return jsonOk(user, 201);
});