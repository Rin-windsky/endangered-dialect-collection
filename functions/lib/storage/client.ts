import type { StorageGateway } from './types.ts';

let gateway: StorageGateway | null = null;

export function setStorage(instance: StorageGateway): void {
  gateway = instance;
}

export function getStorage(): StorageGateway {
  if (!gateway) throw new Error('storage_not_configured');
  return gateway;
}
