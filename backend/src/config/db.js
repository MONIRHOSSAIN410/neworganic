import mongoose from "mongoose";

export async function connectDB() {
  const conn = await mongoose.connect(process.env.MONGODB_URI, {
    maxPoolSize: 10,
  });
  console.log(`MongoDB connected: ${conn.connection.host}`);
}
