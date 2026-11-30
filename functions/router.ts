// 将原 Next.js Route Handlers 映射为单一 Function 路由，保留响应结构与业务语义。
import {
  clearedSessionCookie,
  createSession,
  revokeSession,
  requireContributor,
  requireReviewer,
  requireUser,
  sessionCookie,
} from './lib/auth/session.ts';
import { getDb } from './lib/db/client.ts';
import { getStorage } from './lib/storage/client.ts';
import {
  AppError,
  ERROR_CODES,
  forbidden,
  notFound,
  validationError,
} from './lib/http/errors.ts';
import { createSubmission, getMySubmission, listMySubmissions, resubmitSubmission, signSubmissionUploads, withdrawSubmission } from './lib/services/submission-service.ts';
import { getHomeData, getMapOverview, getMapRegionStats, getPublicCollectionDetail, listLanguages, listPublicCollections, listRegions } from './lib/services/public-service.ts';
import { getReviewSubmissionDetail, listReviewSubmissions, publishSubmission, returnSubmission } from './lib/services/review-service.ts';
import { addItemToMyMuseum, getMyMuseum, getPublicMuseumByUsername, isItemInMyMuseum, removeItemFromMyMuseum, updateMyMuseumVisibility } from './lib/services/museum-service.ts';
import { createAdminLanguage, createAdminUser, deleteAdminLanguage, getAdminOverview, listAdminCollections, listAdminLanguages, listAdminUsers, resetAdminUserPassword, setAdminFeatured, unpublishAdminCollection, updateAdminLanguage, updateAdminUserRole } from './lib/services/admin-service.ts';
import { loginUser, registerUser } from './lib/services/auth-service.ts';
import { parseLoginInput, parseRegisterInput } from './lib/validation/auth.ts';
import { parseCollectionsQuery, parseMySubmissionsQuery, parseScopeQuery } from './lib/validation/public.ts';
import { parseReviewListQuery, parseReturnInput } from './lib/validation/review.ts';
import { parseSignUploadInput } from './lib/validation/upload.ts';
import { parseCreateSubmissionInput, parsePatchSubmissionInput } from './lib/validation/submission.ts';
import { parseAdminCollectionsQuery, parseAdminCreateLanguageInput, parseAdminCreateUserInput, parseAdminFeaturedInput, parseAdminResetPasswordInput, parseAdminUnpublishInput, parseAdminUpdateLanguageInput, parseAdminUpdateRoleInput } from './lib/validation/admin.ts';
import { parseIdParam } from './lib/validation/common.ts';

const BODY_LIMIT_BYTES = 512 * 1024;
const WRITE_METHODS = new Set(['POST', 'PATCH', 'PUT', 'DELETE']);

export type ApplicationDeps = {
  origin: () => string;
  ensureSeeded?: () => Promise<void>;
};

function jsonResponse(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return Response.json(data, {
    status,
    headers: { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer', ...headers },
  });
}

function noContent(headers: Record<string, string> = {}): Response {
  return new Response(null, {
    status: 204,
    headers: { 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer', ...headers },
  });
}

function applicationPath(request: Request): string {
  const pathname = new URL(request.url).pathname;
  const match = pathname.match(/^\/(?:functions\/v1\/)?(?:app|app-d[0-9a-f]{32})(\/.*)?$/);
  if (!match) throw notFound();
  return match[1] || '/';
}

function queryObject(request: Request): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of new URL(request.url).searchParams.entries()) {
    if (!(key in result)) result[key] = value;
  }
  return result;
}

async function readJson(request: Request): Promise<unknown> {
  const reader = request.body?.getReader();
  if (!reader) return {};

  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > BODY_LIMIT_BYTES) {
        await reader.cancel();
        throw validationError(undefined, '请求体过大');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (size === 0) return {};
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    throw validationError(undefined, '请求体不是合法的 JSON 格式');
  }
}

function clientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    const first = forwardedFor.split(',')[0].trim();
    if (first.length > 0) return first;
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp && realIp.trim().length > 0) return realIp.trim();
  return 'unknown';
}

