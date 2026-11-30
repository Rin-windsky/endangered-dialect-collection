/**
 * 文件职责：实现管理端业务链路（总览、内容库、精选与下架、用户管理、方言字典）。
 */

import { hashPassword } from '../auth/password.ts';
import { getDb } from '../db/client.ts';
import type { CollectionItemRow, Database, ProfileRow } from '../db/types.ts';
import { notFound, statusConflict, usernameTaken, validationError } from '../http/errors.ts';
import { deletePublicMedia } from '../storage/publish.ts';
import type {
  AdminCollectionListItem,
  AdminLanguageListItem,
  AdminOverview,
  AdminUserListItem,
  ItemStatus,
  PaginatedResult,
  User,
} from '../types.ts';
import type {
  AdminCollectionsQueryInput,
  AdminCreateLanguageInput,
  AdminCreateUserInput,
  AdminUpdateLanguageInput,
} from '../validation/admin.ts';
import {
  buildLanguageMap,
  buildRegionMap,
  toAdminCollectionListItem,
} from './projections.ts';
import { transition } from './state-machine.ts';

async function loadAdminListItems(
  db: Database,
  rows: CollectionItemRow[]
): Promise<AdminCollectionListItem[]> {
  if (rows.length === 0) {
    return [];
  }

  const itemIds: string[] = [];
  for (const row of rows) {
    itemIds.push(row.id);
  }

  const [languages, regions, profiles, latestLogsMap] = await Promise.all([
    db.languages.listAll(),
    db.regions.listAll(),
    db.profiles.listAll(),
    db.reviewLogs.findLatestByItemIds(itemIds),
  ]);

  const languageMap = buildLanguageMap(languages);
  const regionMap = buildRegionMap(regions);
  const profileMap = new Map<string, ProfileRow>();
  for (const profile of profiles) {
    profileMap.set(profile.id, profile);
  }

  const items: AdminCollectionListItem[] = [];
  for (const row of rows) {
    const submitter = profileMap.get(row.submitterId);
    if (!submitter) {
      throw new Error(`数据完整性异常: 投稿 ${row.id} 的投稿者 ${row.submitterId} 不存在`);
    }
    items.push(
      toAdminCollectionListItem(row, languageMap, regionMap, submitter, latestLogsMap.get(row.id))
    );
  }
  return items;
}

/**
 * 查询管理端总览数据。
 * 输入：无。
 * 输出：AdminOverview（状态总量、地区/方言分布、待审核队列与最近更新）。
 * 业务规则：地区与方言分布按已发布内容统计，与公开地图口径保持一致。
 */
export async function getAdminOverview(): Promise<AdminOverview> {
  const db = await getDb();

  const [
    statusCounts,
    regionCounts,
    languageCounts,
    languages,
    regions,
    profiles,
    queuePage,
    recentPage,
    featuredRows,
  ] = await Promise.all([
    db.items.countAllByStatus(),
    db.items.countPublicByRegion(),
    db.items.countPublicByLanguage(),
    db.languages.listAll(),
    db.regions.listAll(),
    db.profiles.listAll(),
    db.items.listForReview('pending', 'oldest', 1, 5),
    db.items.listAdmin({ status: 'all', sort: 'updated', page: 1, limit: 6 }),
    db.items.listPublicFeatured(200),
  ]);

  const [queue, recent] = await Promise.all([
    loadAdminListItems(db, queuePage.rows),
    loadAdminListItems(db, recentPage.rows),
  ]);

  const regionNameMap = new Map<string, string>();
  for (const region of regions) {
    regionNameMap.set(region.id, region.name);
  }

  const byRegion: AdminOverview['byRegion'] = [];
  for (const [regionId, count] of regionCounts.entries()) {
    const name = regionNameMap.get(regionId);
    if (!name) {
      continue;
    }
    byRegion.push({ regionId, name, count });
  }
  byRegion.sort((a, b) => b.count - a.count);

  const languageNameMap = new Map<string, string>();
  for (const language of languages) {
    languageNameMap.set(language.id, language.name);
  }

  const byLanguage: AdminOverview['byLanguage'] = [];
  for (const [languageId, count] of languageCounts.entries()) {
    const name = languageNameMap.get(languageId);
    if (!name) {
      continue;
    }
    byLanguage.push({ languageId, name, count });
  }
  byLanguage.sort((a, b) => b.count - a.count);

  let reviewerCount = 0;
  for (const profile of profiles) {
    if (profile.role === 'reviewer') {
      reviewerCount += 1;
    }
  }

  const totalItems =
    statusCounts.pending +
    statusCounts.needs_changes +
    statusCounts.published +
    statusCounts.withdrawn;

  return {
    totals: {
      items: totalItems,
      published: statusCounts.published,
      pending: statusCounts.pending,
      needsChanges: statusCounts.needs_changes,
      withdrawn: statusCounts.withdrawn,
      featured: featuredRows.length,
      users: profiles.length,
      reviewers: reviewerCount,
      languages: languages.length,
      regions: regions.length,
      coveredRegions: byRegion.length,
    },
    byRegion,
    byLanguage,
    queue,
    recent,
  };
}

