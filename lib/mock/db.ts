import { DEFAULT_ADMIN, createSeedDb, type MockDb, type MockItem, type MockProfile } from "./seed";
import { ARCHIVE_PROFILE, seedPackItems, seedPackLanguages, seedPackLogs } from "./seed-pack";

const DB_KEY = "xy_mock_db_v1";
const SESSION_KEY = "xy_mock_session_v1";

let cache: MockDb | null = null;

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

const LEGACY_FAKE_ITEM_IDS = new Set(
  Array.from({ length: 8 }, (_, index) => `item-${index + 1}`),
);
const LEGACY_FAKE_PROFILE_IDS = new Set(["profile-reviewer", "profile-linxi", "profile-yuan"]);

// 清理早期虚构示例内容，并把种子包里的真实录音与默认账号补齐。
function ensureSeedExtras(db: MockDb): boolean {
  let changed = false;

  const removedItemIds = new Set<string>();
  db.items = db.items.filter((item) => {
    if (!LEGACY_FAKE_ITEM_IDS.has(item.id)) return true;
    removedItemIds.add(item.id);
    return false;
  });
  if (removedItemIds.size > 0) {
    db.logs = db.logs.filter((log) => !removedItemIds.has(log.collectionItemId));
    changed = true;
  }

  const profileCount = db.profiles.length;
  db.profiles = db.profiles.filter((profile) => {
    if (!LEGACY_FAKE_PROFILE_IDS.has(profile.id)) return true;
    return db.items.some((item) => item.submitterId === profile.id);
  });
  if (db.profiles.length !== profileCount) changed = true;

  for (const profile of [DEFAULT_ADMIN, ARCHIVE_PROFILE]) {
    const exists = db.profiles.some(
      (row) =>
        row.id === profile.id || row.username.toLowerCase() === profile.username.toLowerCase(),
    );
    if (!exists) {
      db.profiles.push({ ...profile });
      changed = true;
    }
  }

  for (const language of seedPackLanguages) {
    const exists = db.languages.some((row) => row.id === language.id || row.name === language.name);
    if (!exists) {
      db.languages.push({ ...language });
      changed = true;
    }
  }

  for (const item of seedPackItems) {
    const existing = db.items.find((row) => row.id === item.id);
    if (!existing) {
      db.items.push({ ...item });
      changed = true;
      continue;
    }
    if (existing.submitterId !== ARCHIVE_PROFILE.id) continue;
    // 种子包更新后按最新文案与主视觉增强旧条目，但不覆盖状态、可见性与用户数据
    const enrich = {
      title: item.title,
      summary: item.summary,
      contentType: item.contentType,
      translationZh: item.translationZh,
      subtitleSegments: item.subtitleSegments,
      cultureContext: item.cultureContext,
      visualType: item.visualType,
      privateVisualPath: item.privateVisualPath,
      publicVisualUrl: item.publicVisualUrl,
      audioDurationSeconds: item.audioDurationSeconds,
      featured: item.featured,
      mediaType: item.mediaType,
      languageId: item.languageId,
      regionId: item.regionId,
    };
    const stale = (Object.keys(enrich) as (keyof typeof enrich)[]).some(
      (key) => JSON.stringify(existing[key]) !== JSON.stringify(enrich[key]),
    );
    if (stale) {
      Object.assign(existing, enrich);
      changed = true;
    }
  }

  for (const log of seedPackLogs) {
    if (!db.logs.some((row) => row.id === log.id)) {
      db.logs.push({ ...log });
      changed = true;
    }
  }

  for (const profile of db.profiles) {
    if (!Array.isArray(profile.collectionIds)) {
      profile.collectionIds = [];
      changed = true;
    }
    if (typeof profile.collectionPublic !== "boolean") {
      profile.collectionPublic = false;
      changed = true;
    }
  }

  return changed;
}

export function getDb(): MockDb {
  if (cache) return cache;
  if (!canUseStorage()) {
    cache = createSeedDb();
    return cache;
  }
  try {
    const raw = window.localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as MockDb;
      if (parsed && parsed.version === 1 && Array.isArray(parsed.items)) {
        cache = parsed;
        if (ensureSeedExtras(parsed)) {
          persist();
        }
        return cache;
      }
    }
  } catch {
    // fall through to reseed
  }
  cache = createSeedDb();
  persist();
  return cache;
}

export function persist(): void {
  if (!cache || !canUseStorage()) return;
  try {
    window.localStorage.setItem(DB_KEY, JSON.stringify(cache));
  } catch {
    // demo only: quota errors are non-fatal
  }
}

export function resetMockDb(): void {
  cache = createSeedDb();
  if (canUseStorage()) {
    window.localStorage.removeItem(SESSION_KEY);
    persist();
  }
}

export function getSessionUser(): MockProfile | null {
  if (!canUseStorage()) return null;
  const id = window.localStorage.getItem(SESSION_KEY);
  if (!id) return null;
  return getDb().profiles.find((profile) => profile.id === id) ?? null;
}

export function setSessionUser(userId: string): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(SESSION_KEY, userId);
}

export function clearSessionUser(): void {
  if (!canUseStorage()) return;
  window.localStorage.removeItem(SESSION_KEY);
}

export function findItem(id: string): MockItem | undefined {
  return getDb().items.find((item) => item.id === id);
}

export function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}