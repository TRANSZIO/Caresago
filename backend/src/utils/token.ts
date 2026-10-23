import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { env } from '../config/env';

export interface TokenPayload {
  userId: number;
  username: string;
  jwtId: string;
  type?: 'ACCESS' | 'REFRESH';
}

export class TokenUtil {
  static generateAccessToken(payload: { userId: number; username: string; jwtId?: string }): {
    accessToken: string;
    jwtId: string;
    expiresIn: number;
  } {
    const jwtId = payload.jwtId || uuidv4();
    const expiresIn = 24 * 60 * 60; // 24 hours in seconds

    const tokenPayload: TokenPayload = {
      userId: payload.userId,
      username: payload.username,
      jwtId,
      type: 'ACCESS',
    };

    const accessToken = jwt.sign(tokenPayload, env.JWT_SECRET, {
      expiresIn: `${expiresIn}s`,
    });

    return { accessToken, jwtId, expiresIn };
  }

  static generateRefreshToken(payload: { userId: number; username: string; jwtId?: string }): {
    refreshToken: string;
    jwtId: string;
  } {
    const jwtId = payload.jwtId || uuidv4();
    const tokenPayload: TokenPayload = {
      userId: payload.userId,
      username: payload.username,
      jwtId,
      type: 'REFRESH',
    };

    const refreshToken = jwt.sign(tokenPayload, env.JWT_SECRET, {
      expiresIn: '7d',
    });

    return { refreshToken, jwtId };
  }

  static verifyToken(token: string): TokenPayload | null {
    try {
      return jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    } catch {
      return null;
    }
  }

  static extractJwtId(token: string): string | null {
    try {
      const decoded = jwt.decode(token) as TokenPayload | null;
      return decoded?.jwtId || null;
    } catch {
      return null;
    }
  }

  static hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  static generateRandomId(bytes = 32): string {
    return crypto.randomBytes(bytes).toString('hex');
  }
}
