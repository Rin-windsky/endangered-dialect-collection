import { notFound, statusConflict } from '../http/errors.ts';
import type { CollectionItemRow } from '../db/types.ts';
import type { ItemStatus, User } from '../types.ts';

export function requireOwner(item: CollectionItemRow, user: User): void {
  if (item.submitterId !== user.id) {
    throw notFound();
  }
}

export function requireStatus(item: CollectionItemRow, allowedStatuses: readonly ItemStatus[]): void {
  if (!allowedStatuses.includes(item.status)) {
    throw statusConflict(`当前状态（${item.status}）不允许此操作`);
  }
}
