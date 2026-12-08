import { StoredObjectModel } from '../models/storedObject.model.js';
import type { StorageProvider } from './storage.js';

export interface OrphanCleanupResult {
  inspected: number;
  cleaned: number;
  failed: number;
}

/**
 * Cleans up abandoned PENDING_UPLOAD StoredObject records older than maxAgeMs
 * by deleting any uploaded artifact from the backing StorageProvider and
 * marking the metadata record FAILED + soft-deleted.
 */
export async function cleanupOrphanedStoredObjects(
  storage: StorageProvider,
  options: { maxAgeMs?: number; batchSize?: number; now?: Date } = {},
): Promise<OrphanCleanupResult> {
  const maxAgeMs = options.maxAgeMs ?? 60 * 60 * 1000; // 1 hour default
  const batchSize = options.batchSize ?? 100;
  const now = options.now ?? new Date();
  const cutoff = new Date(now.getTime() - maxAgeMs);

  const orphans = await StoredObjectModel.find(
    {
      scanStatus: 'PENDING_UPLOAD',
      deletedAt: null,
      createdAt: { $lt: cutoff },
    },
    null,
    { bypassTenantCheck: true },
  )
    .limit(batchSize)
    .exec();

  let cleaned = 0;
  let failed = 0;

  for (const obj of orphans) {
    try {
      await storage.deleteObject({
        objectKey: obj.objectKey,
        cloudinaryPublicId: obj.cloudinaryPublicId ?? obj.objectKey,
        resourceType: obj.resourceType,
        deliveryType: obj.deliveryType,
      });
      await StoredObjectModel.updateOne(
        { _id: obj._id, userId: obj.userId },
        {
          $set: {
            scanStatus: 'FAILED',
            scannedAt: now,
            deletedAt: now,
          },
        },
      );
      cleaned += 1;
    } catch {
      failed += 1;
    }
  }

  return {
    inspected: orphans.length,
    cleaned,
    failed,
  };
}
