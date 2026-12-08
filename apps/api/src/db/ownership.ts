import type { ClientSession, Model, Types } from 'mongoose';

export class ParentOwnershipError extends Error {
  constructor(message = 'Referenced parent resource does not exist or is not owned by user') {
    super(message);
    this.name = 'ParentOwnershipError';
  }
}

/**
 * Explicit parent-ownership verification (ADR-006).
 * Since MongoDB has no foreign-key constraints, child writes MUST verify
 * the parent document exists under the same userId before inserting/updating.
 */
export async function assertParentOwned<T>(
  ParentModel: Model<T>,
  parentId: Types.ObjectId | string,
  userId: Types.ObjectId | string,
  session?: ClientSession,
): Promise<void> {
  const query = ParentModel.exists({ _id: parentId, userId });
  if (session) {
    query.session(session);
  }
  const exists = await query;
  if (!exists) {
    throw new ParentOwnershipError();
  }
}
