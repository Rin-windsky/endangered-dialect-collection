// 以平台数据库为存储、在 Function 内完成过滤/排序/分页的 Repository 实现。
// 集合规模受站点内容量约束，所有读取都带有界 limit。
import type {
  AdminItemsQuery,
  CollectionItemRepository,
  CollectionItemRow,
  Database,
  LanguageRepository,
  LanguageRow,
  NewCollectionItemRow,
  NewProfileRow,
  NewReviewLogRow,
  PageResult,
  ProfileRepository,
  ProfileRow,
  PublicCollectionsQuery,
  RegionRepository,
  RegionRow,
  ReviewLogRepository,
  ReviewLogRow,
  UpdateCollectionItemPatch,
} from './types.ts';
import type { ItemStatus, Role } from '../types.ts';
import { assertItemConstraints } from './constraints.ts';
import { usernameTaken } from '../http/errors.ts';

const READ_LIMIT = 1000;

const PROFILE_COLS =
  'id,username,password_hash,display_name,role,collection_public,collection_ids,created_at';
const LANGUAGE_COLS = 'id,name,sort_order,active';
const REGION_COLS = 'id,name,map_key,sort_order';
const ITEM_COLS = [
  'id', 'title', 'summary', 'content_type', 'media_type', 'language_id', 'region_id',
  'translation_zh', 'subtitle_segments', 'culture_context', 'visual_type',
  'private_audio_key', 'public_audio_url', 'private_visual_key', 'public_visual_url',
  'audio_duration_seconds', 'recording_authorized', 'submitter_id', 'submitter_credit_mode',
  'submitter_public_name', 'status', 'visibility', 'featured', 'published_at',
  'created_at', 'updated_at',
].join(',');
const LOG_COLS =
  'id,collection_item_id,reviewer_id,action,reason,from_status,to_status,created_at';

function rows(result: any): any[] {
  if (!result) throw new Error('database_error');
  if (result.error) throw new Error(result.error.code || 'database_error');
  return Array.isArray(result.data) ? result.data : [];
}

function toIso(value: any): string {
  return new Date(value).toISOString();
}

function toIsoOrNull(value: any): string | null {
  return value === null || value === undefined ? null : toIso(value);
}

function jsonArray(value: any): any[] {
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

function mapProfile(row: any): ProfileRow {
  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    displayName: row.display_name,
    role: row.role,
    collectionPublic: Boolean(row.collection_public),
    collectionIds: jsonArray(row.collection_ids),
    createdAt: toIso(row.created_at),
  };
}

function mapLanguage(row: any): LanguageRow {
  return { id: row.id, name: row.name, sortOrder: row.sort_order };
}

function mapRegion(row: any): RegionRow {
  return { id: row.id, name: row.name, mapKey: row.map_key, sortOrder: row.sort_order };
}

