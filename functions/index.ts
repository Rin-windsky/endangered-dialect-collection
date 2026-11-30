// Function 入口：注入平台数据库与对象存储，交由统一路由处理业务请求。
import { createDatabaseClient, createSiteContext, errorResponse } from './_qoder/backend.mjs';
import * as storageModule from './_qoder/storage.mjs';
import { setDatabaseClient, setDb } from './lib/db/client.ts';
import { createPlatformDatabase } from './lib/db/platform-database.ts';
import { setStorage } from './lib/storage/client.ts';
import { createPlatformStorage } from './lib/storage/platform-storage.ts';
import { createApplication } from './router.ts';
import { ensureSeedData } from './seeds.ts';

const DEFAULT_APP_ORIGIN = 'https://xiangyin-dialect-museum-f511x6bgihs.qoder.zone';

const platformDatabase = createDatabaseClient();
setDatabaseClient(platformDatabase);
setDb(createPlatformDatabase(platformDatabase));

const platformStorage = (storageModule as any).storage ?? (storageModule as any).createStorageClient();
setStorage(createPlatformStorage(platformStorage));

const appOrigin = (Deno.env.get('APP_ORIGIN') ?? DEFAULT_APP_ORIGIN).trim().replace(/\/+$/, '');
const handle = createApplication({
  origin: () => appOrigin,
  ensureSeeded: () => ensureSeedData(platformDatabase),
});

Deno.serve(async (request) => {
  let context;
  try {
    context = createSiteContext(request, { forwardApplicationCredentials: true });
    return await handle(context);
  } catch (error) {
    return errorResponse(error, context?.requestId);
  }
});
