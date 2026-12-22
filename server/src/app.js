import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { isDBConnected } from './config/db.js';
import { generalLimiter } from './middleware/rateLimit.js';
import { errorHandler, requireDatabase } from './middleware/errorHandler.js';

import authRoutes from './routes/auth.routes.js';
import departmentRoutes from './routes/departments.routes.js';
import queueRoutes from './routes/queue.routes.js';
import appointmentRoutes from './routes/appointments.routes.js';
import emergencyRoutes from './routes/emergency.routes.js';
import notificationRoutes from './routes/notifications.routes.js';
import aiRoutes from './routes/ai.routes.js';
import adminRoutes from './routes/admin.routes.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(generalLimiter);

  app.get('/api/health', (_req, res) => {
    const dbUp = isDBConnected();
    return res.status(dbUp ? 200 : 503).json({
      status: dbUp ? 'ok' : 'degraded',
      database: dbUp ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', requireDatabase);
  app.use('/api/auth', authRoutes);
  app.use('/api/departments', departmentRoutes);
  app.use('/api/queue', queueRoutes);
  app.use('/api/appointments', appointmentRoutes);
  app.use('/api/emergency', emergencyRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/admin', adminRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  app.use(errorHandler);
  return app;
}
