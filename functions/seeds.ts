// 幂等播种：内置样本媒体使用随站点发布的 /mock 静态文件，不写入对象存储。
import { SEED_ARCHIVE, SEED_ITEMS, SEED_LANGUAGES, SEED_REGIONS, SEED_VERSION } from './seed-data.ts';

function rows(result: any, label = 'database'): any[] {
  if (!result) throw new Error(`${label}:database_error`);
  if (result.error) {
    console.error('[seed] database error', label, JSON.stringify(result.error));
    throw new Error(`${label}:${result.error.code || 'database_error'}`);
  }
  return Array.isArray(result.data) ? result.data : [];
}

async function insertIfAbsent(client: any, table: string, row: Record<string, unknown>, onConflict: string) {
  const returning = onConflict.split(',')[0].trim();
  return rows(await client.from(table).insertIfAbsent(row, { onConflict }).select(returning), `insert:${table}`);
}

async function inBatches<T>(items: readonly T[], size: number, run: (item: T) => Promise<unknown>) {
  for (let index = 0; index < items.length; index += size) {
    await Promise.all(items.slice(index, index + size).map(run));
  }
}

let seedPromise: Promise<void> | null = null;

async function runSeed(client: any): Promise<void> {
  const markerKey = `seed:${SEED_VERSION}`;
  const existing = rows(
    await client.from('seed_state').select('key').eq('key', markerKey).limit(1),
    'read:seed_state',
  );
  if (existing.length > 0) return;

  await insertIfAbsent(client, 'profiles', {
    id: SEED_ARCHIVE.id,
    username: SEED_ARCHIVE.username,
    password_hash: SEED_ARCHIVE.passwordHash,
    display_name: SEED_ARCHIVE.displayName,
    role: SEED_ARCHIVE.role,
    collection_public: SEED_ARCHIVE.collectionPublic,
    collection_ids: SEED_ARCHIVE.collectionIds,
    created_at: SEED_ARCHIVE.createdAt,
  }, 'id');

  await inBatches(SEED_LANGUAGES, 6, (language) =>
    insertIfAbsent(client, 'languages', {
      id: language.id,
      name: language.name,
      sort_order: language.sortOrder,
      active: true,
    }, 'id'));

  await inBatches(SEED_REGIONS, 8, (region) =>
    insertIfAbsent(client, 'regions', {
      id: region.id,
      name: region.name,
      map_key: region.mapKey,
      sort_order: region.sortOrder,
    }, 'id'));

  await inBatches(SEED_ITEMS, 6, (item) =>
    insertIfAbsent(client, 'collection_items', {
      id: item.id,
      title: item.title,
      summary: item.summary,
      content_type: item.contentType,
      media_type: item.mediaType,
      language_id: item.languageId,
      region_id: item.regionId,
      translation_zh: item.translationZh,
      subtitle_segments: item.subtitleSegments,
      culture_context: item.cultureContext,
      visual_type: item.visualType,
      private_audio_key: item.privateAudioKey,
      public_audio_url: item.publicAudioUrl,
      private_visual_key: item.privateVisualKey,
      public_visual_url: item.publicVisualUrl,
      audio_duration_seconds: item.audioDurationSeconds,
      recording_authorized: item.recordingAuthorized,
      submitter_id: item.submitterId,
      submitter_credit_mode: item.submitterCreditMode,
      submitter_public_name: item.submitterPublicName,
      status: item.status,
      visibility: item.visibility,
      featured: item.featured,
      published_at: item.publishedAt,
      created_at: item.createdAt,
      updated_at: item.updatedAt,
    }, 'id'));

  await insertIfAbsent(client, 'seed_state', {
    key: markerKey,
    value: new Date().toISOString(),
  }, 'key');
}

export function ensureSeedData(client: any): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed(client).catch((error) => {
      seedPromise = null;
      throw error;
    });
  }
  return seedPromise;
}

export { SEED_VERSION };