/**
 * 分页查询管理端内容库。
 * 输入：筛选与排序参数。
 * 输出：PaginatedResult<AdminCollectionListItem>。
 * 业务规则：不受公开性限制，附带投稿者账号与最近审核记录。
 */
export async function listAdminCollections(
  query: AdminCollectionsQueryInput
): Promise<PaginatedResult<AdminCollectionListItem>> {
  const db = await getDb();
  const pageResult = await db.items.listAdmin({
    q: query.q,
    status: query.status,
    type: query.type,
    languageId: query.languageId,
    regionId: query.regionId,
    featured: query.featured,
    sort: query.sort,
    page: query.page,
    limit: query.limit,
  });

  const items = await loadAdminListItems(db, pageResult.rows);

  return {
    items,
    total: pageResult.total,
    page: query.page,
    limit: query.limit,
  };
}

/**
 * 切换已发布内容的精选状态。
 * 输入：条目 ID 与目标精选状态。
 * 输出：{ id, featured }。
 * 业务规则：仅 published 状态可设为精选；取消精选不受状态限制。
 */
export async function setAdminFeatured(
  itemId: string,
  featured: boolean
): Promise<{ id: string; featured: boolean }> {
  const db = await getDb();
  const item = await db.items.findById(itemId);
  if (!item) {
    throw notFound();
  }
  if (featured && item.status !== 'published') {
    throw statusConflict('仅已发布内容可设为精选');
  }

  const updated = await db.items.update(item.id, { featured });
  return { id: updated.id, featured: updated.featured };
}

/**
 * 管理端下架已发布内容。
 * 输入：当前管理员 User、条目 ID、下架原因（2-200 字）。
 * 输出：{ id, status: 'withdrawn' }。
 * 业务规则：
 * 1. 仅 published 状态可下架，否则抛出 409。
 * 2. 先删除公开桶媒体，删除失败则不改数据库状态。
 * 3. 状态变为 withdrawn、可见性回到 private、清空公开 URL 并取消精选，同时追加 unpublish 审核日志。
 */
export async function unpublishAdminCollection(
  admin: User,
  itemId: string,
  reason: string
): Promise<{ id: string; status: ItemStatus }> {
  const db = await getDb();
  const item = await db.items.findById(itemId);
  if (!item) {
    throw notFound();
  }

  const nextStatus = transition('unpublish', item);
  await deletePublicMedia(item);

  await db.transaction(async (tx) => {
    await tx.items.update(item.id, {
      status: nextStatus,
      visibility: 'private',
      publicAudioUrl: null,
      publicVisualUrl: null,
      featured: false,
    });

    await tx.reviewLogs.insert({
      collectionItemId: item.id,
      reviewerId: admin.id,
      action: 'unpublish',
      reason,
      fromStatus: item.status,
      toStatus: nextStatus,
    });
  });

  return { id: item.id, status: nextStatus };
}

/**
 * 列出全部用户及其投稿数量。
 * 输入：无。
 * 输出：AdminUserListItem 数组（按创建时间倒序）。
 * 业务规则：仅管理端可见，不返回密码哈希。
 */
export async function listAdminUsers(): Promise<AdminUserListItem[]> {
  const db = await getDb();
  const [profiles, submissionCounts] = await Promise.all([
    db.profiles.listAll(),
    db.items.countBySubmitter(),
  ]);

  const items: AdminUserListItem[] = [];
  for (const profile of profiles) {
    items.push({
      id: profile.id,
      username: profile.username,
      displayName: profile.displayName,
      role: profile.role,
      createdAt: profile.createdAt,
      submissions: submissionCounts.get(profile.id) ?? 0,
    });
  }
  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return items;
}

/**
 * 由管理员创建账号（可指定角色）。
 * 输入：校验后的用户名、密码、昵称与角色。
 * 输出：新建用户的管理端视图。
 * 业务规则：用户名唯一，密码以 bcrypt 保存，昵称缺省等于用户名。
 */
export async function createAdminUser(input: AdminCreateUserInput): Promise<AdminUserListItem> {
  const db = await getDb();
  const existing = await db.profiles.findByUsername(input.username);
  if (existing) {
    throw usernameTaken();
  }

  const passwordHash = await hashPassword(input.password);
  const profile = await db.profiles.insert({
    username: input.username,
    passwordHash,
    displayName: input.displayName ?? input.username,
    role: input.role,
  });

  return {
    id: profile.id,
    username: profile.username,
    displayName: profile.displayName,
    role: profile.role,
    createdAt: profile.createdAt,
    submissions: 0,
  };
}

/**
 * 调整账号角色。
 * 输入：当前管理员 User、目标账号 ID、目标角色。
 * 输出：更新后的账号管理端视图。
 * 业务规则：
 * 1. 不允许修改自己的角色，避免误操作丢失管理权限。
 * 2. 不允许将最后一位管理员降级为投稿者。
 */
