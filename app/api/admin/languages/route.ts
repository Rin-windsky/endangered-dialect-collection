/**
 * 文件职责：管理端方言字典列表与创建接口（GET/POST /api/admin/languages）。
 */

import { requireReviewer } from '@/lib/auth/guards';
import { readJson } from '@/lib/http/request';
import { jsonOk } from '@/lib/http/response';
import { withRoute } from '@/lib/http/route';
import { createAdminLanguage, listAdminLanguages } from '@/lib/services/admin-service';
import { adminCreateLanguageSchema } from '@/lib/validation/admin';

export const dynamic = 'force-dynamic';

/**
 * 处理 GET /api/admin/languages 请求。
 * 输入：无。
 * 输出：200 AdminLanguageListItem[]（含引用数量）。
 * 业务规则：仅管理员可访问。
 */
export const GET = withRoute(async (req) => {
  await requireReviewer(req);
  const languages = await listAdminLanguages();
  return jsonOk(languages);
});

/**
 * 处理 POST /api/admin/languages 请求。
 * 输入：name 与可选 sortOrder。
 * 输出：201 新建字典项。
 * 业务规则：名称不可重复，排序值缺省追加到末尾。
 */
export const POST = withRoute(async (req) => {
  await requireReviewer(req);
  const body = await readJson(req);
  const input = adminCreateLanguageSchema.parse(body);
  const language = await createAdminLanguage(input);
  return jsonOk(language, 201);
});