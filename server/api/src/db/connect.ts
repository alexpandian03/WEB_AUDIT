import mongoose from "mongoose";

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  var __mongooseCache: MongooseCache | undefined;
}

function getCache(): MongooseCache {
  globalThis.__mongooseCache ??= { conn: null, promise: null };
  return globalThis.__mongooseCache;
}

/**
 * Reuses a single Mongoose connection across warm Vercel serverless invocations.
 */
export async function connectToDatabase(): Promise<typeof mongoose> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI environment variable is required.");
  }

  const cache = getCache();
  if (cache.conn && mongoose.connection.readyState === 1) {
    return cache.conn;
  }
  if (mongoose.connection.readyState === 0) {
    cache.conn = null;
    cache.promise = null;
  }

  cache.promise ??= mongoose.connect(uri, {
    autoIndex: false,
    autoCreate: false,
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 10000,
  });

  try {
    cache.conn = await cache.promise;
    return cache.conn;
  } catch (err) {
    cache.promise = null;
    throw err;
  }
}

export async function disconnectDatabase(): Promise<void> {
  const cache = getCache();
  if (cache.conn) {
    await mongoose.disconnect();
    cache.conn = null;
    cache.promise = null;
  }
}