function assertTrustedOrigin(request: Request, origin: string): void {
  let expected: URL;
  try {
    expected = new URL(origin);
  } catch {
    throw new AppError(503, ERROR_CODES.INTERNAL_ERROR, '服务暂时不可用');
  }
  if (expected.protocol !== 'https:' || expected.origin !== origin) {
    throw new AppError(503, ERROR_CODES.INTERNAL_ERROR, '服务暂时不可用');
  }
  if (!WRITE_METHODS.has(request.method)) return;
  if (request.headers.get('origin') !== origin) {
    throw forbidden('跨站请求被拒绝');
  }
}

function errorToResponse(error: unknown, request: Request): Response {
  if (error instanceof AppError) {
    const payload: { error: { code: string; message: string; fields?: Record<string, string> } } = {
      error: { code: error.code, message: error.message },
    };
    if (error.fields && Object.keys(error.fields).length > 0) {
      payload.error.fields = error.fields;
    }
    const headers: Record<string, string> = {};
    if (error.code === ERROR_CODES.AUTH_REQUIRED) {
      headers['set-cookie'] = clearedSessionCookie();
    }
    return jsonResponse(payload, error.status, headers);
  }

  console.error('[api] 未预期异常', request.method, safePath(request.url), error);
  return jsonResponse(
    { error: { code: ERROR_CODES.INTERNAL_ERROR, message: '服务器内部错误' } },
    500,
  );
}

function safePath(url: string): string {
  try {
    return new URL(url).pathname;
  } catch {
    return '/';
  }
}

function segments(path: string): string[] {
  return path.split('/').filter((segment) => segment.length > 0).map(decodeURIComponent);
}

