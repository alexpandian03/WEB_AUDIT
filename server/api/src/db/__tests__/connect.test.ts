import mongoose from "mongoose";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { connectToDatabase, disconnectDatabase } from "../connect.js";

describe("API serverless database connection", () => {
  const originalUri = process.env.MONGODB_URI;

  beforeEach(() => {
    delete globalThis.__mongooseCache;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    if (originalUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalUri;
    }
    delete globalThis.__mongooseCache;
  });

  it("throws when MONGODB_URI is missing", async () => {
    delete process.env.MONGODB_URI;
    await expect(connectToDatabase()).rejects.toThrow("MONGODB_URI");
  });

  it("reuses the cached connection and disables autoIndex/autoCreate", async () => {
    process.env.MONGODB_URI = "mongodb://localhost:27017/web_audit_test";
    const connectSpy = vi.spyOn(mongoose, "connect").mockImplementation(async () => {
      Object.defineProperty(mongoose.connection, "readyState", { value: 1, configurable: true });
      return mongoose;
    });
    const disconnectSpy = vi.spyOn(mongoose, "disconnect").mockImplementation(async () => {
      Object.defineProperty(mongoose.connection, "readyState", { value: 0, configurable: true });
    });

    const first = await connectToDatabase();
    const second = await connectToDatabase();

    expect(first).toBe(mongoose);
    expect(second).toBe(mongoose);
    expect(connectSpy).toHaveBeenCalledTimes(1);
    expect(connectSpy).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        autoIndex: false,
        autoCreate: false,
        maxPoolSize: 5,
      })
    );

    await disconnectDatabase();
    expect(disconnectSpy).toHaveBeenCalledTimes(1);
  });
});
