import { Server, type Socket } from 'socket.io';
import type { Server as HttpServer } from 'http';

let io: Server;

export function initSocketIO(httpServer: HttpServer): Server {
  io = new Server(httpServer, {
    cors: {
      origin: [
        'http://localhost:5173',
        ...(process.env.FRONTEND_URL ? [process.env.FRONTEND_URL] : []),
      ],
      credentials: true,
    },
  });

  io.on('connection', (socket: Socket) => {
    socket.on('join:workspace', (slug: string) => {
      socket.join(`workspace:${slug}`);
    });
    socket.on('leave:workspace', (slug: string) => {
      socket.leave(`workspace:${slug}`);
    });
  });

  return io;
}

export function getIO(): Server {
  if (!io) throw new Error('Socket.io not initialized');
  return io;
}
