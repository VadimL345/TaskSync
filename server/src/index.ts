import dotenv from 'dotenv';
dotenv.config();

import http from 'http';
import mongoose from 'mongoose';
import app from './app';
import connectDB from './config/db';
import { initSocketIO } from './socket';

const server = http.createServer(app);
initSocketIO(server);

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => {
  console.log(`[Server] Running on port ${PORT}`);
});

// ── Database ──────────────────────────────────────────────────────────────────
connectDB().catch(err => {
  console.error('[Server] Critical DB failure:', err);
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────
const shutdown = (signal: string) => {
  console.log(`[Server] ${signal} — shutting down gracefully`);
  server.close(() => {
    mongoose.connection.close().then(() => {
      console.log('[Server] MongoDB connection closed');
      process.exit(0);
    });
  });
};

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));
