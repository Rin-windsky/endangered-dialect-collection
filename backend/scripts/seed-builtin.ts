/**
 * 文件职责：从 ../frontend/lib/mock/dialect-samples.json 与 ../frontend/public/mock/ 导入内置方言样本到后端数据库与公开存储。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash, randomUUID } from 'node:crypto';
import { CONTENT_TYPES, PRIVATE_BUCKET, PUBLIC_BUCKET, VISUAL_TYPES } from '../lib/constants';
import type { MemoryDatabase } from '../lib/db/memory/memory-database';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, '..');
const FRONTEND_ROOT = path.resolve(PROJECT_ROOT, '../frontend');
const SAMPLES_JSON = path.join(FRONTEND_ROOT, 'lib/mock/dialect-samples.json');
const MOCK_AUDIO_DIR = path.join(FRONTEND_ROOT, 'public/mock/audio');
const MOCK_VISUAL_DIR = path.join(FRONTEND_ROOT, 'public/mock/visuals');
const ARCHIVE_USERNAME = 'seed_archive';
const ARCHIVE_DISPLAY_NAME = '乡音档案';

function loadEnvFile(filePath: string): void {
  if (!fs.existsSync(filePath)) return;
  for (const line of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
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

function inferMimeType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  switch (ext) {
    case '.mp3':
      return 'audio/mpeg';
    case '.m4a':
      return 'audio/mp4';
    case '.wav':
      return 'audio/wav';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.webm':
      return 'video/webm';
    case '.mp4':
      return 'video/mp4';
    default:
      return 'application/octet-stream';
  }
}

type BuiltinSample = {
  slug: string;
  title: string;
  summary: string;
  contentType: (typeof CONTENT_TYPES)[number];
  languageName: string;
  regionName: string;
  translationZh?: string | null;
  cultureContext?: string | null;
  subtitleSegments?: Array<{
    start: number;
    end?: number;
    text: string;
    translation?: string;
  }> | null;
  featured?: boolean;
  mediaType?: 'audio' | 'video';
  audio: {
    fileName: string;
    durationSeconds?: number | null;
  };
  visual?: {
    type: (typeof VISUAL_TYPES)[number];
    fileName: string;
  } | null;
};

async function main(): Promise<void> {
  process.chdir(PROJECT_ROOT);
  loadEnvFile(path.join(PROJECT_ROOT, '.env.local'));
  loadEnvFile(path.join(PROJECT_ROOT, '.env'));

  if (!fs.existsSync(SAMPLES_JSON)) {
    throw new Error(`未找到内置样本清单：${SAMPLES_JSON}`);
  }

  const rawPack = JSON.parse(fs.readFileSync(SAMPLES_JSON, 'utf8')) as {
    generatedAt?: string;
    items: BuiltinSample[];
  };

  const { getConfig } = await import('../lib/config');
  const { getDb } = await import('../lib/db/client');
  const { hashPassword } = await import('../lib/auth/password');
  const { getMemoryStorage } = await import('../lib/storage/client');
  const { buildPublicKeys } = await import('../lib/storage/publish');
  const { assertFileAllowed, extractExtension } = await import('../lib/storage/media-rules');

  const config = getConfig();
  const db = (await getDb()) as MemoryDatabase;
  const storage = getMemoryStorage();
  console.log(`[seed-builtin] 数据目录：${config.dataDir}`);

  let archive = await db.profiles.findByUsername(ARCHIVE_USERNAME);
  if (!archive) {
    archive = await db.profiles.insert({
      username: ARCHIVE_USERNAME,
      passwordHash: await hashPassword(randomUUID()),
      displayName: ARCHIVE_DISPLAY_NAME,
      role: 'contributor',
    });
  }
  const archiveId = archive.id;

  const languageRows = await db.languages.listAll();
  const languageByName = new Map(languageRows.map((row) => [row.name, row]));
  let nextLanguageSort =
    languageRows.reduce((max, row) => Math.max(max, row.sortOrder), 0) + 1;

  const regionByName = new Map((await db.regions.listAll()).map((row) => [row.name, row]));
  const baseMs = Date.parse(rawPack.generatedAt ?? '') || Date.now();

  let imported = 0;
  let skipped = 0;

  async function publishPrivateAsset(
    kind: 'audio' | 'visual',
    category: 'audio' | 'image' | 'video',
    absPath: string,
    fileName: string
  ): Promise<string> {
    if (!fs.existsSync(absPath)) {
      throw new Error(`缺少媒体文件：${absPath}`);
    }
    const bytes = new Uint8Array(fs.readFileSync(absPath));
    const mimeType = inferMimeType(fileName);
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

  for (let index = 0; index < rawPack.items.length; index++) {
    const item = rawPack.items[index];
    const id = stableUuid(`dialect-seed:${item.slug}`);

    const existing = await db.items.findById(id);
    if (existing) {
      skipped += 1;
      continue;
    }

    const region = regionByName.get(item.regionName);
    if (!region) {
      console.warn(`[seed-builtin] 跳过 ${item.slug}：未匹配地区 ${item.regionName}`);
      skipped += 1;
      continue;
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
    }

    const privateAudioKey = await publishPrivateAsset(
      'audio',
      'audio',
      path.join(MOCK_AUDIO_DIR, item.audio.fileName),
      item.audio.fileName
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

    let visualType: 'image' | 'video' | null = null;
    let privateVisualKey: string | null = null;
    let publicVisualUrl: string | null = null;

    if (item.visual) {
      const visualPath = path.join(MOCK_VISUAL_DIR, item.visual.fileName);
      if (fs.existsSync(visualPath)) {
        visualType = item.visual.type;
        privateVisualKey = await publishPrivateAsset(
          'visual',
          item.visual.type,
          visualPath,
          item.visual.fileName
        );
        const ext = extractExtension(privateVisualKey);
        if (ext) {
          const publicVisualKey = `items/${id}/visual.${ext}`;
          await storage.copyObject(
            { bucket: PRIVATE_BUCKET, key: privateVisualKey },
            { bucket: PUBLIC_BUCKET, key: publicVisualKey }
          );
          publicVisualUrl = storage.getPublicUrl(publicVisualKey);
        }
      }
    }

    const publishedAt = new Date(baseMs - index * 60_000).toISOString();
    db.items.seedRow({
      id,
      title: item.title.trim(),
      summary: item.summary.trim(),
      contentType: item.contentType,
      mediaType: item.mediaType ?? 'audio',
      languageId: language.id,
      regionId: region.id,
      translationZh: item.translationZh ?? null,
      subtitleSegments: item.subtitleSegments?.length ? item.subtitleSegments : null,
      cultureContext: item.cultureContext ?? null,
      visualType,
      privateAudioKey,
      publicAudioUrl: storage.getPublicUrl(audioKey),
      privateVisualKey,
      publicVisualUrl,
      audioDurationSeconds: item.audio.durationSeconds ?? null,
      recordingAuthorized: true,
      submitterId: archiveId,
      submitterCreditMode: 'anonymous',
      submitterPublicName: null,
      status: 'published',
      visibility: 'public',
      featured: item.featured ?? false,
      publishedAt,
      createdAt: publishedAt,
      updatedAt: publishedAt,
    });

    imported += 1;
  }

  console.log(`[seed-builtin] 完成：导入 ${imported} 条，跳过 ${skipped} 条。`);
}

main().catch((err) => {
  console.error('[seed-builtin] 导入失败：', err);
  process.exit(1);
});
