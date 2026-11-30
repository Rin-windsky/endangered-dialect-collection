// 本地无凭据冒烟测试：用内存假客户端执行真实平台适配器、服务层与路由。
import assert from 'node:assert/strict';
import { createFakeDatabaseClient, createFakeStorage } from './fakes/platform-fakes.mjs';
import { setDatabaseClient, setDb } from '../functions/lib/db/client.ts';
import { createPlatformDatabase } from '../functions/lib/db/platform-database.ts';
import { setStorage } from '../functions/lib/storage/client.ts';
import { createApplication } from '../functions/router.ts';
import { ensureSeedData } from '../functions/seeds.ts';
import { SEED_LANGUAGES, SEED_REGIONS } from '../functions/seed-data.ts';

const ORIGIN = 'https://app.test';
const BASE = `${ORIGIN}/functions/v1/app`;

const client = createFakeDatabaseClient();
const storage = createFakeStorage();
setDatabaseClient(client);
setDb(createPlatformDatabase(client));
setStorage(storage);

const handle = createApplication({
  origin: () => ORIGIN,
  ensureSeeded: () => ensureSeedData(client),
});

function request(path, { method = 'GET', body, cookie, origin = ORIGIN } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = `xy_session=${cookie}`;
  if (origin && !['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.origin = origin;
  return new Request(`${BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function call(path, options) {
  const response = await handle({ request: request(path, options) });
  let data = null;
  const text = await response.text();
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }
  return { status: response.status, data, headers: response.headers };
}

function cookieOf(response) {
  const setCookie = response.headers.get('set-cookie') ?? '';
  const match = setCookie.match(/xy_session=([^;]+)/);
  return match ? match[1] : null;
}

const steps = [];
function ok(name) {
  steps.push(name);
  console.log(`ok ${steps.length} - ${name}`);
}

// 1. 健康检查不依赖数据库初始化
{
  const res = await call('/api/health');
  assert.equal(res.status, 200);
  assert.deepEqual(res.data, { ok: true });
  assert.equal(client.tables.size, 0);
  ok('health');
}

// 2. 首屏触发播种，内置样本全部公开
const home = await call('/api/home');
assert.equal(home.status, 200);
assert.equal(home.data.featured.length, 6);
assert.equal(home.data.latest.length, 8);
ok('home + seed');

// 3. 公开列表、字典与地图口径
{
  const collections = await call('/api/collections?limit=5');
  assert.equal(collections.status, 200);
  assert.equal(collections.data.total, 36);
  assert.equal(collections.data.items.length, 5);

  const languages = await call('/api/languages?scope=all');
  assert.equal(languages.data.length, 17);
  const regions = await call('/api/regions?scope=all');
  assert.equal(regions.data.length, 34);

  const overview = await call('/api/map/overview');
  assert.equal(overview.data.totals.items, 36);
  assert.ok(overview.data.totals.regions > 0 && overview.data.totals.regions <= 34);
  assert.ok(overview.data.totals.languages > 0);
  ok('public queries');
}

// 4. 公开详情
const seedItem = home.data.featured[0];
{
  const detail = await call(`/api/collections/${seedItem.id}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.data.id, seedItem.id);
  assert.ok(detail.data.audioUrl);
  ok('public detail');
}

// 5. 注册：首个真实账号成为审核员
const reviewer = await call('/api/auth/register', {
  method: 'POST',
  body: { username: 'tester_one', password: 'password123', displayName: '测试审核员' },
});
assert.equal(reviewer.status, 201);
assert.equal(reviewer.data.user.role, 'reviewer');
const reviewerCookie = cookieOf(reviewer);
assert.ok(reviewerCookie);

const contributor = await call('/api/auth/register', {
  method: 'POST',
  body: { username: 'tester_two', password: 'password123', displayName: '测试投稿人' },
});
assert.equal(contributor.status, 201);
assert.equal(contributor.data.user.role, 'contributor');
const contributorCookie = cookieOf(contributor);
assert.ok(contributorCookie);
const contributorId = contributor.data.user.id;
ok('register roles');

// 6. 会话读取与重复用户名
{
  const me = await call('/api/me', { cookie: reviewerCookie });
  assert.equal(me.status, 200);
  assert.equal(me.data.username, 'tester_one');

  const duplicate = await call('/api/auth/register', {
    method: 'POST',
    body: { username: 'tester_one', password: 'password123' },
  });
  assert.equal(duplicate.status, 409);
  assert.equal(duplicate.data.error.code, 'USERNAME_TAKEN');
  ok('session + duplicate');
}

// 7. 跨站写请求拒绝
{
  const blocked = await call('/api/auth/logout', {
    method: 'POST',
    cookie: reviewerCookie,
    origin: 'https://evil.test',
  });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.data.error.code, 'FORBIDDEN');
  ok('csrf origin');
}

async function createSubmissionViaUpload(username, title) {
  const signed = await call('/api/uploads/sign', {
    method: 'POST',
    cookie: contributorCookie,
    body: { audio: { fileName: 'take.mp3', mimeType: 'audio/mpeg', sizeBytes: 1024 } },
  });
  assert.equal(signed.status, 200);
  assert.ok(signed.data.audio.path.startsWith(`${contributorId}/audio/`));
  storage.put('private-uploads', signed.data.audio.path, new Uint8Array(1024).fill(7), 'audio/mpeg');

  const created = await call('/api/submissions', {
    method: 'POST',
    cookie: contributorCookie,
    body: {
      title,
      summary: '用于验证投稿、审核与公开访问全流程的测试摘要。',
      contentType: 'story',
      languageName: '闽南语',
      regionId: SEED_REGIONS[0].id,
      recordingAuthorized: true,
      audio: { path: signed.data.audio.path, durationSeconds: 15 },
      submitterCredit: { mode: 'nickname', name: '测试投稿人' },
    },
  });
  return { created, audioPath: signed.data.audio.path };
}

// 8. 投稿 -> 审核 -> 发布
const first = await createSubmissionViaUpload(contributorId, '闽南语童谣测试');
assert.equal(first.created.status, 201);
assert.equal(first.created.data.status, 'pending');
const firstItemId = first.created.data.id;
ok('submission created');

{
  const mine = await call('/api/my-submissions', { cookie: contributorCookie });
  assert.equal(mine.status, 200);
  assert.equal(mine.data.total, 1);
  assert.equal(mine.data.items[0].id, firstItemId);

  const detail = await call(`/api/submissions/${firstItemId}`, { cookie: contributorCookie });
  assert.equal(detail.status, 200);
  assert.equal(detail.data.status, 'pending');

  const queue = await call('/api/review/submissions', { cookie: reviewerCookie });
  assert.equal(queue.status, 200);
  assert.equal(queue.data.total, 1);

  const reviewDetail = await call(`/api/review/submissions/${firstItemId}`, { cookie: reviewerCookie });
  assert.equal(reviewDetail.status, 200);

  const published = await call(`/api/review/submissions/${firstItemId}/publish`, {
    method: 'POST',
    cookie: reviewerCookie,
  });
  assert.equal(published.status, 200);
  assert.equal(published.data.status, 'published');
  ok('review publish');
}

// 9. 公开详情、媒体重定向与藏馆
let publicDetail;
{
  const detail = await call(`/api/collections/${firstItemId}`);
  assert.equal(detail.status, 200);
  publicDetail = detail.data;
  assert.ok(publicDetail.audioUrl.startsWith('/functions/v1/app/media/items/'));

  const mediaUrl = new URL(publicDetail.audioUrl, ORIGIN);
  const mediaResponse = await handle({ request: new Request(mediaUrl, { method: 'GET' }) });
  assert.equal(mediaResponse.status, 302);
  assert.ok((mediaResponse.headers.get('location') ?? '').startsWith('https://storage.test/download/'));
  ok('public media redirect');

  const saved = await call(`/api/me/museum/${firstItemId}`, { method: 'POST', cookie: contributorCookie });
  assert.equal(saved.status, 200);
  assert.equal(saved.data.saved, true);

  const museum = await call('/api/me/museum', { cookie: contributorCookie });
  assert.equal(museum.status, 200);
  assert.equal(museum.data.items.length, 1);

  const setPublic = await call('/api/me/museum', {
    method: 'PATCH',
    cookie: contributorCookie,
    body: { isPublic: true },
  });
  assert.equal(setPublic.status, 200);
  assert.equal(setPublic.data.isPublic, true);

  const shared = await call('/api/museums/tester_two');
  assert.equal(shared.status, 200);
  assert.equal(shared.data.isPublic, true);
  assert.equal(shared.data.items.length, 1);
  ok('museum');
}

// 10. 退回 -> 修改重提 -> 发布 -> 撤回
{
  const second = await createSubmissionViaUpload(contributorId, '待补充说明的投稿');
  assert.equal(second.created.status, 201);
  const secondId = second.created.data.id;

  const returned = await call(`/api/review/submissions/${secondId}/return`, {
    method: 'POST',
    cookie: reviewerCookie,
    body: { reason: '缺少方言与文化背景说明，请补充后重新提交。' },
  });
  assert.equal(returned.status, 200);
  assert.equal(returned.data.status, 'needs_changes');

  const patched = await call(`/api/submissions/${secondId}`, {
    method: 'PATCH',
    cookie: contributorCookie,
    body: { title: '补充说明后的投稿', cultureContext: '补充的方言文化背景。' },
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.status, 'pending');

  const republished = await call(`/api/review/submissions/${secondId}/publish`, {
    method: 'POST',
    cookie: reviewerCookie,
  });
  assert.equal(republished.status, 200);

  const withdrawn = await call(`/api/submissions/${secondId}/withdraw`, {
    method: 'POST',
    cookie: contributorCookie,
  });
  assert.equal(withdrawn.status, 200);
  assert.equal(withdrawn.data.status, 'withdrawn');

  const gone = await call(`/api/collections/${secondId}`);
  assert.equal(gone.status, 404);
  ok('return/resubmit/withdraw');
}

// 11. 管理端总览与下架
{
  const overview = await call('/api/admin/overview', { cookie: reviewerCookie });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.totals.items, 38);

  const unpublish = await call(`/api/admin/collections/${firstItemId}/unpublish`, {
    method: 'POST',
    cookie: reviewerCookie,
    body: { reason: '本地测试下架' },
  });
  assert.equal(unpublish.status, 200);
  assert.equal(unpublish.data.status, 'withdrawn');

  const gone = await call(`/api/collections/${firstItemId}`);
  assert.equal(gone.status, 404);
  const mediaResponse = await handle({
    request: new Request(new URL(publicDetail.audioUrl, ORIGIN), { method: 'GET' }),
  });
  assert.equal(mediaResponse.status, 404);
  ok('admin unpublish');
}

// 12. 登录与退出
{
  const login = await call('/api/auth/login', {
    method: 'POST',
    body: { username: 'tester_two', password: 'password123' },
  });
  assert.equal(login.status, 200);
  assert.equal(login.data.user.username, 'tester_two');
  const cookie = cookieOf(login);
  assert.ok(cookie);

  const logout = await call('/api/auth/logout', { method: 'POST', cookie });
  assert.equal(logout.status, 204);

  const me = await call('/api/me', { cookie });
  assert.equal(me.status, 401);
  assert.equal(me.data.error.code, 'AUTH_REQUIRED');
  ok('login/logout');
}

console.log(`\n${steps.length} local smoke checks passed`);
