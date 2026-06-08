import mongoose from 'mongoose';

declare global {
  var dbConnected: boolean;
}

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI as string);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    global.dbConnected = true;

    // Mark users created before email verification was introduced as already verified
    const User = (await import('../models/User')).default;
    const { modifiedCount } = await User.updateMany(
      { isVerified: { $exists: false } },
      { $set: { isVerified: true } }
    );
    if (modifiedCount > 0) console.log(`[DB] Migrated ${modifiedCount} existing user(s) → isVerified: true`);
  } catch (error) {
    global.dbConnected = false;
    if (error instanceof Error) {
      console.error(`Error connecting to MongoDB: ${error.message}. Server will run with mock data.`);
    } else {
      console.error('An unknown error occurred during database connection. Server will run with mock data.');
    }
  }
};

export default connectDB;
