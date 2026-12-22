import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { logger } from '../config/logger.js';

let ioInstance = null;

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    },
  });

  // Optional authentication for private user/staff rooms; public room remains strictly PII-free.
  ioInstance.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (token) {
        const payload = jwt.verify(token, env.JWT_SECRET);
        const user = await User.findById(payload.sub);
        if (user && user.isActive) {
          socket.user = user;
        }
      }
      next();
    } catch {
      // Allow connection as unauthenticated public viewer (only allowed into public-display room)
      next();
    }
  });

  ioInstance.on('connection', (socket) => {
    socket.join('public-display');

    if (socket.user) {
      socket.join(`user:${socket.user._id}`);
      if (['doctor', 'nurse', 'admin'].includes(socket.user.role)) {
        socket.join('staff-all');
        if (socket.user.departmentId) {
          socket.join(`staff-dept:${socket.user.departmentId}`);
        }
      }
    }

    socket.on('join:department', (deptId) => {
      if (!deptId || typeof deptId !== 'string') return;
      socket.join(`public-dept:${deptId}`);
      if (socket.user && ['doctor', 'nurse', 'admin'].includes(socket.user.role)) {
        socket.join(`staff-dept:${deptId}`);
      }
    });

    socket.on('disconnect', () => {
      // Handled cleanly by Socket.IO
    });
  });

  logger.info('Socket.IO initialized');
  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance) return;
  ioInstance.to(`user:${userId}`).emit(event, payload);
}

export function emitPublicQueueUpdate(departmentId, publicPayload) {
  if (!ioInstance) return;
  ioInstance.to('public-display').emit('queue:public-update', { departmentId: String(departmentId), ...publicPayload });
  ioInstance.to(`public-dept:${departmentId}`).emit('queue:dept-public-update', publicPayload);
}

export function emitStaffQueueUpdate(departmentId, staffPayload) {
  if (!ioInstance) return;
  ioInstance.to(`staff-dept:${departmentId}`).emit('queue:staff-update', staffPayload);
  ioInstance.to('staff-all').emit('queue:staff-summary-update', {
    departmentId: String(departmentId),
    updatedAt: new Date().toISOString(),
  });
}

export function emitEmergencyUpdate(payload) {
  if (!ioInstance) return;
  ioInstance.to('staff-all').emit('emergency:update', payload);
}
