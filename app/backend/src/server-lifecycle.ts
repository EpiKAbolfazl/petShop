import type { Express } from 'express';
import type { Environment } from './config/environment.ts';
import type { Logger } from './shared/logging/logger.ts';

/** Drain active HTTP requests and resources on termination. */
export function startServer(
  app: Express,
  config: Environment,
  logger: Logger,
  closeResources: () => Promise<void> = async () => undefined,
) {
  const server = app.listen(config.API_PORT);
  let isStopping = false;
  const cleanup = () => {
    process.off('SIGINT', handleSignal);
    process.off('SIGTERM', handleSignal);
  };
  const shutdown = () => {
    if (isStopping) return;
    isStopping = true;
    logger.info({}, 'Server shutting down');
    const timer = setTimeout(() => {
      logger.error({}, 'Shutdown deadline exceeded');
      process.exitCode = 1;
      server.closeAllConnections();
    }, config.SHUTDOWN_TIMEOUT_MS);
    timer.unref();
    server.close(async (error) => {
      clearTimeout(timer);
      try {
        await closeResources();
      } catch {
        logger.error({}, 'Server resources failed to close');
        process.exitCode = 1;
      }
      cleanup();
      if (error) process.exitCode = 1;
    });
  };
  const handleSignal = () => shutdown();
  process.once('SIGINT', handleSignal);
  process.once('SIGTERM', handleSignal);
  server.once('listening', () =>
    logger.info({ port: config.API_PORT }, 'Server listening'),
  );
  server.once('error', () => {
    cleanup();
    process.exitCode = 1;
    logger.error({}, 'Server failed to listen');
  });
  return { server, shutdown };
}
