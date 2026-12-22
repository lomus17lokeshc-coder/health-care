import http from 'http';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { logger } from './config/logger.js';
import { initSocket } from './services/socketService.js';
import { createApp } from './app.js';

async function bootstrap() {
  try {
    await connectDB();
    const app = createApp();
    const httpServer = http.createServer(app);
    initSocket(httpServer);

    httpServer.listen(env.PORT, () => {
      logger.info(`CareQueue server running on http://localhost:${env.PORT}`, {
        env: env.NODE_ENV,
        clientOrigin: env.CLIENT_ORIGIN,
      });
    });
  } catch (err) {
    logger.error('Failed to start server', { message: err.message });
    process.exit(1);
  }
}

bootstrap();
