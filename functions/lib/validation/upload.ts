import { VISUAL_TYPES } from '../constants.ts';
import { validationError } from '../http/errors.ts';
import type { VisualType } from '../types.ts';

export type SignUploadFileInput = {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
};

export type SignUploadRequestInput = {
  audio: SignUploadFileInput;
  visual?: SignUploadFileInput & { type: VisualType };
};

function field(message: string, key: string): never {
  throw validationError({ [key]: message }, '请检查表单');
}

function parseFileMeta(value: any, key: string): SignUploadFileInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) field('文件信息不能为空', key);
  if (typeof value.fileName !== 'string') field('文件名不能为空', key);
  const fileName = value.fileName.trim();
  if (fileName.length < 1) field('文件名不能为空', key);
  if (fileName.length > 255) field('文件名过长', key);

  if (typeof value.mimeType !== 'string') field('MIME 类型不能为空', key);
  const mimeType = value.mimeType.trim();
  if (mimeType.length < 1) field('MIME 类型不能为空', key);
  if (mimeType.length > 128) field('MIME 类型过长', key);

  if (typeof value.sizeBytes !== 'number') field('文件大小必须是数字', key);
  if (!Number.isInteger(value.sizeBytes)) field('文件大小必须是整数', key);
  if (value.sizeBytes <= 0) field('文件大小必须大于 0', key);

  return { fileName, mimeType, sizeBytes: value.sizeBytes };
}

export function parseSignUploadInput(body: any): SignUploadRequestInput {
  if (!body || typeof body !== 'object' || Array.isArray(body)) field('请检查表单', 'audio');
  const audio = parseFileMeta(body.audio, 'audio');

  let visual: (SignUploadFileInput & { type: VisualType }) | undefined;
  if (body.visual !== undefined && body.visual !== null) {
    const meta = parseFileMeta(body.visual, 'visual');
    if (!(VISUAL_TYPES as readonly string[]).includes(body.visual.type)) {
      field('主视觉类型必须是 image 或 video', 'visual');
    }
    visual = { ...meta, type: body.visual.type as VisualType };
  }

  return { audio, visual };
}
