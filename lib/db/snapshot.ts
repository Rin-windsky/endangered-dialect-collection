/**
 * 文件职责：将内存数据库快照以 JSON 原子写入磁盘，并在启动时读取恢复；损坏快照自动备份后重新播种。
 */

import fs from 'node:fs';
import path from 'node:path';
import type {
  CollectionItemRow,
  LanguageRow,
  ProfileRow,
  RegionRow,
  ReviewLogRow,
} from './types';

export const SNAPSHOT_VERSION = 1;

export type DatabaseSnapshot = {
  version: number;
  savedAt: string;
  profiles: ProfileRow[];
  languages: LanguageRow[];
  regions: RegionRow[];
  items: CollectionItemRow[];
  reviewLogs: ReviewLogRow[];
};

function isRecordArray(value: unknown): boolean {
  return Array.isArray(value);
}

export class DatabaseSnapshotFile {
  constructor(private readonly filePath: string) {}

  /**
   * 读取并校验磁盘快照。
   * 输入：无。
   * 输出：结构合法的 DatabaseSnapshot；文件不存在或校验失败时返回 null。
   * 业务规则：版本或结构不匹配时先把原文件改名为 .corrupt-{时间戳} 备份，避免静默覆盖用户数据。
   */
  load(): DatabaseSnapshot | null {
    let raw: string;
    try {
      raw = fs.readFileSync(this.filePath, 'utf8');
    } catch {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<DatabaseSnapshot>;
      const valid =
        parsed !== null &&
        typeof parsed === 'object' &&
        parsed.version === SNAPSHOT_VERSION &&
        isRecordArray(parsed.profiles) &&
        isRecordArray(parsed.languages) &&
        isRecordArray(parsed.regions) &&
        isRecordArray(parsed.items) &&
        isRecordArray(parsed.reviewLogs);
      if (!valid) {
        throw new Error('快照版本或结构不匹配');
      }
      return parsed as DatabaseSnapshot;
    } catch (err) {
      const backupPath = `${this.filePath}.corrupt-${Date.now()}`;
      try {
        fs.renameSync(this.filePath, backupPath);
      } catch {
        // 备份失败不阻断启动，仍按空库重新播种
      }
      console.warn(`[persist] 数据库快照读取失败，已备份到 ${backupPath}，将重新播种：`, err);
      return null;
    }
  }

  /**
   * 原子写入数据库快照（先写临时文件再重命名）。
   * 输入：DatabaseSnapshot 完整快照。
   * 输出：无。
   * 业务规则：目录不存在时自动创建；写入失败会抛出异常，由调用方决定是否中断请求。
   */
  save(snapshot: DatabaseSnapshot): void {
    fs.mkdirSync(path.dirname(this.filePath), { recursive: true });
    const tempPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(snapshot), 'utf8');
    fs.renameSync(tempPath, this.filePath);
  }
}