async function route(request: Request, path: string): Promise<Response> {
  const method = request.method.toUpperCase();

  if (path === '/api/health' && method === 'GET') {
    return jsonResponse({ ok: true });
  }

  if (path === '/api/auth/register' && method === 'POST') {
    const input = parseRegisterInput(await readJson(request));
    const user = await registerUser(input);
    const token = await createSession(user.id);
    return jsonResponse({ user }, 201, { 'set-cookie': sessionCookie(token) });
  }

  if (path === '/api/auth/login' && method === 'POST') {
    const input = parseLoginInput(await readJson(request));
    const user = await loginUser(input, clientIp(request));
    const token = await createSession(user.id);
    return jsonResponse({ user }, 200, { 'set-cookie': sessionCookie(token) });
  }

  if (path === '/api/auth/logout' && method === 'POST') {
    await requireUser(request);
    await revokeSession(request);
    return noContent({ 'set-cookie': clearedSessionCookie() });
  }

  if (path === '/api/me' && method === 'GET') {
    return jsonResponse(await requireUser(request));
  }

  if (path === '/api/home' && method === 'GET') {
    return jsonResponse(await getHomeData());
  }

  if (path === '/api/collections' && method === 'GET') {
    return jsonResponse(await listPublicCollections(parseCollectionsQuery(queryObject(request))));
  }

  if (path === '/api/languages' && method === 'GET') {
    const { scope } = parseScopeQuery(queryObject(request));
    return jsonResponse(await listLanguages(scope));
  }

  if (path === '/api/regions' && method === 'GET') {
    const { scope } = parseScopeQuery(queryObject(request));
    return jsonResponse(await listRegions(scope));
  }

  if (path === '/api/map/overview' && method === 'GET') {
    return jsonResponse(await getMapOverview());
  }

  if (path === '/api/map/regions' && method === 'GET') {
    return jsonResponse(await getMapRegionStats());
  }

  if (path === '/api/uploads/sign' && method === 'POST') {
    const user = await requireContributor(request);
    const input = parseSignUploadInput(await readJson(request));
    return jsonResponse(await signSubmissionUploads(user, input));
  }

  if (path === '/api/my-submissions' && method === 'GET') {
    const user = await requireContributor(request);
    const query = parseMySubmissionsQuery(queryObject(request));
    return jsonResponse(await listMySubmissions(user, query));
  }

  if (path === '/api/submissions' && method === 'POST') {
    const user = await requireContributor(request);
    const input = parseCreateSubmissionInput(await readJson(request));
    return jsonResponse(await createSubmission(user, input), 201);
  }

  if (path === '/api/me/museum' && method === 'GET') {
    const user = await requireUser(request);
    return jsonResponse(await getMyMuseum(user.id));
  }

  if (path === '/api/me/museum' && method === 'PATCH') {
    const user = await requireUser(request);
    const body = await readJson(request) as { isPublic?: unknown } | null;
    if (typeof body?.isPublic !== 'boolean') {
      throw validationError({ isPublic: '请检查藏馆公开状态' });
    }
    return jsonResponse(await updateMyMuseumVisibility(user.id, body.isPublic));
  }

  if (path === '/api/review/submissions' && method === 'GET') {
    await requireReviewer(request);
    const query = parseReviewListQuery(queryObject(request));
    return jsonResponse(await listReviewSubmissions(query));
  }

  if (path === '/api/admin/overview' && method === 'GET') {
    await requireReviewer(request);
    return jsonResponse(await getAdminOverview());
  }

  if (path === '/api/admin/collections' && method === 'GET') {
    await requireReviewer(request);
    const query = parseAdminCollectionsQuery(queryObject(request));
    return jsonResponse(await listAdminCollections(query));
  }

  if (path === '/api/admin/users' && method === 'GET') {
    await requireReviewer(request);
    return jsonResponse(await listAdminUsers());
  }

  if (path === '/api/admin/users' && method === 'POST') {
    await requireReviewer(request);
    const input = parseAdminCreateUserInput(await readJson(request));
    return jsonResponse(await createAdminUser(input), 201);
  }

  if (path === '/api/admin/languages' && method === 'GET') {
    await requireReviewer(request);
    return jsonResponse(await listAdminLanguages());
  }

  if (path === '/api/admin/languages' && method === 'POST') {
    await requireReviewer(request);
    const input = parseAdminCreateLanguageInput(await readJson(request));
    return jsonResponse(await createAdminLanguage(input), 201);
  }

  const mediaMatch = path.match(/^\/media\/(.+)$/);
  if (mediaMatch && (method === 'GET' || method === 'HEAD')) {
    return servePublicMedia(decodeURIComponent(mediaMatch[1]));
  }

  const parts = segments(path);

  if (parts.length === 3 && parts[0] === 'api' && parts[1] === 'collections' && method === 'GET') {
    return jsonResponse(await getPublicCollectionDetail(parseIdParam(parts[2])));
  }

  if (parts.length === 3 && parts[0] === 'api' && parts[1] === 'museums' && method === 'GET') {
    const username = parts[2].trim();
    if (!username) {
      throw new AppError(404, ERROR_CODES.MUSEUM_PRIVATE, '这座藏馆尚未公开');
    }
    return jsonResponse(await getPublicMuseumByUsername(username));
  }

  if (parts.length === 4 && parts[0] === 'api' && parts[1] === 'me' && parts[2] === 'museum') {
    const user = await requireUser(request);
    const itemId = parseIdParam(parts[3]);
    if (method === 'GET') {
      return jsonResponse(await isItemInMyMuseum(user.id, itemId));
    }
    if (method === 'POST') {
      return jsonResponse(await addItemToMyMuseum(user.id, itemId));
    }
    if (method === 'DELETE') {
      return jsonResponse(await removeItemFromMyMuseum(user.id, itemId));
    }
  }

  if (parts.length === 3 && parts[0] === 'api' && parts[1] === 'submissions') {
    const user = await requireContributor(request);
    const itemId = parseIdParam(parts[2]);
    if (method === 'GET') {
      return jsonResponse(await getMySubmission(user, itemId));
    }
    if (method === 'PATCH') {
      const patch = parsePatchSubmissionInput(await readJson(request));
      return jsonResponse(await resubmitSubmission(user, itemId, patch));
    }
  }

  if (parts.length === 4 && parts[0] === 'api' && parts[1] === 'submissions' && parts[3] === 'withdraw' && method === 'POST') {
    const user = await requireContributor(request);
    return jsonResponse(await withdrawSubmission(user, parseIdParam(parts[2])));
  }

  if (parts.length === 4 && parts[0] === 'api' && parts[1] === 'review' && parts[2] === 'submissions' && method === 'GET') {
    await requireReviewer(request);
    return jsonResponse(await getReviewSubmissionDetail(parseIdParam(parts[3])));
  }

  if (parts.length === 5 && parts[0] === 'api' && parts[1] === 'review' && parts[2] === 'submissions') {
    const reviewer = await requireReviewer(request);
    const itemId = parseIdParam(parts[3]);
    if (parts[4] === 'publish' && method === 'POST') {
      return jsonResponse(await publishSubmission(reviewer, itemId));
    }
    if (parts[4] === 'return' && method === 'POST') {
      const { reason } = parseReturnInput(await readJson(request));
      return jsonResponse(await returnSubmission(reviewer, itemId, reason));
    }
  }

  if (parts.length === 5 && parts[0] === 'api' && parts[1] === 'admin' && parts[2] === 'collections') {
    const admin = await requireReviewer(request);
    const itemId = parseIdParam(parts[3]);
    if (parts[4] === 'featured' && method === 'PATCH') {
      const { featured } = parseAdminFeaturedInput(await readJson(request));
      return jsonResponse(await setAdminFeatured(itemId, featured));
    }
    if (parts[4] === 'unpublish' && method === 'POST') {
      const { reason } = parseAdminUnpublishInput(await readJson(request));
      return jsonResponse(await unpublishAdminCollection(admin, itemId, reason));
    }
  }

  if (parts.length === 5 && parts[0] === 'api' && parts[1] === 'admin' && parts[2] === 'users') {
    const admin = await requireReviewer(request);
    const targetId = parseIdParam(parts[3]);
    if (parts[4] === 'role' && method === 'PATCH') {
      const { role } = parseAdminUpdateRoleInput(await readJson(request));
      return jsonResponse(await updateAdminUserRole(admin, targetId, role));
    }
    if (parts[4] === 'password' && method === 'POST') {
      const { password } = parseAdminResetPasswordInput(await readJson(request));
      return jsonResponse(await resetAdminUserPassword(targetId, password));
    }
  }

  if (parts.length === 4 && parts[0] === 'api' && parts[1] === 'admin' && parts[2] === 'languages') {
    await requireReviewer(request);
    const languageId = parseIdParam(parts[3]);
    if (method === 'PATCH') {
      const input = parseAdminUpdateLanguageInput(await readJson(request));
      return jsonResponse(await updateAdminLanguage(languageId, input));
    }
    if (method === 'DELETE') {
      return jsonResponse(await deleteAdminLanguage(languageId));
    }
  }

  throw notFound();
}

