import type {
  ContentType,
  ItemStatus,
  MediaType,
  ReviewAction,
  SubtitleSegment,
  SubmitterCreditMode,
  VisualType,
} from "../types";
import { ARCHIVE_PROFILE, seedPackItems, seedPackLanguages, seedPackLogs } from "./seed-pack";

export type MockProfile = {
  id: string;
  username: string;
  password: string;
  displayName: string;
  role: "contributor" | "reviewer";
  createdAt: string;
  collectionIds?: string[];
  collectionPublic?: boolean;
};

export type MockLanguage = {
  id: string;
  name: string;
  sortOrder: number;
};

export type MockRegion = {
  id: string;
  name: string;
  mapKey: string;
  sortOrder: number;
};

export type MockItem = {
  id: string;
  title: string;
  summary: string;
  contentType: ContentType;
  mediaType?: MediaType;
  languageId: string | null;
  regionId: string;
  translationZh: string | null;
  subtitleSegments: SubtitleSegment[] | null;
  cultureContext: string | null;
  visualType: VisualType | null;
  privateAudioPath: string;
  publicAudioUrl: string | null;
  privateVisualPath: string | null;
  publicVisualUrl: string | null;
  audioDurationSeconds: number | null;
  recordingAuthorized: boolean;
  submitterId: string;
  submitterCreditMode: SubmitterCreditMode;
  submitterPublicName: string | null;
  status: ItemStatus;
  visibility: "private" | "public";
  featured: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MockReviewLog = {
  id: string;
  collectionItemId: string;
  reviewerId: string;
  action: ReviewAction;
  reason: string | null;
  fromStatus: ItemStatus;
  toStatus: ItemStatus;
  createdAt: string;
};

export type MockDb = {
  version: number;
  profiles: MockProfile[];
  languages: MockLanguage[];
  regions: MockRegion[];
  items: MockItem[];
  logs: MockReviewLog[];
};

const PROVINCES = [
  "北京市", "天津市", "河北省", "山西省", "内蒙古自治区", "辽宁省", "吉林省", "黑龙江省",
  "上海市", "江苏省", "浙江省", "安徽省", "福建省", "江西省", "山东省", "河南省",
  "湖北省", "湖南省", "广东省", "广西壮族自治区", "海南省", "重庆市", "四川省", "贵州省",
  "云南省", "西藏自治区", "陕西省", "甘肃省", "青海省", "宁夏回族自治区", "新疆维吾尔自治区",
  "台湾省", "香港特别行政区", "澳门特别行政区",
];

const PROVINCE_SLUGS: Record<string, string> = {
  北京市: "beijing", 天津市: "tianjin", 河北省: "hebei", 山西省: "shanxi",
  内蒙古自治区: "neimenggu", 辽宁省: "liaoning", 吉林省: "jilin", 黑龙江省: "heilongjiang",
  上海市: "shanghai", 江苏省: "jiangsu", 浙江省: "zhejiang", 安徽省: "anhui",
  福建省: "fujian", 江西省: "jiangxi", 山东省: "shandong", 河南省: "henan",
  湖北省: "hubei", 湖南省: "hunan", 广东省: "guangdong", 广西壮族自治区: "guangxi",
  海南省: "hainan", 重庆市: "chongqing", 四川省: "sichuan", 贵州省: "guizhou",
  云南省: "yunnan", 西藏自治区: "xizang", 陕西省: "shaanxi", 甘肃省: "gansu",
  青海省: "qinghai", 宁夏回族自治区: "ningxia", 新疆维吾尔自治区: "xinjiang",
  台湾省: "taiwan", 香港特别行政区: "hongkong", 澳门特别行政区: "macau",
};

export const seedRegions: MockRegion[] = PROVINCES.map((name, index) => ({
  id: `region-${PROVINCE_SLUGS[name]}`,
  name,
  mapKey: name,
  sortOrder: index,
}));

export const seedLanguages: MockLanguage[] = [
  { id: "lang-mindong", name: "闽东语", sortOrder: 1 },
  { id: "lang-hakka", name: "客家话", sortOrder: 2 },
  { id: "lang-yue", name: "粤语", sortOrder: 3 },
  { id: "lang-jin", name: "晋语（陕北）", sortOrder: 4 },
  { id: "lang-wu", name: "吴语（温州）", sortOrder: 5 },
  ...seedPackLanguages,
];

export const DEFAULT_ADMIN: MockProfile = {
  id: "profile-admin",
  username: "admin",
  password: "admin123",
  displayName: "青禾",
  role: "reviewer",
  createdAt: "2026-10-01T08:00:00Z",
};

export const seedProfiles: MockProfile[] = [
  { ...DEFAULT_ADMIN },
  {
    id: "profile-demo",
    username: "demo_user",
    password: "password123",
    displayName: "阿禾",
    role: "contributor",
    createdAt: "2026-10-20T09:30:00Z",
  },
  { ...ARCHIVE_PROFILE },
];

export const seedItems: MockItem[] = [...seedPackItems];

export const seedLogs: MockReviewLog[] = [...seedPackLogs];

export function createSeedDb(): MockDb {
  return {
    version: 1,
    profiles: structuredClone(seedProfiles).map((profile) => ({
      ...profile,
      collectionIds: [],
      collectionPublic: false,
    })),
    languages: structuredClone(seedLanguages),
    regions: structuredClone(seedRegions),
    items: structuredClone(seedItems),
    logs: structuredClone(seedLogs),
  };
}