/**
 * 文件职责：实现私人藏馆业务逻辑（获取/切换公开状态、收藏/移出条目、公开藏馆访问）。
 */

import { getDb } from '../db/client.ts';
import type { ProfileRow } from '../db/types.ts';
import { AppError, ERROR_CODES, notFound } from '../http/errors.ts';
import type { ItemCard, MuseumPayload } from '../types.ts';
import { buildLanguageMap, buildRegionMap, toPublicItemCard } from './projections.ts';

async function buildMuseumPayload(profile: ProfileRow): Promise<MuseumPayload> {
  const db = await getDb();
  const ids = profile.collectionIds ?? [];
  const [languages, regions, ...itemRows] = await Promise.all([
    db.languages.listAll(),
    db.regions.listAll(),
    ...ids.map((id) => db.items.findById(id)),
  ]);

  const languageMap = buildLanguageMap(languages);
  const regionMap = buildRegionMap(regions);
  const items: ItemCard[] = [];

  for (let i = itemRows.length - 1; i >= 0; i--) {
    const row = itemRows[i];
    if (row && row.status === 'published' && row.visibility === 'public') {
      items.push(toPublicItemCard(row, languageMap, regionMap));
    }
  }

  return {
    displayName: profile.displayName,
    username: profile.username,
    isPublic: profile.collectionPublic === true,
    items,
  };
}

/**
 * 获取当前登录用户的私人藏馆。
 */
export async function getMyMuseum(userId: string): Promise<MuseumPayload> {
  const db = await getDb();
  const profile = await db.profiles.findById(userId);
  if (!profile) {
    throw notFound('用户不存在');
  }
  return buildMuseumPayload(profile);
}

/**
 * 切换当前用户私人藏馆的公开状态。
 */
export async function updateMyMuseumVisibility(
  userId: string,
  isPublic: boolean
): Promise<{ isPublic: boolean }> {
  const db = await getDb();
  const updated = await db.profiles.updateMuseum(userId, { collectionPublic: isPublic });
  return { isPublic: updated.collectionPublic === true };
}

/**
 * 检查指定公开藏品是否已收入当前用户的私人藏馆。
 */
export async function isItemInMyMuseum(
  userId: string,
  itemId: string
): Promise<{ saved: boolean }> {
  const db = await getDb();
  const profile = await db.profiles.findById(userId);
  if (!profile) {
    return { saved: false };
  }
  const ids = profile.collectionIds ?? [];
  return { saved: ids.includes(itemId) };
}

/**
 * 将已公开的收藏品收入当前用户的私人藏馆（幂等）。
 */
export async function addItemToMyMuseum(
  userId: string,
  itemId: string
): Promise<{ saved: boolean }> {
  const db = await getDb();
  const [profile, item] = await Promise.all([
    db.profiles.findById(userId),
    db.items.findById(itemId),
  ]);

  if (!profile) {
    throw notFound('用户不存在');
  }
  if (!item || item.status !== 'published' || item.visibility !== 'public') {
    throw notFound('内容不存在或尚未公开');
  }

  const ids = [...(profile.collectionIds ?? [])];
  if (!ids.includes(itemId)) {
    ids.push(itemId);
    await db.profiles.updateMuseum(userId, { collectionIds: ids });
  }

  return { saved: true };
}

/**
 * 从当前用户的私人藏馆移出指定收藏品（幂等）。
 */
export async function removeItemFromMyMuseum(
  userId: string,
  itemId: string
): Promise<{ saved: boolean }> {
  const db = await getDb();
  const profile = await db.profiles.findById(userId);
  if (!profile) {
    throw notFound('用户不存在');
  }

  const ids = (profile.collectionIds ?? []).filter((id) => id !== itemId);
  await db.profiles.updateMuseum(userId, { collectionIds: ids });

  return { saved: false };
}

/**
 * 按用户名获取公开的私人藏馆。
 */
export async function getPublicMuseumByUsername(username: string): Promise<MuseumPayload> {
  const db = await getDb();
  const profile = await db.profiles.findByUsername(username);
  if (!profile || profile.collectionPublic !== true) {
    throw new AppError(404, ERROR_CODES.MUSEUM_PRIVATE, '这座藏馆尚未公开');
  }
  return buildMuseumPayload(profile);
}
