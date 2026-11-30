// 平台对象存储适配：单一桶内用 private/ 与 public/ 前缀隔离。
import type {
  BucketName,
  ObjectLocation,
  SignedUploadResult,
  StorageGateway,
  StoredObjectMeta,
} from './types.ts';

const PREFIX: Record<BucketName, string> = {
  'private-uploads': 'private/',
  'public-media': 'public/',
};

const PUBLIC_MEDIA_BASE = '/functions/v1/app/media/';

function objectPath(bucket: BucketName, key: string): string {
  if (!key || key.startsWith('/') || key.includes('..')) {
    throw new Error('invalid_storage_key');
  }
  return PREFIX[bucket] + key;
}

function isNotFound(error: unknown): boolean {
  const value = error as { code?: string; status?: number; message?: string };
  return value?.code === 'storage_object_not_found'
    || value?.status === 404
    || /not[\s_-]?found/i.test(value?.message ?? '');
}

async function readBodySizeAndType(response: Response): Promise<StoredObjectMeta> {
  const mimeType = (response.headers.get('content-type') ?? 'application/octet-stream')
    .split(';')[0]
    .trim()
    .toLowerCase();
  const declared = Number(response.headers.get('content-length'));
  if (Number.isFinite(declared) && declared >= 0) {
    await response.body?.cancel().catch(() => {});
    return { sizeBytes: declared, mimeType };
  }

  const reader = response.body?.getReader();
  if (!reader) return { sizeBytes: 0, mimeType };
  let size = 0;
  const timer = setTimeout(() => { void reader.cancel().catch(() => {}); }, 15_000);
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 100 * 1024 * 1024) break;
    }
  } finally {
    clearTimeout(timer);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  return { sizeBytes: size, mimeType };
}

export function createPlatformStorage(platform: any): StorageGateway {
  return {
    async createSignedUploadUrl(bucket, key, spec): Promise<SignedUploadResult> {
      const signed = await platform.createSignedUploadUrl(objectPath(bucket, key), { upsert: false });
      return { uploadUrl: signed.signedUrl, token: '' };
    },

    async headObject(bucket, key): Promise<StoredObjectMeta | null> {
      try {
        const response = await platform.download(objectPath(bucket, key));
        if (!response.ok) {
          await response.body?.cancel().catch(() => {});
          return null;
        }
        return await readBodySizeAndType(response);
      } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
      }
    },

    async createSignedDownloadUrl(bucket, key, expiresInSeconds): Promise<string> {
      const signed = await platform.createSignedUrl(
        objectPath(bucket, key),
        Math.min(7200, Math.max(1, Math.floor(expiresInSeconds))),
      );
      return signed.signedUrl;
    },

    async copyObject(src: ObjectLocation, dest: ObjectLocation): Promise<void> {
      const response = await platform.download(objectPath(src.bucket, src.key));
      if (!response.ok) {
        await response.body?.cancel().catch(() => {});
        throw new Error('storage_source_missing');
      }
      const contentType = (response.headers.get('content-type') ?? 'application/octet-stream')
        .split(';')[0]
        .trim()
        .toLowerCase();
      const bytes = new Uint8Array(await response.arrayBuffer());
      await platform.upload(objectPath(dest.bucket, dest.key), bytes, {
        contentType,
        upsert: true,
      });
    },

    async deleteObject(bucket, key): Promise<void> {
      try {
        await platform.remove([objectPath(bucket, key)]);
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
    },

    getPublicUrl(key: string): string {
      if (!key || key.startsWith('/') || key.includes('..')) {
        throw new Error('invalid_storage_key');
      }
      const encoded = key.split('/').map((segment) => encodeURIComponent(segment)).join('/');
      return PUBLIC_MEDIA_BASE + encoded;
    },
  };
}
