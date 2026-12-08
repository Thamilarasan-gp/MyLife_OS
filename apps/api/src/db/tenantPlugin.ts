import type { PipelineStage, Query, Schema } from 'mongoose';

declare module 'mongoose' {
  interface QueryOptions {
    bypassTenantCheck?: boolean;
  }
}

export class TenantIsolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TenantIsolationError';
  }
}

const QUERY_OPS = [
  'find',
  'findOne',
  'findOneAndUpdate',
  'findOneAndDelete',
  'updateOne',
  'updateMany',
  'deleteOne',
  'deleteMany',
  'countDocuments',
] as const;

function hasUserIdFilter(filter: Record<string, unknown> | undefined): boolean {
  if (!filter || typeof filter !== 'object') {
    return false;
  }
  if ('$where' in filter) {
    throw new TenantIsolationError('Unsafe $where operator is forbidden');
  }
  const userIdVal = filter.userId;
  return userIdVal !== undefined && userIdVal !== null && userIdVal !== '';
}

/**
 * Enforces multi-tenant isolation on all Mongoose queries & aggregations
 * for tenant-scoped schemas (ADR-006 replacement for PostgreSQL RLS).
 */
export function tenantIsolationPlugin(schema: Schema): void {
  for (const op of QUERY_OPS) {
    schema.pre(op, function (this: Query<unknown, unknown>) {
      const opts = this.getOptions() as { bypassTenantCheck?: boolean };
      if (opts.bypassTenantCheck === true) {
        return;
      }
      const filter = this.getFilter() as Record<string, unknown>;
      if (!hasUserIdFilter(filter)) {
        throw new TenantIsolationError(
          `Tenant isolation violation on ${op}: query filter must include userId`,
        );
      }
    });
  }

  schema.pre('aggregate', function () {
    const opts = this.options as { bypassTenantCheck?: boolean };
    if (opts.bypassTenantCheck === true) {
      return;
    }
    const pipeline = this.pipeline() as PipelineStage[];
    const firstStage = pipeline[0];
    if (
      !firstStage ||
      !('$match' in firstStage) ||
      !hasUserIdFilter(firstStage.$match as Record<string, unknown>)
    ) {
      throw new TenantIsolationError(
        'Tenant isolation violation on aggregate: first stage must be $match with userId',
      );
    }
  });
}
