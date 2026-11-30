import { CONTENT_TYPES, SUBMITTER_CREDIT_MODES, VISUAL_TYPES } from '../constants.ts';
import { validationError } from '../http/errors.ts';
import type { ContentType, SubmitterCreditMode, VisualType } from '../types.ts';
import { isUuid } from './common.ts';

export type SubmissionAudioInput = { path: string; durationSeconds?: number | null };
export type SubmissionVisualInput = { type: VisualType; path: string };
export type SubmissionCredit = { mode: SubmitterCreditMode; name?: string | null };
export type SubmissionSegment = {
  start: number;
  end?: number;
  text: string;
  translation?: string;
};

export type CreateSubmissionInput = {
  title: string;
  summary: string;
  contentType: ContentType;
  mediaType?: 'audio' | 'video';
  languageId?: string | null;
  languageName?: string | null;
  regionId: string;
  translationZh?: string | null;
  cultureContext?: string | null;
  subtitleSegments?: SubmissionSegment[] | null;
  submitterCredit?: SubmissionCredit;
  recordingAuthorized: true;
  audio: SubmissionAudioInput;
  visual?: SubmissionVisualInput | null;
};

export type PatchSubmissionInput = {
  title?: string;
  summary?: string;
  contentType?: ContentType;
  mediaType?: 'audio' | 'video';
  languageId?: string | null;
  languageName?: string | null;
  regionId?: string;
  translationZh?: string | null;
  cultureContext?: string | null;
  subtitleSegments?: SubmissionSegment[] | null;
  submitterCredit?: SubmissionCredit | null;
  recordingAuthorized?: true;
  audio?: SubmissionAudioInput;
  visual?: SubmissionVisualInput | null;
};

function field(message: string, key: string): never {
  throw validationError({ [key]: message }, '请检查表单');
}

function requiredText(value: unknown, key: string, label: string, min: number, max: number): string {
  if (typeof value !== 'string') field(`${label}不能为空`, key);
  const text = (value as string).trim();
  if (text.length < min) field(min === 1 ? `${label}不能为空` : `${label}至少 ${min} 个字`, key);
  if (text.length > max) field(`${label}最多 ${max} 个字`, key);
  return text;
}

function optionalText(
  value: unknown,
  key: string,
  label: string,
  max: number,
): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') field(`请检查${label}`, key);
  const text = (value as string).trim();
  if (text === '') return null;
  if (text.length > max) field(`${label}最多 ${max} 字`, key);
  return text;
}

function optionalUuid(value: unknown, key: string, label: string): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (!isUuid(value)) field(`${label}格式无效`, key);
  return value;
}

function requiredUuid(value: unknown, key: string, label: string): string {
  if (!isUuid(value)) field(`${label}格式无效`, key);
  return value;
}

function parseAudio(value: unknown, key: string): SubmissionAudioInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) field('音频路径不能为空', key);
  const input = value as Record<string, unknown>;
  if (typeof input.path !== 'string') field('音频路径不能为空', key);
  const path = (input.path as string).trim();
  if (path === '') field('音频路径不能为空', key);

  let durationSeconds: number | null | undefined;
  if (input.durationSeconds !== undefined) {
    if (input.durationSeconds === null) {
      durationSeconds = null;
    } else {
      if (typeof input.durationSeconds !== 'number' || !Number.isFinite(input.durationSeconds)) {
        field('音频时长必须是数字', key);
      }
      if (!Number.isInteger(input.durationSeconds)) field('音频时长必须是整数', key);
      if ((input.durationSeconds as number) <= 0) field('音频时长必须大于 0', key);
      durationSeconds = input.durationSeconds as number;
    }
  }

  return { path, durationSeconds };
}

