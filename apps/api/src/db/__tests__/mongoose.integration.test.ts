import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import mongoose from 'mongoose';
import { connectMongo, disconnectMongo, pingMongo } from '../connect.js';
import { assertParentOwned, ParentOwnershipError } from '../ownership.js';
import { TenantIsolationError } from '../tenantPlugin.js';
import { AccountPurgeJobModel } from '../../models/accountPurgeJob.model.js';
import { assertModelRegistryComplete, syncAllIndexes } from '../../models/registry.js';
import { StoredObjectModel } from '../../models/storedObject.model.js';
import { UserModel } from '../../models/user.model.js';
import { UserPreferencesModel } from '../../models/userPreferences.model.js';

describe('MongoDB + Mongoose replica-set foundation (F0.3)', () => {
  let replSet: MongoMemoryReplSet;

  beforeAll(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
    await connectMongo(replSet.getUri('mylife_os'), false);
    await syncAllIndexes();
  }, 120_000);

  afterAll(async () => {
    await disconnectMongo();
    if (replSet) {
      await replSet.stop();
    }
  });

  it('pings MongoDB and verifies TENANT_MODELS registry completeness', async () => {
    expect(await pingMongo()).toBe(true);
    expect(() => assertModelRegistryComplete()).not.toThrow();
  });

  it('rejects tenant queries missing userId and blocks $where operator', async () => {
    await expect(UserPreferencesModel.findOne({})).rejects.toThrow(TenantIsolationError);
    await expect(StoredObjectModel.find({ category: 'AVATAR' })).rejects.toThrow(
      TenantIsolationError,
    );
    await expect(
      StoredObjectModel.aggregate([{ $match: { category: 'AVATAR' } }]),
    ).rejects.toThrow(TenantIsolationError);
    await expect(
      StoredObjectModel.find({ userId: new mongoose.Types.ObjectId(), $where: 'true' }),
    ).rejects.toThrow(TenantIsolationError);
  });

  it('enforces parent ownership and cross-tenant isolation', async () => {
    const userA = await UserModel.create({
      email: 'alice@example.com',
      fullName: 'Alice',
      ianaTimezone: 'Asia/Kolkata',
      currency: 'INR',
    });
    const userB = await UserModel.create({
      email: 'bob@example.com',
      fullName: 'Bob',
      ianaTimezone: 'UTC',
      currency: 'USD',
    });

    const objA = await StoredObjectModel.create({
      userId: userA._id,
      storageBackend: 'LOCAL_FS',
      objectKey: `users/${userA._id}/AVATAR/a1.jpg`,
      category: 'AVATAR',
      declaredMimeType: 'image/jpeg',
      sizeBytes: 1024n,
      scanStatus: 'CLEAN',
    });

    // User A succeeds, User B fails ownership check
    await expect(assertParentOwned(StoredObjectModel, objA._id, userA._id)).resolves.toBeUndefined();
    await expect(assertParentOwned(StoredObjectModel, objA._id, userB._id)).rejects.toThrow(
      ParentOwnershipError,
    );

    // User B query returns null
    const leaked = await StoredObjectModel.findOne({ _id: objA._id, userId: userB._id });
    expect(leaked).toBeNull();
  });

  it('commits and rolls back multi-document replica-set ACID transactions', async () => {
    const user = await UserModel.create({
      email: 'tx@example.com',
      fullName: 'Tx User',
      ianaTimezone: 'Asia/Kolkata',
      currency: 'INR',
    });

    const session = await mongoose.startSession();
    try {
      await expect(
        session.withTransaction(async () => {
          await UserPreferencesModel.create(
            [
              {
                userId: user._id,
                monthlySavingsTargetMinor: 500000n,
              },
            ],
            { session },
          );
          throw new Error('Simulated mid-transaction crash');
        }),
      ).rejects.toThrow('Simulated mid-transaction crash');
    } finally {
      await session.endSession();
    }

    const rolledBack = await UserPreferencesModel.findOne({ userId: user._id });
    expect(rolledBack).toBeNull();
  });

  it('keeps AccountPurgeJob independent when User is deleted and validates monetary BigInt', async () => {
    const user = await UserModel.create({
      email: 'purge@example.com',
      fullName: 'Purge User',
      currency: 'INR',
    });
    await AccountPurgeJobModel.create({
      targetUserId: user._id,
      userStoragePrefix: `users/${user._id}/`,
      status: 'INITIATED',
    });

    await UserModel.deleteOne({ _id: user._id });
    const survivingJob = await AccountPurgeJobModel.findOne({ targetUserId: user._id });
    expect(survivingJob).not.toBeNull();
    expect(survivingJob?.status).toBe('INITIATED');

    await expect(
      UserPreferencesModel.create({
        userId: user._id,
        monthlySavingsTargetMinor: -10n,
      }),
    ).rejects.toThrow();
  });
});
