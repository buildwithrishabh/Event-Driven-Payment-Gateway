import fs from "node:fs";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";

const WINDOWS_SYSTEM_MONGOD =
  "C:\\Program Files\\MongoDB\\Server\\8.3\\bin\\mongod.exe";

let replSet = null;

export async function startTestMongo() {
  const binary =
    process.platform === "win32" && fs.existsSync(WINDOWS_SYSTEM_MONGOD)
      ? { systemBinary: WINDOWS_SYSTEM_MONGOD }
      : undefined;

  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    ...(binary ? { binary } : {}),
  });

  const uri = replSet.getUri();
  await mongoose.connect(uri);

  // Ensure unique/partial indexes (such as LedgerEntry partial unique indexes) exist before tests run
  await Promise.all(
    Object.values(mongoose.models).map((model) => model.syncIndexes()),
  );

  return uri;
}

export async function clearTestMongo() {
  const collections = mongoose.connection.collections;
  await Promise.all(
    Object.values(collections).map((collection) => collection.deleteMany({})),
  );
}

export async function stopTestMongo() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}