function parseVisual(value: unknown, key: string): SubmissionVisualInput | null {
  if (value === null) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value)) field('请检查主视觉', key);
  const input = value as Record<string, unknown>;
  if (!(VISUAL_TYPES as readonly string[]).includes(input.type as string)) {
    field('主视觉类型必须是 image 或 video', key);
  }
  if (typeof input.path !== 'string') field('主视觉路径不能为空', key);
  const path = (input.path as string).trim();
  if (path === '') field('主视觉路径不能为空', key);
  return { type: input.type as VisualType, path };
}

function parseCredit(value: unknown): SubmissionCredit {
  if (!value || typeof value !== 'object' || Array.isArray(value)) field('署名方式无效', 'submitterCredit');
  const credit = value as Record<string, unknown>;
  if (!(SUBMITTER_CREDIT_MODES as readonly string[]).includes(credit.mode as string)) {
    field('署名方式无效', 'submitterCredit');
  }

  let name: string | null | undefined;
  if (credit.name !== undefined) {
    if (credit.name !== null && typeof credit.name !== 'string') {
      field('公开署名格式不正确', 'submitterCredit');
    }
    name = credit.name === null ? null : (credit.name as string).trim();
    if (name !== null && name.length > 30) field('公开署名最多 30 个字', 'submitterCredit');
  }

  if (credit.mode === 'nickname') {
    if (!name) field('昵称署名模式下必须填写公开名称', 'submitterCredit');
  } else if (name !== undefined && name !== null) {
    field('匿名模式下不能填写公开名称', 'submitterCredit');
  }

  return { mode: credit.mode as SubmitterCreditMode, name };
}

function parseSegments(value: unknown): SubmissionSegment[] | null {
  if (value === null) return null;
  if (!Array.isArray(value)) field('字幕格式不正确', 'subtitleSegments');
  if (value.length > 200) field('字幕最多 200 条', 'subtitleSegments');

  const segments: SubmissionSegment[] = [];
  let previousStart: number | null = null;
  for (let index = 0; index < value.length; index += 1) {
    const item = value[index];
    const key = `subtitleSegments.${index}`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      field('字幕格式不正确', key);
    }
    const record = item as Record<string, unknown>;

    if (typeof record.start !== 'number' || !Number.isFinite(record.start)) {
      field('字幕开始时间必须是数字', `${key}.start`);
    }
    const start = record.start as number;
    if (start < 0) field('字幕开始时间不能小于 0', `${key}.start`);
    if (previousStart !== null && start <= previousStart) {
      field('字幕开始时间必须严格递增', `${key}.start`);
    }

    let end: number | undefined;
    if (record.end !== undefined) {
      if (typeof record.end !== 'number' || !Number.isFinite(record.end)) {
        field('字幕结束时间必须是数字', `${key}.end`);
      }
      end = record.end as number;
      if (end < 0) field('字幕结束时间不能小于 0', `${key}.end`);
      if (end <= start) field('字幕结束时间必须大于开始时间', `${key}.end`);
    }

    if (typeof record.text !== 'string') field('字幕原文不能为空', `${key}.text`);
    const text = (record.text as string).trim();
    if (text === '') field('字幕原文不能为空', `${key}.text`);
    if (text.length > 500) field('单句字幕最多 500 字', `${key}.text`);

    let translation: string | undefined;
    if (record.translation !== undefined) {
      if (typeof record.translation !== 'string') field('请检查字幕译文', `${key}.translation`);
      translation = (record.translation as string).trim();
      if (translation.length > 500) field('单句字幕译文最多 500 字', `${key}.translation`);
    }

    segments.push({ start, end, text, translation });
    previousStart = start;
  }

  return segments;
}

function parseContentType(value: unknown, optional: boolean): ContentType | undefined {
  if (value === undefined && optional) return undefined;
  if (!(CONTENT_TYPES as readonly string[]).includes(value as string)) {
    field('不支持的内容类型', 'contentType');
  }
  return value as ContentType;
}

function parseMediaType(value: unknown, optional: boolean): 'audio' | 'video' | undefined {
  if (value === undefined && optional) return undefined;
  if (value !== 'audio' && value !== 'video') field('内容形式必须是 audio 或 video', 'mediaType');
  return value;
}

