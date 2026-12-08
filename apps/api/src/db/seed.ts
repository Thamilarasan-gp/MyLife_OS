import { connectMongo, disconnectMongo } from './connect.js';
import { syncAllIndexes } from '../models/registry.js';
import { UserModel } from '../models/user.model.js';
import { UserPreferencesModel } from '../models/userPreferences.model.js';

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to run dev seed in production');
  }
  const uri = process.env.MONGODB_URI ?? 'mongodb://localhost:27017/mylife_os?replicaSet=rs0';
  await connectMongo(uri, false);
  await syncAllIndexes();

  const existing = await UserModel.findOne({ email: 'dev@mylife.local' });
  if (!existing) {
    const user = await UserModel.create({
      email: 'dev@mylife.local',
      fullName: 'MyLife Dev User',
      ianaTimezone: 'Asia/Kolkata',
      currency: 'INR',
      emailVerifiedAt: new Date(),
    });
    await UserPreferencesModel.create({
      userId: user._id,
      monthlySavingsTargetMinor: 1000000n, // ₹10,000.00
      priorities: ['RELATIONSHIPS', 'CAREER', 'HEALTH', 'FINANCE'],
    });
    console.log('Seeded local dev user dev@mylife.local');
  } else {
    console.log('Dev seed user already exists.');
  }
  await disconnectMongo();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