function mapItem(row: any): CollectionItemRow {
  let subtitles: any[] | null = null;
  if (row.subtitle_segments !== null && row.subtitle_segments !== undefined) {
    const parsed = jsonArray(row.subtitle_segments);
    subtitles = parsed.length > 0 ? parsed : null;
  }
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    contentType: row.content_type,
    mediaType: row.media_type ?? undefined,
    languageId: row.language_id,
    regionId: row.region_id,
    translationZh: row.translation_zh,
    subtitleSegments: subtitles,
    cultureContext: row.culture_context,
    visualType: row.visual_type,
    privateAudioKey: row.private_audio_key,
    publicAudioUrl: row.public_audio_url,
    privateVisualKey: row.private_visual_key,
    publicVisualUrl: row.public_visual_url,
    audioDurationSeconds: row.audio_duration_seconds,
    recordingAuthorized: Boolean(row.recording_authorized),
    submitterId: row.submitter_id,
    submitterCreditMode: row.submitter_credit_mode,
    submitterPublicName: row.submitter_public_name,
    status: row.status,
    visibility: row.visibility,
    featured: Boolean(row.featured),
    publishedAt: toIsoOrNull(row.published_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapLog(row: any): ReviewLogRow {
  return {
    id: row.id,
    collectionItemId: row.collection_item_id,
    reviewerId: row.reviewer_id,
    action: row.action,
    reason: row.reason,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    createdAt: toIso(row.created_at),
  };
}

const ITEM_PATCH_COLUMNS: Record<string, string> = {
  title: 'title',
  summary: 'summary',
  contentType: 'content_type',
  mediaType: 'media_type',
  languageId: 'language_id',
  regionId: 'region_id',
  translationZh: 'translation_zh',
  subtitleSegments: 'subtitle_segments',
  cultureContext: 'culture_context',
  visualType: 'visual_type',
  privateAudioKey: 'private_audio_key',
  publicAudioUrl: 'public_audio_url',
  privateVisualKey: 'private_visual_key',
  publicVisualUrl: 'public_visual_url',
  audioDurationSeconds: 'audio_duration_seconds',
  recordingAuthorized: 'recording_authorized',
  submitterCreditMode: 'submitter_credit_mode',
  submitterPublicName: 'submitter_public_name',
  status: 'status',
  visibility: 'visibility',
  featured: 'featured',
  publishedAt: 'published_at',
};

function compareSortOrderAsc(a: { sortOrder: number }, b: { sortOrder: number }): number {
  return a.sortOrder - b.sortOrder;
}

function compareCreatedAtDesc(a: CollectionItemRow, b: CollectionItemRow): number {
  return b.createdAt.localeCompare(a.createdAt);
}

function compareCreatedAtAsc(a: CollectionItemRow, b: CollectionItemRow): number {
  return a.createdAt.localeCompare(b.createdAt);
}

function compareUpdatedAtDesc(a: CollectionItemRow, b: CollectionItemRow): number {
  return b.updatedAt.localeCompare(a.updatedAt);
}

function comparePublishedAtDesc(a: CollectionItemRow, b: CollectionItemRow): number {
  return (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '');
}

function compareFeaturedThenPublishedDesc(a: CollectionItemRow, b: CollectionItemRow): number {
  if (a.featured !== b.featured) return a.featured ? -1 : 1;
  return comparePublishedAtDesc(a, b);
}

function paginateRows<T>(rowsIn: T[], page: number, limit: number): PageResult<T> {
  const total = rowsIn.length;
  const offset = (page - 1) * limit;
  const end = Math.min(offset + limit, total);
  const paged: T[] = [];
  for (let i = offset; i < end; i += 1) {
    paged.push(structuredClone(rowsIn[i]));
  }
  return { rows: paged, total };
}

function isPublicItem(row: CollectionItemRow): boolean {
  return row.status === 'published' && row.visibility === 'public';
}

class PlatformProfileRepository implements ProfileRepository {
  constructor(private readonly client: any) {}

  async findById(id: string): Promise<ProfileRow | null> {
    const found = rows(await this.client.from('profiles').select(PROFILE_COLS).eq('id', id).limit(1));
    return found.length ? mapProfile(found[0]) : null;
  }

  async findByUsername(username: string): Promise<ProfileRow | null> {
    const normalized = username.toLowerCase();
    const found = rows(
      await this.client.from('profiles').select(PROFILE_COLS).eq('username', normalized).limit(1),
    );
    return found.length ? mapProfile(found[0]) : null;
  }

  async listAll(): Promise<ProfileRow[]> {
    const found = rows(
      await this.client.from('profiles').select(PROFILE_COLS).order('created_at', { ascending: true }).limit(READ_LIMIT),
    );
    return found.map(mapProfile);
  }

  async insert(row: NewProfileRow): Promise<ProfileRow> {
    const normalizedUsername = row.username.toLowerCase();
    const existing = await this.findByUsername(normalizedUsername);
    if (existing) throw usernameTaken();

    const created = {
      id: crypto.randomUUID(),
      username: normalizedUsername,
      password_hash: row.passwordHash,
      display_name: row.displayName,
      role: row.role,
      collection_public: false,
      collection_ids: [],
      created_at: new Date().toISOString(),
    };
    try {
      const inserted = rows(await this.client.from('profiles').insert(created).select(PROFILE_COLS));
      if (!inserted.length) throw new Error('database_error');
      return mapProfile(inserted[0]);
    } catch (error) {
      if (String((error as Error)?.message ?? '').match(/duplicate|unique|23505/i)) {
        throw usernameTaken();
      }
      throw error;
    }
  }

  private async updateOne(id: string, patch: Record<string, any>): Promise<ProfileRow> {
    const updated = rows(
      await this.client.from('profiles').update(patch).eq('id', id).select(PROFILE_COLS),
    );
    if (!updated.length) throw new Error(`更新失败: profiles 中不存在 id=${id}`);
    return mapProfile(updated[0]);
  }

  async updateRole(id: string, role: Role): Promise<ProfileRow> {
    return this.updateOne(id, { role });
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<ProfileRow> {
    return this.updateOne(id, { password_hash: passwordHash });
  }

  async updateMuseum(
    id: string,
    patch: { collectionPublic?: boolean; collectionIds?: string[] },
  ): Promise<ProfileRow> {
    const dbPatch: Record<string, any> = {};
    if (patch.collectionPublic !== undefined) dbPatch.collection_public = patch.collectionPublic;
    if (patch.collectionIds !== undefined) dbPatch.collection_ids = [...patch.collectionIds];
    return this.updateOne(id, dbPatch);
  }
}

class PlatformLanguageRepository implements LanguageRepository {
  constructor(private readonly client: any) {}

  async listAll(): Promise<LanguageRow[]> {
    const found = rows(await this.client.from('languages').select(LANGUAGE_COLS).eq('active', true).limit(READ_LIMIT));
    const list = found.map(mapLanguage);
    list.sort(compareSortOrderAsc);
    return list;
  }

  async findById(id: string): Promise<LanguageRow | null> {
    const found = rows(
      await this.client.from('languages').select(LANGUAGE_COLS).eq('id', id).eq('active', true).limit(1),
    );
    return found.length ? mapLanguage(found[0]) : null;
  }

  async insert(row: Omit<LanguageRow, 'id'>): Promise<LanguageRow> {
    const created = { id: crypto.randomUUID(), name: row.name, sort_order: row.sortOrder, active: true };
    const inserted = rows(await this.client.from('languages').insert(created).select(LANGUAGE_COLS));
    if (!inserted.length) throw new Error('database_error');
    return mapLanguage(inserted[0]);
  }

  async update(id: string, patch: Partial<Omit<LanguageRow, 'id'>>): Promise<LanguageRow> {
    const dbPatch: Record<string, any> = {};
    if (patch.name !== undefined) dbPatch.name = patch.name;
    if (patch.sortOrder !== undefined) dbPatch.sort_order = patch.sortOrder;
    const updated = rows(
      await this.client.from('languages').update(dbPatch).eq('id', id).eq('active', true).select(LANGUAGE_COLS),
    );
    if (!updated.length) throw new Error(`更新失败: languages 中不存在 id=${id}`);
    return mapLanguage(updated[0]);
  }

  async delete(id: string): Promise<void> {
    const updated = rows(
      await this.client.from('languages').update({ active: false }).eq('id', id).eq('active', true).select('id'),
    );
    if (!updated.length) throw new Error(`删除失败: languages 中不存在 id=${id}`);
  }
}

class PlatformRegionRepository implements RegionRepository {
  constructor(private readonly client: any) {}

  async listAll(): Promise<RegionRow[]> {
    const found = rows(await this.client.from('regions').select(REGION_COLS).limit(READ_LIMIT));
    const list = found.map(mapRegion);
    list.sort(compareSortOrderAsc);
    return list;
  }

  async findById(id: string): Promise<RegionRow | null> {
    const found = rows(await this.client.from('regions').select(REGION_COLS).eq('id', id).limit(1));
    return found.length ? mapRegion(found[0]) : null;
  }
}

class PlatformCollectionItemRepository implements CollectionItemRepository {
  constructor(private readonly client: any) {}

  private async allItems(): Promise<CollectionItemRow[]> {
    const found = rows(await this.client.from('collection_items').select(ITEM_COLS).limit(READ_LIMIT));
    return found.map(mapItem);
  }

  async insert(row: NewCollectionItemRow): Promise<CollectionItemRow> {
    const nowIso = new Date().toISOString();
    const created: CollectionItemRow = { ...structuredClone(row), id: crypto.randomUUID(), createdAt: nowIso, updatedAt: nowIso };
    assertItemConstraints(created);
    const inserted = rows(
      await this.client.from('collection_items').insert(this.toDbRow(created)).select(ITEM_COLS),
    );
    if (!inserted.length) throw new Error('database_error');
    return mapItem(inserted[0]);
  }

  private toDbRow(row: CollectionItemRow): Record<string, any> {
    return {
      id: row.id,
      title: row.title,
      summary: row.summary,
      content_type: row.contentType,
      media_type: row.mediaType ?? null,
      language_id: row.languageId,
      region_id: row.regionId,
      translation_zh: row.translationZh,
      subtitle_segments: row.subtitleSegments,
      culture_context: row.cultureContext,
      visual_type: row.visualType,
      private_audio_key: row.privateAudioKey,
      public_audio_url: row.publicAudioUrl,
      private_visual_key: row.privateVisualKey,
      public_visual_url: row.publicVisualUrl,
      audio_duration_seconds: row.audioDurationSeconds,
      recording_authorized: row.recordingAuthorized,
      submitter_id: row.submitterId,
      submitter_credit_mode: row.submitterCreditMode,
      submitter_public_name: row.submitterPublicName,
      status: row.status,
      visibility: row.visibility,
      featured: row.featured,
      published_at: row.publishedAt,
      created_at: row.createdAt,
      updated_at: row.updatedAt,
    };
  }

  async findById(id: string): Promise<CollectionItemRow | null> {
    const found = rows(
      await this.client.from('collection_items').select(ITEM_COLS).eq('id', id).limit(1),
    );
    return found.length ? mapItem(found[0]) : null;
  }

  async update(id: string, patch: UpdateCollectionItemPatch): Promise<CollectionItemRow> {
    const existing = await this.findById(id);
    if (!existing) throw new Error(`更新失败: collection_items 中不存在 id=${id}`);

    const merged: CollectionItemRow = {
      ...structuredClone(existing),
      ...Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)),
      updatedAt: new Date().toISOString(),
    } as CollectionItemRow;
    assertItemConstraints(merged);

    const dbPatch: Record<string, any> = { updated_at: merged.updatedAt };
    for (const [key, column] of Object.entries(ITEM_PATCH_COLUMNS)) {
      if (Object.prototype.hasOwnProperty.call(patch, key) && (patch as any)[key] !== undefined) {
        const value = (merged as any)[key];
        dbPatch[column] = column === 'media_type' && value === undefined ? null : value;
      }
    }

    const updated = rows(
      await this.client.from('collection_items').update(dbPatch).eq('id', id).select(ITEM_COLS),
    );
    if (!updated.length) throw new Error(`更新失败: collection_items 中不存在 id=${id}`);
    return mapItem(updated[0]);
  }

  async listBySubmitter(
    submitterId: string,
    status: ItemStatus | 'all',
    page: number,
    limit: number,
  ): Promise<PageResult<CollectionItemRow>> {
    const matched = (await this.allItems()).filter(
      (row) => row.submitterId === submitterId && (status === 'all' || row.status === status),
    );
    matched.sort(compareCreatedAtDesc);
    return paginateRows(matched, page, limit);
  }

  async listAdmin(query: AdminItemsQuery): Promise<PageResult<CollectionItemRow>> {
    const keyword = query.q ? query.q.trim().toLowerCase() : '';
    const all = await this.allItems();
    const languages = rows(await this.client.from('languages').select(LANGUAGE_COLS).eq('active', true).limit(READ_LIMIT)).map(mapLanguage);
    const regions = rows(await this.client.from('regions').select(REGION_COLS).limit(READ_LIMIT)).map(mapRegion);
    const languageMap = new Map(languages.map((row) => [row.id, row]));
    const regionMap = new Map(regions.map((row) => [row.id, row]));

    const matched = all.filter((row) => {
      if (query.status !== 'all' && row.status !== query.status) return false;
      if (query.type && row.contentType !== query.type) return false;
      if (query.languageId && row.languageId !== query.languageId) return false;
      if (query.regionId && row.regionId !== query.regionId) return false;
      if (query.featured !== undefined && row.featured !== query.featured) return false;
      if (keyword !== '') {
        const language = row.languageId ? languageMap.get(row.languageId) : undefined;
        const region = regionMap.get(row.regionId);
        const haystack = [row.title, row.summary, language ? language.name : '', region ? region.name : '']
          .join('\n')
          .toLowerCase();
        if (!haystack.includes(keyword)) return false;
      }
      return true;
    });

    if (query.sort === 'updated') matched.sort(compareUpdatedAtDesc);
    else if (query.sort === 'created') matched.sort(compareCreatedAtDesc);
    else matched.sort(compareCreatedAtAsc);

    return paginateRows(matched, query.page, query.limit);
  }

  async listForReview(
    status: ItemStatus | 'all',
    sort: 'oldest' | 'newest',
    page: number,
    limit: number,
  ): Promise<PageResult<CollectionItemRow>> {
    const matched = (await this.allItems()).filter(
      (row) => status === 'all' || row.status === status,
    );
    if (sort === 'oldest') matched.sort(compareCreatedAtAsc);
    else matched.sort(compareCreatedAtDesc);
    return paginateRows(matched, page, limit);
  }

  async listPublic(query: PublicCollectionsQuery): Promise<PageResult<CollectionItemRow>> {
    const keyword = query.q ? query.q.trim().toLowerCase() : '';
    const all = await this.allItems();
    const languages = rows(await this.client.from('languages').select(LANGUAGE_COLS).eq('active', true).limit(READ_LIMIT)).map(mapLanguage);
    const regions = rows(await this.client.from('regions').select(REGION_COLS).limit(READ_LIMIT)).map(mapRegion);
    const languageMap = new Map(languages.map((row) => [row.id, row]));
    const regionMap = new Map(regions.map((row) => [row.id, row]));

    const matched = all.filter((row) => {
      if (!isPublicItem(row)) return false;
      if (query.type && row.contentType !== query.type) return false;
      if (query.languageId && row.languageId !== query.languageId) return false;
      if (query.regionId && row.regionId !== query.regionId) return false;
      if (keyword !== '') {
        const titleMatched = row.title.toLowerCase().includes(keyword);
        const language = row.languageId ? languageMap.get(row.languageId) : undefined;
        const languageMatched = language ? language.name.toLowerCase().includes(keyword) : false;
        const region = regionMap.get(row.regionId);
        const regionMatched = region ? region.name.toLowerCase().includes(keyword) : false;
        if (!titleMatched && !languageMatched && !regionMatched) return false;
      }
      return true;
    });

    if (query.sort === 'featured') matched.sort(compareFeaturedThenPublishedDesc);
    else matched.sort(comparePublishedAtDesc);

    return paginateRows(matched, query.page, query.limit);
  }

  async listPublicFeatured(limit: number): Promise<CollectionItemRow[]> {
    return (await this.allItems())
      .filter((row) => isPublicItem(row) && row.featured)
      .sort(comparePublishedAtDesc)
      .slice(0, limit)
      .map((row) => structuredClone(row));
  }

  async listPublicLatest(limit: number): Promise<CollectionItemRow[]> {
    return (await this.allItems())
      .filter(isPublicItem)
      .sort(comparePublishedAtDesc)
      .slice(0, limit)
      .map((row) => structuredClone(row));
  }

  async listPublicRelated(item: CollectionItemRow, limit: number): Promise<CollectionItemRow[]> {
    return (await this.allItems())
      .filter((row) => {
        if (!isPublicItem(row) || row.id === item.id) return false;
        const sameLanguage = item.languageId !== null && row.languageId === item.languageId;
        const sameRegion = row.regionId === item.regionId;
        return sameLanguage || sameRegion;
      })
      .sort(comparePublishedAtDesc)
      .slice(0, limit)
      .map((row) => structuredClone(row));
  }

  async countPublicByRegion(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const row of await this.allItems()) {
      if (!isPublicItem(row)) continue;
      counts.set(row.regionId, (counts.get(row.regionId) ?? 0) + 1);
    }
    return counts;
  }

  async countPublicByLanguage(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const row of await this.allItems()) {
      if (!isPublicItem(row) || row.languageId === null) continue;
      counts.set(row.languageId, (counts.get(row.languageId) ?? 0) + 1);
    }
    return counts;
  }

  async countPublicByRegionLanguage(): Promise<Map<string, Map<string, number>>> {
    const counts = new Map<string, Map<string, number>>();
    for (const row of await this.allItems()) {
      if (!isPublicItem(row)) continue;
      const byLang = counts.get(row.regionId) ?? new Map<string, number>();
      const key = row.languageId ?? '';
      byLang.set(key, (byLang.get(key) ?? 0) + 1);
      counts.set(row.regionId, byLang);
    }
    return counts;
  }

  async countAllByStatus(): Promise<Record<ItemStatus, number>> {
    const counts: Record<ItemStatus, number> = {
      pending: 0,
      needs_changes: 0,
      published: 0,
      withdrawn: 0,
    };
    for (const row of await this.allItems()) counts[row.status] += 1;
    return counts;
  }

  async countBySubmitter(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const row of await this.allItems()) {
      counts.set(row.submitterId, (counts.get(row.submitterId) ?? 0) + 1);
    }
    return counts;
  }

  async countAllByLanguage(): Promise<Map<string, number>> {
    const counts = new Map<string, number>();
    for (const row of await this.allItems()) {
      if (row.languageId === null) continue;
      counts.set(row.languageId, (counts.get(row.languageId) ?? 0) + 1);
    }
    return counts;
  }
}

