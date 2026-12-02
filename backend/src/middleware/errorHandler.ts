import { Request, Response, NextFunction } from 'express';

export interface AppError extends Error {
  statusCode?: number;
}

export function errorHandler(
  err: AppError,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const missingRecord = 'code' in err && err.code === 'P2025';
  const statusCode = missingRecord ? 404 : err.statusCode ?? 500;
  const message = err.message ?? 'Internal Server Error';

  if (process.env['NODE_ENV'] !== 'production') {
    console.error(`[ERROR] ${statusCode}: ${message}`, err.stack);
  }

  res.status(statusCode).json({
    error: missingRecord ? 'Record not found' : statusCode >= 500 ? 'Internal server error' : message,
    ...(process.env['NODE_ENV'] !== 'production' && { stack: err.stack }),
  });
}

export function notFound(_req: Request, res: Response): void {
  res.status(404).json({ error: 'Route not found' });
}