async function servePublicMedia(key: string): Promise<Response> {
  const match = key.match(/^items\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(audio|visual)\.([a-z0-9]+)$/);
  if (!match) {
    throw notFound();
  }

  const db = await getDb();
  const item = await db.items.findById(match[1]);
  if (!item || item.status !== 'published' || item.visibility !== 'public') {
    throw notFound();
  }

  const signedUrl = await getStorage().createSignedDownloadUrl('public-media', key, 600);
  return new Response(null, {
    status: 302,
    headers: {
      location: signedUrl,
      'cache-control': 'private, no-store',
      'referrer-policy': 'no-referrer',
    },
  });
}

export function createApplication({ origin, ensureSeeded }: ApplicationDeps) {
  return async function handle(context: { request: Request }): Promise<Response> {
    const request = context.request;
    const startMs = Date.now();
    let path = '';
    try {
      const configuredOrigin = origin();
      assertTrustedOrigin(request, configuredOrigin);
      path = applicationPath(request);
      if (path !== '/api/health' && ensureSeeded) {
        await ensureSeeded();
      }
      const response = await route(request, path);
      console.info(`[api] ${request.method} ${path} ${response.status} ${Date.now() - startMs}ms`);
      return response;
    } catch (error) {
      const response = errorToResponse(error, request);
      const code = error instanceof AppError ? ` ${error.code}` : '';
      console.info(
        `[api] ${request.method} ${path || safePath(request.url)} ${response.status} ${Date.now() - startMs}ms${code}`,
      );
      return response;
    }
  };
}
