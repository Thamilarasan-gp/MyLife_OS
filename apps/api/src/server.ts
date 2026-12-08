import { buildApp } from './app.js';
import { loadEnv } from './config/env.js';
import { createRedisClient } from './core/redis.js';
import { connectMongo, disconnectMongo } from './db/connect.js';
import { syncAllIndexes } from './models/registry.js';

async function start(): Promise<void> {
  const env = loadEnv();
  await connectMongo(env.MONGODB_URI, false);
  await syncAllIndexes();

  const redis = createRedisClient(env.REDIS_URL);
  await redis.connect();

  const app = await buildApp({ env, redis });
  await app.listen({ port: env.API_PORT, host: env.API_HOST });

  const shutdown = async () => {
    await app.close();
    await redis.quit().catch(() => undefined);
    await disconnectMongo();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('Failed to start MyLife_OS API:', err);
  process.exit(1);
});
