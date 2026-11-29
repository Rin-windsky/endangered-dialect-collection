/**
 * 文件职责：将 dialect-seeds-pack 的开源方言音频种子（支持多个数据包合并）导入后端数据库与公开存储；已存在的条目只补齐文案、字幕与主视觉。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  CONTENT_TYPES,
  PRIVATE_BUCKET,
  PUBLIC_BUCKET,
  SUBMITTER_CREDIT_MODES,
  VISUAL_TYPES,
} from '../lib/constants';
import type { MemoryDatabase } from '../lib/db/memory/memory-database';
import type { UpdateCollectionItemPatch } from '../lib/db/types';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const ARCHIVE_USERNAME = 'seed_archive';
const ARCHIVE_DISPLAY_NAME = '乡音档案';

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) {
    return;
  }
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      continue;
    }
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function stableUuid(seed: string): string {
  const hex = createHash('sha256').update(seed).digest('hex');
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80)
    .toString(16)
    .padStart(2, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

const packItemSchema = z.object({
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().min(1),
  contentType: z.enum(CONTENT_TYPES),
  languageName: z.string().min(1),
  regionName: z.string().min(1),
  translationZh: z.string().nullable().optional(),
  cultureContext: z.string().nullable().optional(),
  submitterCredit: z
    .object({
      mode: z.enum(SUBMITTER_CREDIT_MODES),
      name: z.string().nullable().optional(),
    })
    .optional(),
  recordingAuthorized: z.literal(true),
  featured: z.boolean().optional(),
  audio: z.object({
    fileName: z.string().min(1),
    mimeType: z.string().min(1),
    sizeBytes: z.number().int().positive(),
    durationSeconds: z.number().positive().nullable().optional(),
  }),
  visual: z
    .object({
      type: z.enum(VISUAL_TYPES),
      fileName: z.string().min(1),
      mimeType: z.string().min(1),
      sizeBytes: z.number().int().positive(),
    })
    .nullable()
    .optional(),
  subtitleSegments: z
    .array(
      z.object({
        start: z.number().min(0),
        end: z.number().min(0).optional(),
        text: z.string().min(1),
        translation: z.string().optional(),
      })
    )
    .nullable()
    .optional(),
});

const packSchema = z.object({
  generatedAt: z.string().optional(),
  items: z.array(packItemSchema).min(1),
});

type PackItem = z.infer<typeof packItemSchema>;

function resolvePackDirs(): string[] {
  const configured = process.env.SEED_PACK_DIRS?.trim() || process.env.SEED_PACK_DIR?.trim();
  const candidates: string[] = [];
  if (configured) {
    for (const entry of configured.split(',')) {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      const resolved = path.resolve(trimmed);
      candidates.push(resolved, path.join(resolved, 'seeds'));
    }
  } else {
    // 新包优先：同 slug 条目以先出现的包为准
    candidates.push(
      path.resolve(PROJECT_ROOT, '../新数据/seeds'),
      path.resolve(PROJECT_ROOT, '../新数据/dialect-seeds-pack (1)/seeds'),
      path.resolve(PROJECT_ROOT, 'data/seeds'),
      path.resolve(PROJECT_ROOT, '../dialect-seeds-pack/seeds')
    );
  }

  const dirs: string[] = [];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'dialect-samples.json')) && !dirs.includes(dir)) {
      dirs.push(dir);
    }
  }
  if (dirs.length === 0) {
    throw new Error(
      `未找到种子包（dialect-samples.json），已尝试：${candidates.join('、')}。可设置 SEED_PACK_DIRS 指定目录（逗号分隔）。`
    );
  }
  return dirs;
}

function readPack(packDir: string): z.infer<typeof packSchema> {
  const raw = fs.readFileSync(path.join(packDir, 'dialect-samples.json'), 'utf8');
  const parsed = packSchema.safeParse(JSON.parse(raw));
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`种子包元数据校验失败: ${details}`);
  }
  return parsed.data;
}

async function main(): Promise<void> {
  process.chdir(PROJECT_ROOT);
  loadEnvFile(path.join(PROJECT_ROOT, '.env.local'));
  loadEnvFile(path.join(PROJECT_ROOT, '.env'));

  const packDirs = resolvePackDirs();
  const merged = new Map<string, { item: PackItem; packDir: string }>();
  let baseMs = 0;

  const { getConfig } = await import('../lib/config');
  const { getDb } = await import('../lib/db/client');
  const { hashPassword } = await import('../lib/auth/password');
  const { getMemoryStorage } = await import('../lib/storage/client');
  const { buildPublicKeys } = await import('../lib/storage/publish');
  const { assertFileAllowed, extractExtension } = await import('../lib/storage/media-rules');

  const config = getConfig();
  const db = (await getDb()) as MemoryDatabase;
  const storage = getMemoryStorage();

  console.log(`[seed] 数据目录：${config.dataDir}`);

  for (const dir of packDirs) {
    const pack = readPack(dir);
    baseMs = Math.max(baseMs, Date.parse(pack.generatedAt ?? '') || 0);
    for (const item of pack.items) {
      // 先读取的包优先级更高（新包在前）
      if (!merged.has(item.slug)) {
        merged.set(item.slug, { item, packDir: dir });
      }
    }
    console.log(`[seed] 读取种子包：${dir}（${pack.items.length} 条）`);
  }
  if (!baseMs) baseMs = Date.now();
  const entries = Array.from(merged.values());
  console.log(`[seed] 合并去重后共 ${entries.length} 条`);

  let archive = await db.profiles.findByUsername(ARCHIVE_USERNAME);
  if (!archive) {
    archive = await db.profiles.insert({
      username: ARCHIVE_USERNAME,
      // 系统归档账号不对外提供登录，密码为一次性随机值
      passwordHash: await hashPassword(randomUUID()),
      displayName: ARCHIVE_DISPLAY_NAME,
      role: 'contributor',
    });
    console.log(`[seed] 已创建归档账号 ${ARCHIVE_USERNAME}`);
  }
  const archiveId = archive.id;

  const languageRows = await db.languages.listAll();
  const languageByName = new Map(languageRows.map((row) => [row.name, row]));
  let nextLanguageSort =
    languageRows.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1;

  const regionByName = new Map((await db.regions.listAll()).map((row) => [row.name, row]));

  let imported = 0;
  let enriched = 0;
  let skipped = 0;

  async function publishPrivateAsset(
    kind: 'audio' | 'visual',
    category: 'audio' | 'image' | 'video',
    absPath: string,
    fileName: string,
    mimeType: string,
    sizeHint: number
  ): Promise<string> {
    if (!fs.existsSync(absPath)) {
      throw new Error(`缺少媒体文件：${absPath}`);
    }
    const bytes = new Uint8Array(fs.readFileSync(absPath));
    if (bytes.byteLength !== sizeHint) {
      console.warn(
        `[seed] ${fileName} 实际字节数 ${bytes.byteLength} 与清单 ${sizeHint} 不一致，以实际文件为准`
      );
    }
    const media = assertFileAllowed(category, {
      fileNameOrPath: fileName,
      mimeType,
      sizeBytes: bytes.byteLength,
    });
    const key = `${archiveId}/${kind}/${randomUUID()}.${media.ext}`;
    const signed = await storage.createSignedUploadUrl(PRIVATE_BUCKET, key, {
      mimeType: media.normalizedMimeType,
      maxBytes: media.maxBytes,
      expiresInSeconds: 60,
    });
    return storage.putWithUploadToken(signed.token, media.normalizedMimeType, bytes).key;
  }

  async function copyVisualToPublic(itemId: string, privateVisualKey: string): Promise<string> {
    const ext = extractExtension(privateVisualKey);
    if (!ext) {
      throw new Error(`主视觉存储路径缺少扩展名：${privateVisualKey}`);
    }
    const publicKey = `items/${itemId}/visual.${ext}`;
    await storage.copyObject(
      { bucket: PRIVATE_BUCKET, key: privateVisualKey },
      { bucket: PUBLIC_BUCKET, key: publicKey }
    );
    return storage.getPublicUrl(publicKey);
  }

  async function uploadVisual(
    item: PackItem,
    packDir: string
  ): Promise<{ visualType: 'image' | 'video'; privateVisualKey: string } | null> {
    if (!item.visual) return null;
    const sourceDir = item.visual.type === 'video' ? 'videos' : 'images';
    const privateVisualKey = await publishPrivateAsset(
      'visual',
      item.visual.type,
      path.join(packDir, sourceDir, item.visual.fileName),
      item.visual.fileName,
      item.visual.mimeType,
      item.visual.sizeBytes
    );
    return { visualType: item.visual.type, privateVisualKey };
  }

  for (let index = 0; index < entries.length; index++) {
    const { item, packDir } = entries[index];
    const id = stableUuid(`dialect-seed:${item.slug}`);

    const existing = await db.items.findById(id);
    if (existing) {
      // 已存在的种子条目：用新包补齐文案、字幕、精选与主视觉，不改动状态与可见性
      const patch: UpdateCollectionItemPatch = {};
      if (item.summary && item.summary !== existing.summary) {
        patch.summary = item.summary;
      }
      if (item.translationZh && item.translationZh !== existing.translationZh) {
        patch.translationZh = item.translationZh;
      }
      if (item.cultureContext && item.cultureContext !== existing.cultureContext) {
        patch.cultureContext = item.cultureContext;
      }
      if ((item.featured ?? false) !== existing.featured) {
        patch.featured = item.featured ?? false;
      }
      if (item.subtitleSegments?.length && !existing.subtitleSegments?.length) {
        patch.subtitleSegments = item.subtitleSegments;
      }
      if (!existing.mediaType) {
        patch.mediaType = 'audio';
      }
      if (item.visual && !existing.privateVisualKey) {
        const visual = await uploadVisual(item, packDir);
        if (visual) {
          patch.visualType = visual.visualType;
          patch.privateVisualKey = visual.privateVisualKey;
          patch.publicVisualUrl = await copyVisualToPublic(id, visual.privateVisualKey);
        }
      }
      if (Object.keys(patch).length > 0) {
        await db.items.update(id, patch);
        enriched += 1;
        console.log(`[seed] 已增强：${item.title}`);
      } else {
        skipped += 1;
      }
      continue;
    }

    const region = regionByName.get(item.regionName);
    if (!region) {
      throw new Error(`种子条目 ${item.slug} 的地区不存在：${item.regionName}`);
    }

    let language = languageByName.get(item.languageName);
    if (!language) {
      language = {
        id: stableUuid(`dialect-language:${item.languageName}`),
        name: item.languageName,
        sortOrder: nextLanguageSort,
      };
      nextLanguageSort += 1;
      db.languages.seedRow(language);
      languageByName.set(language.name, language);
      console.log(`[seed] 已新增方言选项：${language.name}`);
    }

    const privateAudioKey = await publishPrivateAsset(
      'audio',
      'audio',
      path.join(packDir, 'audio', item.audio.fileName),
      item.audio.fileName,
      item.audio.mimeType,
      item.audio.sizeBytes
    );

    const { audioKey } = buildPublicKeys({
      id,
      privateAudioKey,
      privateVisualKey: null,
    });
    await storage.copyObject(
      { bucket: PRIVATE_BUCKET, key: privateAudioKey },
      { bucket: PUBLIC_BUCKET, key: audioKey }
    );

    const visual = await uploadVisual(item, packDir);
    const publicVisualUrl = visual
      ? await copyVisualToPublic(id, visual.privateVisualKey)
      : null;

    const publishedAt = new Date(baseMs - index * 60_000).toISOString();
    const creditMode = item.submitterCredit?.mode ?? 'anonymous';
    const creditName = creditMode === 'nickname' ? item.submitterCredit?.name ?? null : null;
    if (creditMode === 'nickname' && !creditName) {
      throw new Error(`种子条目 ${item.slug} 使用昵称署名但缺少公开名称`);
    }

    db.items.seedRow({
      id,
      title: item.title.trim(),
      summary: item.summary.trim(),
      contentType: item.contentType,
      mediaType: 'audio',
      languageId: language.id,
      regionId: region.id,
      translationZh: item.translationZh ?? null,
      subtitleSegments: item.subtitleSegments?.length ? item.subtitleSegments : null,
      cultureContext: item.cultureContext ?? null,
      visualType: visual?.visualType ?? null,
      privateAudioKey,
      publicAudioUrl: storage.getPublicUrl(audioKey),
      privateVisualKey: visual?.privateVisualKey ?? null,
      publicVisualUrl,
      audioDurationSeconds: item.audio.durationSeconds ?? null,
      recordingAuthorized: true,
      submitterId: archiveId,
      submitterCreditMode: creditMode,
      submitterPublicName: creditName,
      status: 'published',
      visibility: 'public',
      featured: item.featured ?? false,
      publishedAt,
      createdAt: publishedAt,
      updatedAt: publishedAt,
    });

    imported += 1;
    console.log(`[seed] 已导入：${item.title}（${item.languageName} / ${item.regionName}）`);
  }

  console.log(
    `[seed] 完成：导入 ${imported} 条，增强 ${enriched} 条，跳过 ${skipped} 条。重启后端后生效。`
  );
}

main().catch((err) => {
  console.error('[seed] 导入失败：', err);
  process.exit(1);
});