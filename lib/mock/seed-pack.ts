import samples from "./dialect-samples.json";
import type { ContentType, MediaType, VisualType } from "../types";
import type { MockItem, MockLanguage, MockProfile, MockReviewLog } from "./seed";

const ARCHIVE_ID = "profile-archive";

type PackVisual = { type: VisualType; fileName: string };

type PackEntry = {
  slug: string;
  title: string;
  summary: string;
  contentType: string;
  languageId: string;
  regionId: string;
  translationZh: string | null;
  cultureContext: string | null;
  subtitleSegments: MockItem["subtitleSegments"];
  featured: boolean;
  mediaType: MediaType;
  audio: { fileName: string; durationSeconds: number | null };
  visual: PackVisual | null;
};

export const seedPackLanguages: MockLanguage[] = samples.languages;

export const ARCHIVE_PROFILE: MockProfile = {
  id: ARCHIVE_ID,
  username: "seed_archive",
  password: "seed_archive_no_login",
  displayName: "乡音档案",
  role: "contributor",
  createdAt: "2026-11-24T13:01:45Z",
};

const baseMs = Date.parse(samples.generatedAt) || Date.parse("2026-11-24T13:01:45Z");

export const seedPackItems: MockItem[] = (samples.items as unknown as PackEntry[]).map((entry, index) => {
  const audioUrl = `/mock/audio/${entry.audio.fileName}`;
  const visualUrl = entry.visual ? `/mock/visuals/${entry.visual.fileName}` : null;
  const publishedAt = new Date(baseMs - index * 60_000).toISOString();

  return {
    id: `seed-${entry.slug}`,
    title: entry.title,
    summary: entry.summary,
    contentType: entry.contentType as ContentType,
    mediaType: entry.mediaType,
    languageId: entry.languageId,
    regionId: entry.regionId,
    translationZh: entry.translationZh,
    subtitleSegments: entry.subtitleSegments,
    cultureContext: entry.cultureContext,
    visualType: entry.visual?.type ?? null,
    privateAudioPath: audioUrl,
    publicAudioUrl: audioUrl,
    privateVisualPath: visualUrl,
    publicVisualUrl: visualUrl,
    audioDurationSeconds: entry.audio.durationSeconds,
    recordingAuthorized: true,
    submitterId: ARCHIVE_ID,
    submitterCreditMode: "anonymous",
    submitterPublicName: null,
    status: "published",
    visibility: "public",
    featured: entry.featured,
    publishedAt,
    createdAt: publishedAt,
    updatedAt: publishedAt,
  };
});

export const seedPackLogs: MockReviewLog[] = [];