class PlatformReviewLogRepository implements ReviewLogRepository {
  constructor(private readonly client: any) {}

  async insert(row: NewReviewLogRow): Promise<ReviewLogRow> {
    if (row.action === 'return' && (!row.reason || row.reason.trim() === '')) {
      throw new Error('数据库约束违反: action=return 时 reason 不能为空');
    }
    const created = {
      id: crypto.randomUUID(),
      collection_item_id: row.collectionItemId,
      reviewer_id: row.reviewerId,
      action: row.action,
      reason: row.reason,
      from_status: row.fromStatus,
      to_status: row.toStatus,
      created_at: new Date().toISOString(),
    };
    const inserted = rows(await this.client.from('review_logs').insert(created).select(LOG_COLS));
    if (!inserted.length) throw new Error('database_error');
    return mapLog(inserted[0]);
  }

  private async allLogs(): Promise<ReviewLogRow[]> {
    return rows(await this.client.from('review_logs').select(LOG_COLS).limit(READ_LIMIT)).map(mapLog);
  }

  async listByItemId(collectionItemId: string): Promise<ReviewLogRow[]> {
    return (await this.allLogs())
      .filter((row) => row.collectionItemId === collectionItemId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  async findLatestByItemIds(collectionItemIds: string[]): Promise<Map<string, ReviewLogRow>> {
    const idSet = new Set(collectionItemIds);
    const latestMap = new Map<string, ReviewLogRow>();
    for (const row of await this.allLogs()) {
      if (!idSet.has(row.collectionItemId)) continue;
      const existing = latestMap.get(row.collectionItemId);
      if (!existing || row.createdAt >= existing.createdAt) {
        latestMap.set(row.collectionItemId, structuredClone(row));
      }
    }
    return latestMap;
  }
}

class PlatformDatabase implements Database {
  public readonly profiles: ProfileRepository;
  public readonly languages: LanguageRepository;
  public readonly regions: RegionRepository;
  public readonly items: CollectionItemRepository;
  public readonly reviewLogs: ReviewLogRepository;

  constructor(client: any) {
    this.profiles = new PlatformProfileRepository(client);
    this.languages = new PlatformLanguageRepository(client);
    this.regions = new PlatformRegionRepository(client);
    this.items = new PlatformCollectionItemRepository(client);
    this.reviewLogs = new PlatformReviewLogRepository(client);
  }

  async transaction<T>(fn: (tx: Database) => Promise<T>): Promise<T> {
    return fn(this);
  }
}

export function createPlatformDatabase(client: any): Database {
  return new PlatformDatabase(client);
}
