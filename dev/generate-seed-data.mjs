// 生成 functions/seed-data.ts：把前端内置样本转换为后端行数据（固定 ID，媒体走静态 /mock 路径）。
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

const ROOT = path.resolve(import.meta.dirname, "..");
const samples = JSON.parse(
  fs.readFileSync(path.join(ROOT, "frontend/lib/mock/dialect-samples.json"), "utf8"),
);

const REGIONS = [
  "北京市","天津市","河北省","山西省","内蒙古自治区","辽宁省","吉林省","黑龙江省",
  "上海市","江苏省","浙江省","安徽省","福建省","江西省","山东省","河南省","湖北省",
  "湖南省","广东省","广西壮族自治区","海南省","重庆市","四川省","贵州省","云南省",
  "西藏自治区","陕西省","甘肃省","青海省","宁夏回族自治区","新疆维吾尔自治区",
  "台湾省","香港特别行政区","澳门特别行政区",
];
const INITIAL_LANGUAGES = ["闽南语", "粤语", "吴语", "北京官话", "客家话"];

function stableUuid(seed) {
  const hex = createHash("sha256").update(seed).digest("hex");
  const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

const regions = REGIONS.map((name, index) => ({
  id: stableUuid(`dialect-region:${name}`),
  name,
  mapKey: name,
  sortOrder: index + 1,
}));

const languageNames = [...INITIAL_LANGUAGES];
for (const item of samples.items) {
  if (!languageNames.includes(item.languageName)) languageNames.push(item.languageName);
}
const languages = languageNames.map((name, index) => ({
  id: stableUuid(`dialect-language:${name}`),
  name,
  sortOrder: index + 1,
}));

const languageByName = new Map(languages.map((row) => [row.name, row]));
const regionByName = new Map(regions.map((row) => [row.name, row]));
const baseMs = Date.parse(samples.generatedAt) || Date.parse("2026-11-28T16:45:54.772Z");

const items = samples.items.map((entry, index) => {
  const language = languageByName.get(entry.languageName);
  const region = regionByName.get(entry.regionName);
  if (!language || !region) throw new Error(`未匹配方言或地区: ${entry.slug}`);
  const publishedAt = new Date(baseMs - index * 60_000).toISOString();
  const audioUrl = `/mock/audio/${entry.audio.fileName}`;
  const visualUrl = entry.visual ? `/mock/visuals/${entry.visual.fileName}` : null;
  return {
    id: stableUuid(`dialect-seed:${entry.slug}`),
    title: entry.title,
    summary: entry.summary,
    contentType: entry.contentType,
    mediaType: entry.mediaType ?? "audio",
    languageId: language.id,
    regionId: region.id,
    translationZh: entry.translationZh ?? null,
    subtitleSegments: entry.subtitleSegments?.length ? entry.subtitleSegments : null,
    cultureContext: entry.cultureContext ?? null,
    visualType: entry.visual?.type ?? null,
    privateAudioKey: audioUrl,
    publicAudioUrl: audioUrl,
    privateVisualKey: visualUrl,
    publicVisualUrl: visualUrl,
    audioDurationSeconds: entry.audio.durationSeconds ?? null,
    recordingAuthorized: true,
    submitterId: stableUuid("dialect-user:seed_archive"),
    submitterCreditMode: "anonymous",
    submitterPublicName: null,
    status: "published",
    visibility: "public",
    featured: Boolean(entry.featured),
    publishedAt,
    createdAt: publishedAt,
    updatedAt: publishedAt,
  };
});

const archive = {
  id: stableUuid("dialect-user:seed_archive"),
  username: "seed_archive",
  passwordHash: "disabled",
  displayName: "乡音档案",
  role: "contributor",
  collectionPublic: false,
  collectionIds: [],
  createdAt: "2026-11-24T13:01:45.000Z",
};

const body = `// 由 dev/generate-seed-data.mjs 生成，请勿手改。
export const SEED_VERSION = "builtin:2026-11-28";
export const SEED_ARCHIVE = ${JSON.stringify(archive, null, 2)} as const;
export const SEED_LANGUAGES = ${JSON.stringify(languages, null, 2)} as const;
export const SEED_REGIONS = ${JSON.stringify(regions, null, 2)} as const;
export const SEED_ITEMS = ${JSON.stringify(items, null, 2)} as const;
`;
fs.writeFileSync(path.join(ROOT, "functions", "seed-data.ts"), body);
console.log(
  `generated functions/seed-data.ts: ${languages.length} languages, ${regions.length} regions, ${items.length} items, ${(body.length / 1024).toFixed(0)}KB`,
);
