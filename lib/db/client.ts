/**
 * 文件职责：对外暴露统一的数据库访问入口 getDb()；负责从磁盘快照恢复数据、首次播种与变更落盘。
 */

import path from 'node:path';
import { getConfig } from '@/lib/config';
import type { Database } from '@/lib/db/types';
import { getGlobalSingleton } from '@/lib/runtime/global-singleton';
import { MemoryDatabase } from './memory/memory-database';
import { ensureSeedReviewer, seedMemoryDatabase } from './memory/seed';
import { DatabaseSnapshotFile } from './snapshot';

/**
 * 获取已初始化完成的 Database 实例。
 * 输入：无。
 * 输出：Promise<Database>。
 * 业务规则：
 * 1. 通过 globalThis 单例缓存初始化 Promise，保证整个进程内只初始化一次。
 * 2. 存在磁盘快照时直接恢复（不再重复播种），否则播种后立即写盘。
 * 3. 恢复后补建环境配置的审核员账号，确保审核后台始终可登录。
 * 4. 此后所有业务写入都会同步刷新快照文件。
 */
export async function getDb(): Promise<Database> {
  const initPromise = getGlobalSingleton<Promise<Database>>('db.instance_promise', async () => {
    const memoryDb = new MemoryDatabase();
    const snapshotFile = new DatabaseSnapshotFile(path.join(getConfig().dataDir, 'db.json'));
    const snapshot = snapshotFile.load();

    if (snapshot) {
      memoryDb.restore(snapshot);
      await ensureSeedReviewer(memoryDb);
    } else {
      await seedMemoryDatabase(memoryDb);
    }

    memoryDb.setPersistence((current) => snapshotFile.save(current));
    // 首次启动或补建账号后立即落盘，避免下一次重启丢失
    snapshotFile.save(memoryDb.snapshot());
    return memoryDb;
  });

  return initPromise;
}