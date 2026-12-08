import mongoose from 'mongoose';

let isConnected = false;

export async function connectMongo(uri: string, autoIndex = false): Promise<typeof mongoose> {
  if (isConnected && mongoose.connection.readyState === 1) {
    return mongoose;
  }
  mongoose.set('strictQuery', true);
  mongoose.set('sanitizeFilter', true);

  await mongoose.connect(uri, {
    autoIndex,
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 20,
  });
  isConnected = true;
  return mongoose;
}

export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  isConnected = false;
}

export async function pingMongo(): Promise<boolean> {
  try {
    if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
      return false;
    }
    const result = await mongoose.connection.db.admin().ping();
    return result.ok === 1;
  } catch {
    return false;
  }
}
