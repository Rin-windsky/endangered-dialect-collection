/**
 * 文件职责：合并「新数据」与原始包中的方言种子，复制媒体到 public/mock 并生成 lib/mock/dialect-samples.json。
 * 用法：node scripts/import-seed-packs.mjs
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_ROOT = path.resolve(SCRIPT_DIR, "..");
const PROJECT_ROOT = path.resolve(FRONTEND_ROOT, "..");
const MOCK_PUBLIC = path.join(FRONTEND_ROOT, "public", "mock");
const DATA_FILE = path.join(FRONTEND_ROOT, "lib", "mock", "dialect-samples.json");

const PACKS = [
  { key: "qa24", dir: path.join(PROJECT_ROOT, "新数据", "seeds") },
  { key: "pack12", dir: path.join(PROJECT_ROOT, "新数据", "dialect-seeds-pack (1)", "seeds") },
  { key: "base6", dir: path.join(PROJECT_ROOT, "dialect-seeds-pack", "seeds") },
];

const PROVINCE_SLUGS = {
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

// seed.ts 中已有基础方言选项，这里沿用既有 ID，且不再重复生成同名语言
const BASE_LANGUAGES = {
  闽东语: "lang-mindong",
  客家话: "lang-hakka",
  粤语: "lang-yue",
  "晋语（陕北）": "lang-jin",
  "吴语（温州）": "lang-wu",
};
const BASE_LANGUAGE_IDS = {
  ...BASE_LANGUAGES,
  吴语: "lang-wu-generic",
  北京官话: "lang-beijing",
  闽南语: "lang-minnan",
};
const BASE_LANGUAGE_COUNT = 5;

function copyAsset(sourceDir, fileName, destDir, packKey) {
  fs.mkdirSync(destDir, { recursive: true });
  const source = path.join(sourceDir, fileName);
  if (!fs.existsSync(source)) {
    throw new Error(`缺少媒体文件：${source}`);
  }
  let targetName = fileName;
  let target = path.join(destDir, targetName);
  if (fs.existsSync(target) && fs.statSync(target).size !== fs.statSync(source).size) {
    targetName = `${packKey}--${fileName}`;
    target = path.join(destDir, targetName);
  }
  if (!fs.existsSync(target) || fs.statSync(target).size !== fs.statSync(source).size) {
    fs.copyFileSync(source, target);
  }
  return targetName;
}

function normalizeSubtitles(segments) {
  if (!Array.isArray(segments) || segments.length === 0) return null;
  return segments
    .filter((segment) => segment && typeof segment.start === "number" && segment.text)
    .sort((a, b) => a.start - b.start)
    .map((segment) => ({
      start: segment.start,
      ...(typeof segment.end === "number" ? { end: segment.end } : {}),
      text: String(segment.text),
      ...(segment.translation ? { translation: String(segment.translation) } : {}),
    }));
}

const merged = new Map();
let generatedAt = "";

for (const pack of PACKS) {
  const file = path.join(pack.dir, "dialect-samples.json");
  if (!fs.existsSync(file)) {
    console.warn(`[import] 跳过不存在的包：${file}`);
    continue;
  }
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  if (data.generatedAt && data.generatedAt > generatedAt) generatedAt = data.generatedAt;
  for (const item of data.items ?? []) {
    if (merged.has(item.slug)) continue; // 先处理的包优先级更高
    merged.set(item.slug, { item, packKey: pack.key, packDir: pack.dir });
  }
  console.log(`[import] ${pack.key}: ${data.items?.length ?? 0} 条`);
}

const languageNames = [];
const languageIds = {};
for (const { item } of merged.values()) {
  if (languageNames.includes(item.languageName)) continue;
  languageNames.push(item.languageName);
  languageIds[item.languageName] =
    BASE_LANGUAGE_IDS[item.languageName] ?? `lang-pack-${languageNames.length}`;
}

const items = [];
for (const { item, packKey, packDir } of merged.values()) {
  const regionId = PROVINCE_SLUGS[item.regionName]
    ? `region-${PROVINCE_SLUGS[item.regionName]}`
    : null;
  if (!regionId) throw new Error(`未识别的地区：${item.slug} → ${item.regionName}`);

  const audioName = copyAsset(
    path.join(packDir, "audio"),
    item.audio.fileName,
    path.join(MOCK_PUBLIC, "audio"),
    packKey,
  );

  let visual = null;
  if (item.visual) {
    const visualName = copyAsset(
      path.join(packDir, item.visual.type === "video" ? "videos" : "images"),
      item.visual.fileName,
      path.join(MOCK_PUBLIC, "visuals"),
      packKey,
    );
    visual = { type: item.visual.type, fileName: visualName };
  }

  items.push({
    slug: item.slug,
    title: item.title,
    summary: item.summary,
    contentType: item.contentType,
    languageId: languageIds[item.languageName],
    languageName: item.languageName,
    regionId,
    regionName: item.regionName,
    translationZh: item.translationZh ?? null,
    cultureContext: item.cultureContext ?? null,
    subtitleSegments: normalizeSubtitles(item.subtitleSegments),
    featured: Boolean(item.featured),
    mediaType: "audio",
    audio: {
      fileName: audioName,
      durationSeconds: item.audio.durationSeconds ?? null,
    },
    visual,
  });
}

const languages = languageNames
  .filter((name) => !(name in BASE_LANGUAGES))
  .map((name, index) => ({
    id: languageIds[name],
    name,
    sortOrder: BASE_LANGUAGE_COUNT + 1 + index,
  }));

const payload = {
  generatedAt: generatedAt || new Date().toISOString(),
  description: "合并「新数据」两套种子包与原始包后的 mock 收藏品清单",
  count: items.length,
  languages,
  items,
};

fs.writeFileSync(DATA_FILE, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(`[import] 完成：${items.length} 条，${languages.length} 种方言 → ${DATA_FILE}`);
