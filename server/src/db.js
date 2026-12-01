import mongoose from 'mongoose';
import { config } from './config.js';

let connecting = null;

/** One shared connection (reused across requests on Vercel Functions). */
export async function connectDb() {
  if (mongoose.connection.readyState === 1) return;
  if (!connecting) {
    mongoose.set('strictQuery', true);
    connecting = mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 10000, maxPoolSize: 5 })
      .then(() => console.log('✅ MongoDB connected'))
      .catch((e) => { connecting = null; throw e; });
  }
  await connecting;
}
