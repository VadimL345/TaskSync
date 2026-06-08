import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongod: MongoMemoryServer;

export async function connectTestDb(): Promise<void> {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
}

export async function clearTestDb(): Promise<void> {
  const colls = mongoose.connection.collections;
  for (const key in colls) {
    await colls[key].deleteMany({});
  }
}

export async function closeTestDb(): Promise<void> {
  await mongoose.disconnect();
  await mongod.stop();
}
