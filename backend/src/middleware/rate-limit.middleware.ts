import rateLimit from 'express-rate-limit';
import { env } from '../config/env';
import { ApiResponse, ERROR_CODES } from '../utils/response';

export const rateLimitMiddleware = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    return ApiResponse.error(
      res,
      ERROR_CODES.RATE_LIMITED,
      'Too many requests from this IP, please try again later.',
      429
    );
  },
});

export const authRateLimitMiddleware = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 15, // 15 attempts per minute on login/auth
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    return ApiResponse.error(
      res,
      ERROR_CODES.RATE_LIMITED,
      'Too many login attempts. Please wait a moment before retrying.',
      429
    );
  },
});