function parseLanguageName(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== 'string') field('方言名称格式无效', 'languageName');
  const name = (value as string).trim();
  if (name === '') field('方言名称不能为空', 'languageName');
  if (name.length > 20) field('方言名称最多 20 个字', 'languageName');
  return name;
}

export function parseCreateSubmissionInput(body: unknown): CreateSubmissionInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) field('请检查表单', 'title');
  const input = body as Record<string, unknown>;

  const title = requiredText(input.title, 'title', '标题', 2, 80);
  const summary = requiredText(input.summary, 'summary', '内容说明', 1, 2000);
  const contentType = parseContentType(input.contentType, false) as ContentType;
  const mediaType = parseMediaType(input.mediaType, true);
  const languageId = optionalUuid(input.languageId, 'languageId', '方言 ID');
  const languageName = parseLanguageName(input.languageName);
  const regionId = requiredUuid(input.regionId, 'regionId', '地区 ID');
  const translationZh = optionalText(input.translationZh, 'translationZh', '普通话释义', 5000);
  const cultureContext = optionalText(input.cultureContext, 'cultureContext', '文化背景', 5000);
  const subtitleSegments = input.subtitleSegments === undefined
    ? undefined
    : parseSegments(input.subtitleSegments);
  const submitterCredit = input.submitterCredit === undefined
    ? undefined
    : parseCredit(input.submitterCredit);

  if (input.recordingAuthorized !== true) field('请勾选内容授权声明', 'recordingAuthorized');
  const audio = parseAudio(input.audio, 'audio');
  const visual = input.visual === undefined ? undefined : parseVisual(input.visual, 'visual');

  return {
    title,
    summary,
    contentType,
    mediaType,
    languageId,
    languageName,
    regionId,
    translationZh,
    cultureContext,
    subtitleSegments,
    submitterCredit,
    recordingAuthorized: true,
    audio,
    visual,
  };
}

export function parsePatchSubmissionInput(body: unknown): PatchSubmissionInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) field('请检查表单', 'title');
  const input = body as Record<string, unknown>;
  const patch: PatchSubmissionInput = {};

  if (input.title !== undefined) patch.title = requiredText(input.title, 'title', '标题', 2, 80);
  if (input.summary !== undefined) {
    patch.summary = requiredText(input.summary, 'summary', '内容说明', 1, 2000);
  }
  if (input.contentType !== undefined) {
    patch.contentType = parseContentType(input.contentType, false) as ContentType;
  }
  if (input.mediaType !== undefined) patch.mediaType = parseMediaType(input.mediaType, false);
  if (input.languageId !== undefined) {
    patch.languageId = optionalUuid(input.languageId, 'languageId', '方言 ID');
  }
  if (input.languageName !== undefined) patch.languageName = parseLanguageName(input.languageName);
  if (input.regionId !== undefined) patch.regionId = requiredUuid(input.regionId, 'regionId', '地区 ID');
  if (input.translationZh !== undefined) {
    patch.translationZh = optionalText(input.translationZh, 'translationZh', '普通话释义', 5000);
  }
  if (input.cultureContext !== undefined) {
    patch.cultureContext = optionalText(input.cultureContext, 'cultureContext', '文化背景', 5000);
  }
  if (input.subtitleSegments !== undefined) {
    patch.subtitleSegments = parseSegments(input.subtitleSegments);
  }
  if (input.submitterCredit !== undefined) {
    patch.submitterCredit = input.submitterCredit === null ? null : parseCredit(input.submitterCredit);
  }
  if (input.recordingAuthorized !== undefined) {
    if (input.recordingAuthorized !== true) field('请勾选内容授权声明', 'recordingAuthorized');
    patch.recordingAuthorized = true;
  }
  if (input.audio !== undefined) patch.audio = parseAudio(input.audio, 'audio');
  if (input.visual !== undefined) patch.visual = parseVisual(input.visual, 'visual');

  return patch;
}
