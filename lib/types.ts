export type Role = "contributor" | "reviewer";
export type ItemStatus = "pending" | "needs_changes" | "published" | "withdrawn";
export type ContentType = "story" | "phrase" | "rhyme" | "proverb";
export type VisualType = "image" | "video";
export type MediaType = "audio" | "video";
export type SubmitterCreditMode = "anonymous" | "nickname";
export type ReviewAction = "publish" | "return" | "unpublish";

export type SubmitterCredit = {
  mode: SubmitterCreditMode;
  name: string | null;
};

export type LanguageRef = {
  id: string;
  name: string;
};

export type LanguageDetail = LanguageRef;

export type RegionRef = {
  id: string;
  name: string;
};

export type RegionDetail = RegionRef & {
  mapKey: string;
};

export type LanguageOption = LanguageRef & { count?: number };
export type RegionOption = RegionDetail & { count?: number };

export type ItemCard = {
  id: string;
  title: string;
  summary: string;
  contentType: ContentType;
  language: LanguageRef | null;
  region: RegionRef;
  audioUrl: string;
  mediaType: MediaType;
  visualType: VisualType | null;
  visualUrl: string | null;
  durationSeconds: number | null;
  submitterCredit: SubmitterCredit;
  featured: boolean;
  publishedAt: string;
};

export type ItemDetail = Omit<ItemCard, "language" | "region"> & {
  language: LanguageDetail | null;
  region: RegionDetail;
  translationZh: string | null;
  subtitleSegments: SubtitleSegment[];
  cultureContext: string | null;
  related: ItemCard[];
};

export type SubtitleSegment = {
  start: number;
  end?: number;
  text: string;
  translation?: string;
};

export type ReviewLog = {
  action: ReviewAction;
  reason: string | null;
  fromStatus: ItemStatus;
  toStatus: ItemStatus;
  createdAt: string;
};

export type User = {
  id: string;
  username: string;
  displayName: string;
  role: Role;
};

export type HomePayload = {
  featured: ItemCard[];
  latest: ItemCard[];
};

export type MuseumPayload = {
  displayName: string;
  username: string;
  isPublic: boolean;
  items: ItemCard[];
};

export type Paginated<T> = {
  items: T[];
  total: number;
  page: number;
  limit: number;
};

export type LastReview = {
  action: ReviewAction;
  reason: string | null;
  createdAt: string;
};

export type MySubmissionListItem = {
  id: string;
  title: string;
  status: ItemStatus;
  contentType: ContentType;
  region: RegionRef;
  visualType: VisualType | null;
  visualUrl: string | null;
  updatedAt: string;
  lastReview: LastReview | null;
};

export type SubmissionDetail = {
  id: string;
  title: string;
  summary: string;
  contentType: ContentType;
  status: ItemStatus;
  language: LanguageRef | null;
  region: RegionRef;
  translationZh: string | null;
  subtitleSegments: SubtitleSegment[];
  cultureContext: string | null;
  submitterCredit: SubmitterCredit;
  recordingAuthorized: boolean;
  featured: boolean;
  mediaType: MediaType;
  audio: {
    url: string;
    durationSeconds: number | null;
  };
  visual: {
    type: VisualType;
    url: string;
  } | null;
  logs: ReviewLog[];
  lastReview: LastReview | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
};

export type ReviewListItem = {
  id: string;
  title: string;
  status: ItemStatus;
  contentType: ContentType;
  region: RegionRef;
  submitter: {
    username: string;
    displayName: string;
  };
  createdAt: string;
  updatedAt: string;
  lastReview: LastReview | null;
};

export type ReviewDetail = SubmissionDetail & {
  submitter: {
    username: string;
    displayName: string;
  };
};

export type MapRegion = {
  regionId: string;
  name: string;
  mapKey: string;
  count: number;
};

export type MapLanguageStat = {
  languageId: string | null;
  name: string;
  count: number;
};

export type MapRegionStat = MapRegion & {
  languages: MapLanguageStat[];
};

export type MapOverview = {
  regions: MapRegionStat[];
  totals: { regions: number; items: number; languages: number };
};

export type AdminCollectionListItem = {
  id: string;
  title: string;
  status: ItemStatus;
  contentType: ContentType;
  language: LanguageRef | null;
  region: RegionRef;
  submitter: {
    username: string;
    displayName: string;
  };
  featured: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  lastReview: LastReview | null;
};

export type AdminOverview = {
  totals: {
    items: number;
    published: number;
    pending: number;
    needsChanges: number;
    withdrawn: number;
    featured: number;
    users: number;
    reviewers: number;
    languages: number;
    regions: number;
    coveredRegions: number;
  };
  byRegion: {
    regionId: string;
    name: string;
    count: number;
  }[];
  byLanguage: {
    languageId: string;
    name: string;
    count: number;
  }[];
  queue: AdminCollectionListItem[];
  recent: AdminCollectionListItem[];
};

export type AdminUserListItem = {
  id: string;
  username: string;
  displayName: string;
  role: Role;
  createdAt: string;
  submissions: number;
};

export type AdminLanguageListItem = LanguageRef & {
  sortOrder: number;
  items: number;
};

export type SubtitleInput = {
  start: number;
  text: string;
  end?: number;
};

export type SubmissionInput = {
  title: string;
  summary: string;
  contentType: ContentType;
  languageId: string | null;
  regionId: string;
  subtitleSegments?: SubtitleInput[] | null;
  translationZh?: string | null;
  cultureContext?: string | null;
  submitterCredit?: SubmitterCredit;
  recordingAuthorized: boolean;
  audio: {
    path: string;
    durationSeconds?: number | null;
  };
  visual?: {
    type: VisualType;
    path: string;
  } | null;
};

export type UploadFileInfo = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export type SignPayload = {
  audio: UploadFileInfo;
  visual?: UploadFileInfo & { type: VisualType };
};

export type SignedUpload = {
  path: string;
  uploadUrl: string;
  token?: string;
};

export type SignResponse = {
  audio: SignedUpload;
  visual?: SignedUpload;
};

export type ApiErrorBody = {
  error: {
    code: string;
    message: string;
    fields?: Record<string, string>;
  };
};