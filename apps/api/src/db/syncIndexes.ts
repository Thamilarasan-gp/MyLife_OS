import { connectMongo, disconnectMongo } from './connect.js';
import { syncAllIndexes } from '../models/registry.js';

async function main(): Promise<void> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error('MONGODB_URI is required to sync indexes');
  }
  await connectMongo(uri, false);
  await syncAllIndexes();
  console.log('MongoDB indexes synced successfully.');
  await disconnectMongo();
}

main().catch((err) => {
  console.error('Failed to sync MongoDB indexes:', err);
  process.exit(1);
});
