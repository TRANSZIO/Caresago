import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { ApiResponse, ERROR_CODES } from '../utils/response';

export function errorHandlerMiddleware(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  console.error('[Error Middleware]:', err);

  if (err instanceof ZodError) {
    const details = err.errors.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    return ApiResponse.error(
      res,
      ERROR_CODES.VALIDATION_ERROR,
      'Input validation failed.',
      400,
      details
    );
  }

  const errorMessage = err instanceof Error ? err.message : 'An unexpected error occurred.';
  return ApiResponse.error(res, ERROR_CODES.INTERNAL_ERROR, errorMessage, 500);
}