export async function updateAdminUserRole(
  actor: User,
  targetId: string,
  role: User['role']
): Promise<AdminUserListItem> {
  const db = await getDb();
  const target = await db.profiles.findById(targetId);
  if (!target) {
    throw notFound('账号不存在');
  }

  if (target.id === actor.id && role !== target.role) {
    throw validationError({ role: '不能修改自己的角色' });
  }

  if (target.role === 'reviewer' && role === 'contributor') {
    const profiles = await db.profiles.listAll();
    let reviewers = 0;
    for (const profile of profiles) {
      if (profile.role === 'reviewer') {
        reviewers += 1;
      }
    }
    if (reviewers <= 1) {
      throw statusConflict('至少需要保留一位管理员');
    }
  }

  const updated = await db.profiles.updateRole(target.id, role);
  const submissionCounts = await db.items.countBySubmitter();

  return {
    id: updated.id,
    username: updated.username,
    displayName: updated.displayName,
    role: updated.role,
    createdAt: updated.createdAt,
    submissions: submissionCounts.get(updated.id) ?? 0,
  };
}

/**
 * 管理员重设账号密码。
 * 输入：目标账号 ID 与新密码（8-72 位）。
 * 输出：{ id }。
 * 业务规则：账号不存在返回 404；密码以 bcrypt cost=12 哈希后保存。
 */
export async function resetAdminUserPassword(targetId: string, password: string): Promise<{ id: string }> {
  const db = await getDb();
  const target = await db.profiles.findById(targetId);
  if (!target) {
    throw notFound('账号不存在');
  }

  const passwordHash = await hashPassword(password);
  await db.profiles.updatePasswordHash(target.id, passwordHash);
  return { id: target.id };
}

/**
 * 列出方言字典及引用数量。
 * 输入：无。
 * 输出：AdminLanguageListItem 数组（按 sortOrder 升序）。
 * 业务规则：引用数量按全部投稿统计。
 */
export async function listAdminLanguages(): Promise<AdminLanguageListItem[]> {
  const db = await getDb();
  const [languages, counts] = await Promise.all([
    db.languages.listAll(),
    db.items.countAllByLanguage(),
  ]);

  const items: AdminLanguageListItem[] = [];
  for (const language of languages) {
    items.push({
      id: language.id,
      name: language.name,
      sortOrder: language.sortOrder,
      items: counts.get(language.id) ?? 0,
    });
  }
  return items;
}

/**
 * 新增方言字典项。
 * 输入：名称与可选排序值。
 * 输出：新建后的管理端字典项。
 * 业务规则：名称不可重复；排序值缺省追加到末尾。
 */
export async function createAdminLanguage(
  input: AdminCreateLanguageInput
): Promise<AdminLanguageListItem> {
  const db = await getDb();
  const languages = await db.languages.listAll();

  for (const language of languages) {
    if (language.name === input.name) {
      throw statusConflict('该方言已存在');
    }
  }

  let sortOrder = input.sortOrder;
  if (sortOrder === undefined) {
    let maxSortOrder = 0;
    for (const language of languages) {
      if (language.sortOrder > maxSortOrder) {
        maxSortOrder = language.sortOrder;
      }
    }
    sortOrder = maxSortOrder + 1;
  }

  const created = await db.languages.insert({ name: input.name, sortOrder });
  return {
    id: created.id,
    name: created.name,
    sortOrder: created.sortOrder,
    items: 0,
  };
}

/**
 * 修改方言字典项。
 * 输入：语言 ID、可选名称与排序值。
 * 输出：更新后的管理端字典项。
 * 业务规则：语言必须存在；名称不可与其他语言重复。
 */
export async function updateAdminLanguage(
  languageId: string,
  input: AdminUpdateLanguageInput
): Promise<AdminLanguageListItem> {
  const db = await getDb();
  const target = await db.languages.findById(languageId);
  if (!target) {
    throw notFound('方言不存在');
  }

  if (input.name !== undefined && input.name !== target.name) {
    const languages = await db.languages.listAll();
    for (const language of languages) {
      if (language.id !== languageId && language.name === input.name) {
        throw statusConflict('该方言已存在');
      }
    }
  }

  const patch: { name?: string; sortOrder?: number } = {};
  if (input.name !== undefined) {
    patch.name = input.name;
  }
  if (input.sortOrder !== undefined) {
    patch.sortOrder = input.sortOrder;
  }

  const updated = await db.languages.update(languageId, patch);
  const counts = await db.items.countAllByLanguage();

  return {
    id: updated.id,
    name: updated.name,
    sortOrder: updated.sortOrder,
    items: counts.get(updated.id) ?? 0,
  };
}

/**
 * 删除方言字典项。
 * 输入：语言 ID。
 * 输出：{ id }。
 * 业务规则：仍有收藏品引用该方言时拒绝删除，避免产生悬空外键。
 */
export async function deleteAdminLanguage(languageId: string): Promise<{ id: string }> {
  const db = await getDb();
  const target = await db.languages.findById(languageId);
  if (!target) {
    throw notFound('方言不存在');
  }

  const counts = await db.items.countAllByLanguage();
  if ((counts.get(languageId) ?? 0) > 0) {
    throw statusConflict('该方言下仍有收藏品，请先调整归类');
  }

  await db.languages.delete(languageId);
  return { id: languageId };
}